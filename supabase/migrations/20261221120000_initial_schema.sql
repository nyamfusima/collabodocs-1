-- CollabDocs initial schema: profiles, documents, document_shares, RLS.
--
-- RLS design notes
-- * documents policies need to look at document_shares, and document_shares policies need to look at
--   documents. Written inline, that produces "infinite recursion detected in policy". Instead, every
--   cross-table check goes through a SECURITY DEFINER helper in the non-exposed `private` schema. The
--   helpers read the tables as their owner (bypassing RLS), so no policy ever triggers another policy.
-- * Helpers use auth.uid() internally, so a caller can never ask about a different user.
-- * Column-level grants limit what clients may write: ownership, ids and timestamps are never
--   client-writable, which is what stops users granting themselves access through supplied data.

------------------------------------------------------------------------------
-- Schemas
------------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

------------------------------------------------------------------------------
-- Tables
------------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now()
);

create unique index profiles_email_lower_key on public.profiles (lower(email)) where email <> '';

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Untitled document' check (char_length(title) between 1 and 255),
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index documents_owner_id_updated_at_idx on public.documents (owner_id, updated_at desc);

create table public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  shared_with_user_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null check (permission in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  constraint document_shares_document_user_key unique (document_id, shared_with_user_id)
);

-- The unique constraint already covers lookups by document_id; this serves "shared with me" queries.
create index document_shares_shared_with_user_id_idx on public.document_shares (shared_with_user_id);

------------------------------------------------------------------------------
-- Triggers
------------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

-- Mirror new auth users into profiles.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Backfill users created before this migration ran.
insert into public.profiles (id, email, full_name)
select id, coalesce(email, ''), nullif(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

------------------------------------------------------------------------------
-- Policy helper functions (SECURITY DEFINER => bypass RLS, which prevents recursion)
------------------------------------------------------------------------------
create function private.is_document_owner(doc_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.id = doc_id and d.owner_id = (select auth.uid())
  );
$$;

-- Looks only at document_shares (never documents). documents policies check owner_id inline, so
-- INSERT ... RETURNING works: a function reading documents would not see the row being inserted.
create function private.has_document_share(doc_id uuid, editor_only boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.document_shares s
    where s.document_id = doc_id
      and s.shared_with_user_id = (select auth.uid())
      and (not editor_only or s.permission = 'editor')
  );
$$;

-- True when `profile_id` shares a document with the caller, in either direction.
create function private.is_collaborator(profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.document_shares s
    join public.documents d on d.id = s.document_id
    where (d.owner_id = (select auth.uid()) and s.shared_with_user_id = profile_id)
       or (s.shared_with_user_id = (select auth.uid()) and d.owner_id = profile_id)
  );
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function
  private.is_document_owner(uuid),
  private.has_document_share(uuid, boolean),
  private.is_collaborator(uuid)
to authenticated;

------------------------------------------------------------------------------
-- Privileges: start from nothing, grant only what clients need
------------------------------------------------------------------------------
revoke all on public.profiles, public.documents, public.document_shares from anon, authenticated;

grant select on public.profiles, public.documents, public.document_shares to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant insert (owner_id, title, content) on public.documents to authenticated;
grant update (title, content) on public.documents to authenticated;
grant delete on public.documents to authenticated;
grant insert (document_id, shared_with_user_id, permission) on public.document_shares to authenticated;
grant update (permission) on public.document_shares to authenticated;
grant delete on public.document_shares to authenticated;

------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

-- profiles: own profile plus people you share documents with (needed to show collaborator names).
-- Looking users up by email to share with them is deferred to a dedicated function in the sharing phase.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.is_collaborator(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- documents
create policy documents_select on public.documents
  for select to authenticated
  using (owner_id = (select auth.uid()) or private.has_document_share(id));

create policy documents_insert_own on public.documents
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- Owners and editors may update. owner_id is not in the column grant, so it cannot be reassigned.
create policy documents_update on public.documents
  for update to authenticated
  using (owner_id = (select auth.uid()) or private.has_document_share(id, true))
  with check (owner_id = (select auth.uid()) or private.has_document_share(id, true));

create policy documents_delete_owner on public.documents
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- document_shares
-- Owners see every share on their documents; recipients see only their own.
create policy document_shares_select on public.document_shares
  for select to authenticated
  using (
    shared_with_user_id = (select auth.uid())
    or private.is_document_owner(document_id)
  );

-- Only the document owner may grant access, and never to themselves.
create policy document_shares_insert_owner on public.document_shares
  for insert to authenticated
  with check (
    private.is_document_owner(document_id)
    and shared_with_user_id <> (select auth.uid())
  );

create policy document_shares_update_owner on public.document_shares
  for update to authenticated
  using (private.is_document_owner(document_id))
  with check (private.is_document_owner(document_id));

create policy document_shares_delete_owner on public.document_shares
  for delete to authenticated
  using (private.is_document_owner(document_id));
