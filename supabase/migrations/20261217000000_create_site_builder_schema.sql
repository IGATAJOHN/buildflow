create table public.sites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  slug text not null unique,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  theme jsonb not null default '{"preset":"evergreen","accent":"citrus"}'::jsonb,
  published_snapshot jsonb,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sites_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 63),
  constraint sites_theme_format check (
    theme->>'preset' in ('evergreen', 'harbor', 'sunrise', 'slate')
    and theme->>'accent' in ('citrus', 'coral', 'sage', 'sky')
  )
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  title text not null,
  path text not null,
  position integer not null default 0,
  is_home boolean not null default false,
  constraint pages_site_path_unique unique (site_id, path)
);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  kind text not null check (kind in ('hero', 'services', 'contact', 'text')),
  heading text not null default '',
  body text not null default '',
  position integer not null default 0,
  visible boolean not null default true,
  data jsonb not null default '{}'::jsonb
);

create unique index pages_one_home_per_site on public.pages (site_id) where is_home;
create index sites_owner_updated_at on public.sites (owner_id, updated_at desc);
create index pages_site_position on public.pages (site_id, position);
create index sections_page_position on public.sections (page_id, position);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger sites_set_updated_at
before update on public.sites
for each row execute function public.set_updated_at();

alter table public.sites enable row level security;
alter table public.pages enable row level security;
alter table public.sections enable row level security;

create policy sites_select_owner on public.sites
  for select to authenticated using (owner_id = (select auth.uid()));
create policy sites_insert_owner on public.sites
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy sites_update_owner on public.sites
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy sites_delete_owner on public.sites
  for delete to authenticated using (owner_id = (select auth.uid()));

create policy pages_select_owner on public.pages
  for select to authenticated using (
    exists (
      select 1 from public.sites
      where sites.id = pages.site_id and sites.owner_id = (select auth.uid())
    )
  );
create policy pages_insert_owner on public.pages
  for insert to authenticated with check (
    exists (
      select 1 from public.sites
      where sites.id = pages.site_id and sites.owner_id = (select auth.uid())
    )
  );
create policy pages_update_owner on public.pages
  for update to authenticated
  using (
    exists (
      select 1 from public.sites
      where sites.id = pages.site_id and sites.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.sites
      where sites.id = pages.site_id and sites.owner_id = (select auth.uid())
    )
  );
create policy pages_delete_owner on public.pages
  for delete to authenticated using (
    exists (
      select 1 from public.sites
      where sites.id = pages.site_id and sites.owner_id = (select auth.uid())
    )
  );

create policy sections_select_owner on public.sections
  for select to authenticated using (
    exists (
      select 1
      from public.pages
      join public.sites on sites.id = pages.site_id
      where pages.id = sections.page_id and sites.owner_id = (select auth.uid())
    )
  );
create policy sections_insert_owner on public.sections
  for insert to authenticated with check (
    exists (
      select 1
      from public.pages
      join public.sites on sites.id = pages.site_id
      where pages.id = sections.page_id and sites.owner_id = (select auth.uid())
    )
  );
create policy sections_update_owner on public.sections
  for update to authenticated
  using (
    exists (
      select 1
      from public.pages
      join public.sites on sites.id = pages.site_id
      where pages.id = sections.page_id and sites.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.pages
      join public.sites on sites.id = pages.site_id
      where pages.id = sections.page_id and sites.owner_id = (select auth.uid())
    )
  );
create policy sections_delete_owner on public.sections
  for delete to authenticated using (
    exists (
      select 1
      from public.pages
      join public.sites on sites.id = pages.site_id
      where pages.id = sections.page_id and sites.owner_id = (select auth.uid())
    )
  );

revoke all on public.sites, public.pages, public.sections from anon, authenticated;
grant select, delete on public.sites to authenticated;
grant insert (name, slug, description, theme) on public.sites to authenticated;
grant update (name, slug, description, theme) on public.sites to authenticated;
grant select, insert, update, delete on public.pages, public.sections to authenticated;
grant all on public.sites, public.pages, public.sections to service_role;