-- The app is now called PageZuri. Only the error message in restore_version changes.
create or replace function public.restore_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  source public.site_versions;
  new_version_id uuid;
begin
  select v.* into source
  from public.site_versions v
  join public.sites s on s.id = v.site_id
  where v.id = p_version_id and s.owner_id = (select auth.uid())
  for update of s;

  if not found then
    raise exception 'This version no longer exists.';
  end if;
  if exists (
    select 1 from public.generations
    where site_id = source.site_id and status = 'running' and created_at > now() - interval '7 minutes'
  ) then
    raise exception 'PageZuri is still working on this site. Try again when it finishes.';
  end if;

  insert into public.site_versions (site_id, number, files, summary)
  select source.site_id, max(number) + 1, source.files, 'Restored version ' || source.number
  from public.site_versions where site_id = source.site_id
  returning id into new_version_id;
  update public.sites set current_version_id = new_version_id where id = source.site_id;
  insert into public.chat_messages (site_id, role, content, version_id)
  values (source.site_id, 'assistant', 'Restored version ' || source.number || '.', new_version_id);
end;
$$;
