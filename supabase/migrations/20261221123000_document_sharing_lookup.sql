-- Exact-email recipient lookup is available only to authenticated owners of the target document.
-- It returns one profile's minimum identifying information and never exposes auth.users.
create or replace function public.resolve_document_share_recipient(
  target_document_id uuid,
  target_email text
)
returns table (
  recipient_id uuid,
  recipient_email text,
  recipient_full_name text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.full_name
  from public.documents d
  join public.profiles p
    on pg_catalog.lower(p.email) = pg_catalog.lower(pg_catalog.btrim(target_email))
  where d.id = target_document_id
    and d.owner_id = (select auth.uid())
    and p.email <> ''
  limit 1;
$$;

revoke all on function public.resolve_document_share_recipient(uuid, text) from public, anon, authenticated;
grant execute on function public.resolve_document_share_recipient(uuid, text) to authenticated;
