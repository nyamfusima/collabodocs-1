-- Collaboration expansion: commenter role, threaded comments, notifications, folders and search.
-- Additive only. Existing viewer/editor shares keep their permission; nothing is dropped or rewritten.

------------------------------------------------------------------------------
-- Advanced permissions: add the commenter role
------------------------------------------------------------------------------
alter table public.document_shares drop constraint if exists document_shares_permission_check;
alter table public.document_shares
  add constraint document_shares_permission_check check (permission in ('viewer', 'commenter', 'editor'));

-- Owners and commenter/editor collaborators may comment. Viewers never can.
create function private.can_comment_on_document(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = doc_id and d.owner_id = (select auth.uid())
  ) or exists (
    select 1 from public.document_shares s
    where s.document_id = doc_id
      and s.shared_with_user_id = (select auth.uid())
      and s.permission in ('commenter', 'editor')
  );
$$;

revoke all on function private.can_comment_on_document(uuid) from public, anon;
grant execute on function private.can_comment_on_document(uuid) to authenticated;

------------------------------------------------------------------------------
-- Threaded comments
------------------------------------------------------------------------------
alter table public.document_comments add constraint document_comments_id_document_key unique (id, document_id);
alter table public.document_comments add column parent_id uuid;
-- The composite key guarantees a reply always belongs to the same document as its parent.
alter table public.document_comments
  add constraint document_comments_parent_fkey
  foreign key (parent_id, document_id) references public.document_comments (id, document_id) on delete cascade;

create index document_comments_parent_idx on public.document_comments (parent_id) where parent_id is not null;

drop policy document_comments_insert_editors on public.document_comments;
drop policy document_comments_resolve_editors on public.document_comments;

create policy document_comments_insert_commenters on public.document_comments
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_comment_on_document(document_id));

create policy document_comments_resolve_commenters on public.document_comments
  for update to authenticated
  using (private.can_comment_on_document(document_id))
  with check (private.can_comment_on_document(document_id));

-- Authors may delete their own comments; owners may moderate any comment on their documents.
grant delete on public.document_comments to authenticated;
create policy document_comments_delete_author_or_owner on public.document_comments
  for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_document_owner(document_id));

-- Version history is limited to owners and editors.
drop policy document_versions_select_accessible on public.document_versions;
create policy document_versions_select_editors on public.document_versions
  for select to authenticated
  using (private.is_document_owner(document_id) or private.has_document_share(document_id, true));

-- Authors, names and resolution metadata are assigned by the triggers from the previous migration.
-- Only the reply target is additionally client-writable.
grant insert (parent_id) on public.document_comments to authenticated;
------------------------------------------------------------------------------
-- Notifications
------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  document_id uuid references public.documents (id) on delete cascade,
  event_type text not null check (
    event_type in ('invitation_received', 'role_changed', 'access_revoked', 'comment_created', 'comment_reply')
  ),
  title text not null check (char_length(title) between 1 and 300),
  body text not null check (char_length(body) <= 1000),
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_recipient_dedupe_key unique (recipient_id, dedupe_key)
);

create index notifications_recipient_created_idx on public.notifications (recipient_id, created_at desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_id) where read_at is null;
create index notifications_document_idx on public.notifications (document_id) where document_id is not null;

revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.notifications enable row level security;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy notifications_mark_read_own on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

