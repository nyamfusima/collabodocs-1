-- Add document history and comments without changing existing document or share data.

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  title text not null,
  content jsonb not null,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  created_at timestamptz not null default now()
);

create index document_versions_document_created_idx
  on public.document_versions (document_id, created_at desc);

create table public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 4000),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index document_comments_document_created_idx
  on public.document_comments (document_id, created_at);

revoke all on public.document_versions, public.document_comments from anon, authenticated;
grant select on public.document_versions to authenticated;
grant select on public.document_comments to authenticated;
grant insert (document_id, body) on public.document_comments to authenticated;
grant update (resolved_at) on public.document_comments to authenticated;

alter table public.document_versions enable row level security;
alter table public.document_comments enable row level security;

create policy document_versions_select_accessible on public.document_versions
  for select to authenticated
  using (private.is_document_owner(document_id) or private.has_document_share(document_id));

create policy document_comments_select_accessible on public.document_comments
  for select to authenticated
  using (private.is_document_owner(document_id) or private.has_document_share(document_id));

create policy document_comments_insert_editors on public.document_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      private.is_document_owner(document_id)
      or private.has_document_share(document_id, true)
    )
  );

create policy document_comments_resolve_editors on public.document_comments
  for update to authenticated
  using (
    private.is_document_owner(document_id)
    or private.has_document_share(document_id, true)
  )
  with check (
    private.is_document_owner(document_id)
    or private.has_document_share(document_id, true)
  );

create function private.set_document_comment_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
begin
  if actor_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  new.author_id := actor_id;
  select coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Collaborator')
    into new.author_name
  from public.profiles p
  where p.id = actor_id;
  if new.author_name is null then
    new.author_name := 'Collaborator';
  end if;
  return new;
end;
$$;

create function private.set_document_comment_resolver()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.resolved_at is distinct from old.resolved_at then
    if new.resolved_at is null then
      new.resolved_by := null;
    else
      new.resolved_at := now();
      new.resolved_by := auth.uid();
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.set_document_comment_author() from public, anon, authenticated;
revoke all on function private.set_document_comment_resolver() from public, anon, authenticated;

create trigger document_comments_set_author
  before insert on public.document_comments
  for each row execute function private.set_document_comment_author();

create trigger document_comments_set_resolver
  before update of resolved_at on public.document_comments
  for each row execute function private.set_document_comment_resolver();

-- Save the previous state when the document changes. Autosave writes made within five minutes
-- of the latest snapshot are coalesced, preventing a version per keystroke.
create function private.capture_document_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  actor_name text := 'Collaborator';
begin
  if new.title is not distinct from old.title and new.content is not distinct from old.content then
    return new;
  end if;

  if actor_id is null or exists (
    select 1
    from public.document_versions v
    where v.document_id = old.id
      and v.created_at > now() - interval '5 minutes'
  ) then
    return new;
  end if;

  select coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Collaborator')
    into actor_name
  from public.profiles p
  where p.id = actor_id;

  insert into public.document_versions (
    document_id, title, content, author_id, author_name
  )
  values (
    old.id, old.title, old.content, actor_id, actor_name
  );

  return new;
end;
$$;

revoke all on function private.capture_document_version() from public, anon, authenticated;

create trigger documents_capture_version
  after update of title, content on public.documents
  for each row execute function private.capture_document_version();

create function public.restore_document_version(
  target_document_id uuid,
  target_version_id uuid
)
returns table (
  id uuid,
  owner_id uuid,
  title text,
  content jsonb,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  current_document public.documents%rowtype;
  selected_version public.document_versions%rowtype;
  actor_name text := 'Collaborator';
begin
  if actor_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select d.* into current_document
  from public.documents d
  where d.id = target_document_id
  for update;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;

  if not (
    private.is_document_owner(target_document_id)
    or private.has_document_share(target_document_id, true)
  ) then
    raise exception 'Editor access required' using errcode = '42501';
  end if;

  select v.* into selected_version
  from public.document_versions v
  where v.id = target_version_id
    and v.document_id = target_document_id;
  if not found then
    raise exception 'Version not found' using errcode = 'P0002';
  end if;

  if current_document.title is distinct from selected_version.title
    or current_document.content is distinct from selected_version.content then
    if not exists (
      select 1
      from public.document_versions v
      where v.document_id = target_document_id
        and v.title = current_document.title
        and v.content = current_document.content
        and v.created_at > now() - interval '5 minutes'
    ) then
      select coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Collaborator')
        into actor_name
      from public.profiles p
      where p.id = actor_id;

      insert into public.document_versions (
        document_id, title, content, author_id, author_name
      )
      values (
        target_document_id,
        current_document.title,
        current_document.content,
        actor_id,
        actor_name
      );
    end if;

    update public.documents d
      set title = selected_version.title,
          content = selected_version.content
    where d.id = target_document_id;
  end if;

  return query
    select d.id, d.owner_id, d.title, d.content, d.created_at, d.updated_at
    from public.documents d
    where d.id = target_document_id;
end;
$$;

revoke all on function public.restore_document_version(uuid, uuid) from public, anon, authenticated;
grant execute on function public.restore_document_version(uuid, uuid) to authenticated;

-- Private presence topics use `document-presence:<document UUID>`.
create function private.can_access_document_presence(channel_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_document_id uuid;
begin
  if channel_topic !~ '^document-presence:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  target_document_id := pg_catalog.split_part(channel_topic, ':', 2)::uuid;

  return exists (
    select 1
    from public.documents d
    where d.id = target_document_id
      and (
        d.owner_id = (select auth.uid())
        or exists (
          select 1
          from public.document_shares s
          where s.document_id = d.id
            and s.shared_with_user_id = (select auth.uid())
        )
      )
  );
end;
$$;

revoke all on function private.can_access_document_presence(text) from public, anon, authenticated;
grant execute on function private.can_access_document_presence(text) to authenticated;

create policy document_collaborators_read_presence on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'presence'
    and private.can_access_document_presence(realtime.topic())
  );

create policy document_collaborators_track_presence on realtime.messages
  for insert to authenticated
  with check (
    realtime.messages.extension = 'presence'
    and private.can_access_document_presence(realtime.topic())
  );
