create function public.create_site_with_home(p_name text, p_slug text)
returns setof public.sites
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_site public.sites;
  created_page public.pages;
begin
  insert into public.sites (name, slug)
  values (p_name, p_slug)
  returning * into created_site;

  insert into public.pages (site_id, title, path, position, is_home)
  values (created_site.id, 'Home', 'home', 0, true)
  returning * into created_page;

  insert into public.sections (page_id, kind, heading, body, position, visible, data)
  values (
    created_page.id,
    'hero',
    'Welcome to ' || created_site.name,
    'Tell visitors what makes your business special.',
    0,
    true,
    '{}'::jsonb
  );

  return next created_site;
  return;
end;
$$;

create function public.create_page_with_default_section(p_site_id uuid, p_title text, p_path text)
returns setof public.pages
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created_page public.pages;
begin
  insert into public.pages (site_id, title, path, position, is_home)
  select p_site_id, p_title, p_path, coalesce(max(position) + 1, 0), false
  from public.pages
  where site_id = p_site_id
  returning * into created_page;

  insert into public.sections (page_id, kind, heading, body, position, visible, data)
  values (created_page.id, 'text', p_title, 'Add details for this page.', 0, true, '{}'::jsonb);

  update public.sites set name = name where id = p_site_id;

  return next created_page;
  return;
end;
$$;

create function public.update_section_and_touch(
  p_section_id uuid,
  p_heading text,
  p_body text,
  p_visible boolean,
  p_data jsonb
)
returns setof public.sections
language plpgsql
security invoker
set search_path = ''
as $$
declare
  updated_section public.sections;
  parent_site_id uuid;
begin
  update public.sections
  set heading = coalesce(p_heading, heading),
      body = coalesce(p_body, body),
      visible = coalesce(p_visible, visible),
      data = coalesce(p_data, data)
  where id = p_section_id
  returning * into updated_section;

  if not found then
    return;
  end if;

  select site_id into parent_site_id
  from public.pages
  where id = updated_section.page_id;

  update public.sites set name = name where id = parent_site_id;
  return next updated_section;
  return;
end;
$$;

revoke all on function public.create_site_with_home(text, text) from public, anon;
revoke all on function public.create_page_with_default_section(uuid, text, text) from public, anon;
revoke all on function public.update_section_and_touch(uuid, text, text, boolean, jsonb) from public, anon;
grant execute on function public.create_site_with_home(text, text) to authenticated;
grant execute on function public.create_page_with_default_section(uuid, text, text) to authenticated;
grant execute on function public.update_section_and_touch(uuid, text, text, boolean, jsonb) to authenticated;