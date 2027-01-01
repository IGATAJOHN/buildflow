-- Add, delete, and reorder page sections. All functions run as the caller, so the owner-only
-- RLS policies on pages/sections apply. Each one touches the parent site's updated_at.

-- The site renderer shows a single hero, always at the top of the page.
create unique index sections_one_hero_per_page on public.sections (page_id) where kind = 'hero';

create function public.create_section(p_page_id uuid, p_kind text)
returns setof public.sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_section public.sections;
begin
  insert into public.sections (page_id, kind, heading, body, position, visible, data)
  select
    p_page_id,
    p_kind,
    case p_kind
      when 'hero' then 'Welcome'
      when 'services' then 'Our services'
      when 'contact' then 'Get in touch'
      else 'New section'
    end,
    '',
    case when p_kind = 'hero' then coalesce(min(s.position) - 1, 0) else coalesce(max(s.position) + 1, 0) end,
    true,
    case p_kind
      when 'services' then '{"items":[]}'::jsonb
      when 'contact' then '{"address":"","phone":""}'::jsonb
      else '{}'::jsonb
    end
  from public.sections s
  where s.page_id = p_page_id
  returning * into created_section;

  update public.sites set name = name
  where id = (select site_id from public.pages where id = p_page_id);

  return next created_section;
  return;
end;
$$;

create function public.delete_section(p_section_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  parent_page_id uuid;
begin
  delete from public.sections where id = p_section_id returning page_id into parent_page_id;

  update public.sites set name = name
  where id = (select site_id from public.pages where id = parent_page_id);
end;
$$;

-- p_section_ids must list every section of the page exactly once, in the new order.
create function public.reorder_sections(p_page_id uuid, p_section_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_count integer;
begin
  update public.sections s
  set position = o.ordinal - 1
  from unnest(p_section_ids) with ordinality as o (id, ordinal)
  where s.id = o.id and s.page_id = p_page_id;
  get diagnostics updated_count = row_count;

  if updated_count <> cardinality(p_section_ids)
    or updated_count <> (select count(*) from public.sections where page_id = p_page_id)
  then
    raise exception 'The sections on this page have changed. Reload the page and try again.';
  end if;

  update public.sites set name = name
  where id = (select site_id from public.pages where id = p_page_id);
end;
$$;

revoke all on function public.create_section(uuid, text) from public, anon;
revoke all on function public.delete_section(uuid) from public, anon;
revoke all on function public.reorder_sections(uuid, uuid[]) from public, anon;
grant execute on function public.create_section(uuid, text) to authenticated;
grant execute on function public.delete_section(uuid) to authenticated;
grant execute on function public.reorder_sections(uuid, uuid[]) to authenticated;
