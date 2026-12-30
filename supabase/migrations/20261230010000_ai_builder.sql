-- Chat-driven site builder: generated files are stored as immutable versions of a site.

create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  number integer not null,
  files jsonb not null check (jsonb_typeof(files) = 'object'),
  summary text not null default '',
  created_at timestamptz not null default clock_timestamp(),
  constraint site_versions_number_unique unique (site_id, number)
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  version_id uuid references public.site_versions (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index chat_messages_site_created on public.chat_messages (site_id, created_at);

-- One row per AI request. Kept when a site is deleted, so deleting sites doesn't reset the limits.
create table public.generations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  site_id uuid references public.sites (id) on delete set null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz
);
create index generations_created on public.generations (created_at);
create index generations_owner_created on public.generations (owner_id, created_at);
create index generations_site on public.generations (site_id);

alter table public.sites
  add column current_version_id uuid references public.site_versions (id) on delete set null;

alter table public.site_versions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.generations enable row level security;

create policy site_versions_select_owner on public.site_versions
  for select to authenticated using (
    exists (select 1 from public.sites s where s.id = site_id and s.owner_id = (select auth.uid()))
  );
create policy chat_messages_select_owner on public.chat_messages
  for select to authenticated using (
    exists (select 1 from public.sites s where s.id = site_id and s.owner_id = (select auth.uid()))
  );

-- Browsers can only read versions and messages. All writes go through the functions below.
revoke all on public.site_versions, public.chat_messages, public.generations from anon, authenticated;
grant select on public.site_versions, public.chat_messages to authenticated;
grant all on public.site_versions, public.chat_messages, public.generations to service_role;

-- Reserves an AI request: one at a time per site, with daily limits per owner and for the platform.
-- Failed requests that used no tokens don't count. Returns {"status": "ok"|"busy"|"limit", "id"}.
create function public.start_generation(
  p_owner_id uuid,
  p_site_id uuid,
  p_message text,
  p_owner_limit integer,
  p_platform_limit integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  generation_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('buildflow.start_generation'));

  -- A function that was killed never reports back. The platform stops them after 400s at most.
  update public.generations set status = 'failed', finished_at = now()
  where status = 'running' and created_at < now() - interval '7 minutes';

  if exists (select 1 from public.generations where site_id = p_site_id and status = 'running') then
    return jsonb_build_object('status', 'busy');
  end if;

  if (
    select count(*) from public.generations
    where owner_id = p_owner_id and created_at > now() - interval '24 hours'
      and (status <> 'failed' or output_tokens > 0)
  ) >= p_owner_limit or (
    select count(*) from public.generations
    where created_at > now() - interval '24 hours' and (status <> 'failed' or output_tokens > 0)
  ) >= p_platform_limit then
    return jsonb_build_object('status', 'limit');
  end if;

  insert into public.generations (owner_id, site_id) values (p_owner_id, p_site_id)
  returning id into generation_id;
  insert into public.chat_messages (site_id, role, content) values (p_site_id, 'user', p_message);

  return jsonb_build_object('status', 'ok', 'id', generation_id);
end;
$$;

-- Records a finished request. p_files is null when the reply changed nothing.
create function public.finish_generation(
  p_generation_id uuid,
  p_succeeded boolean,
  p_message text,
  p_summary text,
  p_files jsonb,
  p_input_tokens integer,
  p_output_tokens integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_site_id uuid;
  new_version_id uuid;
begin
  update public.generations
  set status = case when p_succeeded then 'succeeded' else 'failed' end,
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      finished_at = now()
  where id = p_generation_id and status = 'running'
  returning site_id into target_site_id;

  if not found then
    raise exception 'This generation is no longer running.';
  end if;
  if target_site_id is null then
    return; -- The site was deleted meanwhile.
  end if;

  if p_succeeded and p_files is not null then
    perform 1 from public.sites where id = target_site_id for update;
    insert into public.site_versions (site_id, number, files, summary)
    select target_site_id, coalesce(max(number), 0) + 1, p_files, p_summary
    from public.site_versions where site_id = target_site_id
    returning id into new_version_id;
    update public.sites set current_version_id = new_version_id where id = target_site_id;
  end if;

  insert into public.chat_messages (site_id, role, content, version_id)
  values (target_site_id, 'assistant', p_message, new_version_id);
end;
$$;

-- Makes an earlier version current by copying it to a new version, so history is never lost.
-- Runs with elevated rights because owners can't write versions directly; ownership is checked here.
create function public.restore_version(p_version_id uuid)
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
    raise exception 'BuildFlow is still working on this site. Try again when it finishes.';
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

revoke all on function public.start_generation(uuid, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.finish_generation(uuid, boolean, text, text, jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.restore_version(uuid) from public, anon;
grant execute on function public.start_generation(uuid, uuid, text, integer, integer) to service_role;
grant execute on function public.finish_generation(uuid, boolean, text, text, jsonb, integer, integer) to service_role;
grant execute on function public.restore_version(uuid) to authenticated;