-- Notifications are created only by the triggers below; clients have no insert privilege.
create function private.create_notification(
  target_recipient uuid,
  target_actor uuid,
  target_document uuid,
  target_event text,
  target_title text,
  target_body text,
  target_dedupe_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if target_recipient is null or target_recipient is not distinct from target_actor then
    return;
  end if;

  -- Skip silently when rows are disappearing (for example during a cascading delete).
  insert into public.notifications (
    recipient_id, actor_id, document_id, event_type, title, body, dedupe_key
  )
  select
    target_recipient,
    (select p.id from public.profiles p where p.id = target_actor),
    target_document,
    target_event,
    pg_catalog.left(target_title, 300),
    pg_catalog.left(target_body, 1000),
    target_dedupe_key
  where exists (select 1 from public.profiles r where r.id = target_recipient)
    and (target_document is null or exists (select 1 from public.documents d where d.id = target_document))
  on conflict (recipient_id, dedupe_key) do nothing;
end;
$$;

revoke all on function private.create_notification(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;

create function private.actor_label(profile_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(pg_catalog.btrim(p.full_name), ''), 'Someone')
  from public.profiles p
  where p.id = profile_id;
$$;

revoke all on function private.actor_label(uuid) from public, anon, authenticated;

create function private.notify_share_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  doc_title text;
  doc_id uuid := case when tg_op = 'DELETE' then old.document_id else new.document_id end;
begin
  select d.title into doc_title from public.documents d where d.id = doc_id;
  if doc_title is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    perform private.create_notification(
      new.shared_with_user_id, actor, doc_id, 'invitation_received',
      coalesce(private.actor_label(actor), 'Someone') || ' shared a document with you',
      '"' || doc_title || '" - you can ' ||
        case new.permission when 'editor' then 'edit' when 'commenter' then 'comment on' else 'view' end || ' it.',
      'share:' || new.id || ':invited'
    );
  elsif tg_op = 'UPDATE' and new.permission is distinct from old.permission then
    perform private.create_notification(
      new.shared_with_user_id, actor, doc_id, 'role_changed',
      'Your access changed',
      'Your role on "' || doc_title || '" is now ' || new.permission || '.',
      'share:' || new.id || ':role:' || new.permission || ':' || extract(epoch from pg_catalog.clock_timestamp())::text
    );
  elsif tg_op = 'DELETE' then
    perform private.create_notification(
      old.shared_with_user_id, actor, doc_id, 'access_revoked',
      'Access removed',
      'You no longer have access to "' || doc_title || '".',
      'share:' || old.id || ':revoked'
    );
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function private.notify_share_change() from public, anon, authenticated;
create trigger document_shares_notify
  after insert or update of permission or delete on public.document_shares
  for each row execute function private.notify_share_change();

create function private.notify_comment_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc_title text;
  parent_author uuid;
  actor_name text := coalesce(private.actor_label(new.author_id), 'Someone');
begin
  select d.title into doc_title from public.documents d where d.id = new.document_id;
  if doc_title is null then
    return new;
  end if;

  if new.parent_id is not null then
    select c.author_id into parent_author from public.document_comments c where c.id = new.parent_id;
    perform private.create_notification(
      parent_author, new.author_id, new.document_id, 'comment_reply',
      actor_name || ' replied to your comment',
      'On "' || doc_title || '".',
      'comment:' || new.id || ':' || parent_author
    );
  end if;

  perform private.create_notification(
    r.user_id, new.author_id, new.document_id, 'comment_created',
    actor_name || ' commented',
    'On "' || doc_title || '".',
    'comment:' || new.id || ':' || r.user_id
  )
  from (
    select d.owner_id as user_id from public.documents d where d.id = new.document_id
    union
    select s.shared_with_user_id from public.document_shares s where s.document_id = new.document_id
  ) r
  where r.user_id is distinct from new.author_id
    and r.user_id is distinct from parent_author;

  return new;
end;
$$;

revoke all on function private.notify_comment_created() from public, anon, authenticated;
create trigger document_comments_notify
  after insert on public.document_comments
  for each row execute function private.notify_comment_created();

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1
      from pg_catalog.pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

------------------------------------------------------------------------------
-- Folders (owner-only organisation)
------------------------------------------------------------------------------
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(pg_catalog.btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index folders_owner_name_key on public.folders (owner_id, pg_catalog.lower(name));

create trigger folders_set_updated_at
  before update on public.folders
  for each row execute function private.set_updated_at();

-- Deleting a folder moves its documents back to the root; documents are never deleted.
alter table public.documents add column folder_id uuid references public.folders (id) on delete set null;
create index documents_folder_id_idx on public.documents (folder_id) where folder_id is not null;

revoke all on public.folders from anon, authenticated;
grant select on public.folders to authenticated;
grant insert (owner_id, name) on public.folders to authenticated;
grant update (name) on public.folders to authenticated;
grant delete on public.folders to authenticated;

alter table public.folders enable row level security;

create policy folders_select_own on public.folders
  for select to authenticated using (owner_id = (select auth.uid()));
create policy folders_insert_own on public.folders
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy folders_update_own on public.folders
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy folders_delete_own on public.folders
  for delete to authenticated using (owner_id = (select auth.uid()));

-- folder_id is not client-writable on documents; moves go through this owner-checked function.
create function public.move_document_to_folder(target_document_id uuid, target_folder_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.documents d where d.id = target_document_id and d.owner_id = actor
  ) then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;

  if target_folder_id is not null and not exists (
    select 1 from public.folders f where f.id = target_folder_id and f.owner_id = actor
  ) then
    raise exception 'Folder not found' using errcode = 'P0002';
  end if;

  update public.documents d set folder_id = target_folder_id where d.id = target_document_id;
end;
$$;

revoke all on function public.move_document_to_folder(uuid, uuid) from public, anon;
grant execute on function public.move_document_to_folder(uuid, uuid) to authenticated;

------------------------------------------------------------------------------
-- Search (SECURITY INVOKER: documents RLS limits results to owned and shared documents)
------------------------------------------------------------------------------
create function public.search_documents(
  search_query text,
  result_limit integer default 20,
  ownership_filter text default 'all'
)
returns table (
  id uuid,
  owner_id uuid,
  title text,
  snippet text,
  updated_at timestamptz,
  folder_id uuid
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select '%' || pg_catalog.replace(
      pg_catalog.replace(pg_catalog.replace(pg_catalog.btrim(search_query), '\', '\\'), '%', '\%'),
      '_', '\_'
    ) || '%' as pattern,
    pg_catalog.length(pg_catalog.btrim(search_query)) as term_length
  )
  select m.id, m.owner_id, m.title, m.snippet, m.updated_at, m.folder_id
  from (
    select
      d.id, d.owner_id, d.title, d.updated_at, d.folder_id, q.pattern,
      (
        with recursive walk(node) as (
          select d.content
          union all
          select child.value
          from walk w
          cross join lateral jsonb_array_elements(
            case when jsonb_typeof(w.node -> 'content') = 'array' then w.node -> 'content' else '[]'::jsonb end
          ) as child(value)
        )
        select pg_catalog.left(w.node ->> 'text', 160)
        from walk w
        where w.node ->> 'text' ilike q.pattern
        limit 1
      ) as snippet
    from public.documents d
    cross join q
    where q.term_length between 1 and 100
      and (
        ownership_filter = 'all'
        or (ownership_filter = 'owned' and d.owner_id = (select auth.uid()))
        or (ownership_filter = 'shared' and d.owner_id is distinct from (select auth.uid()))
      )
  ) m
  where m.title ilike m.pattern or m.snippet is not null
  order by (m.title ilike m.pattern) desc, m.updated_at desc
  limit least(greatest(coalesce(result_limit, 20), 1), 50);
$$;

revoke all on function public.search_documents(text, integer, text) from public, anon;
grant execute on function public.search_documents(text, integer, text) to authenticated;
