-- GitHub sync: a site can be linked to one repository, and changes flow both ways.
-- GitHub tokens are never stored. The server asks for short-lived ones when it needs them.

create table public.github_connections (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  login text,
  -- Repositories this person could write to when they last connected: [{id, installationId, name, private}].
  repositories jsonb not null default '[]' check (jsonb_typeof(repositories) = 'array'),
  refreshed_at timestamptz,
  -- A sign-in with GitHub that is under way.
  auth_state text,
  auth_verifier text,
  auth_started_at timestamptz,
  auth_site_id uuid references public.sites (id) on delete set null
);

create table public.github_links (
  site_id uuid primary key references public.sites (id) on delete cascade,
  installation_id bigint not null,
  -- The id survives renames, and stops a new repository with an old name from being used by mistake.
  repo_id bigint not null unique,
  repo_name text not null,
  status text not null default 'idle' check (status in ('idle', 'waiting', 'conflict', 'error')),
  message text not null default '',
  -- The commit and version that were last the same.
  last_sha text,
  last_version_id uuid references public.site_versions (id) on delete set null,
  synced_at timestamptz,
  -- Only one sync per site at a time. `pending` asks the running one to go round again.
  claim_id uuid,
  claimed_at timestamptz,
  pending boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.github_connections enable row level security;
alter table public.github_links enable row level security;

create policy github_connections_select_owner on public.github_connections
  for select to authenticated using (owner_id = (select auth.uid()));
create policy github_links_select_owner on public.github_links
  for select to authenticated using (
    exists (select 1 from public.sites s where s.id = site_id and s.owner_id = (select auth.uid()))
  );

-- Browsers can read what the page shows, not the sign-in secrets. All writes go through the server.
revoke all on public.github_connections, public.github_links from anon, authenticated;
grant select (owner_id, login, repositories, refreshed_at) on public.github_connections to authenticated;
grant select (site_id, repo_name, status, message, last_sha, last_version_id, synced_at, claimed_at)
  on public.github_links to authenticated;
grant all on public.github_connections, public.github_links to service_role;

-- Starts a sync. Returns null if the site isn't linked or a sync is already running, in which case
-- that one is asked to go round again. A sync that was cut off is taken over after two minutes.
create function public.claim_github_sync(p_site_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  link public.github_links;
begin
  select * into link from public.github_links where site_id = p_site_id for update;
  if not found then
    return null;
  end if;
  if link.claimed_at > now() - interval '2 minutes' then
    update public.github_links set pending = true where site_id = p_site_id;
    return null;
  end if;
  update public.github_links
  set claim_id = gen_random_uuid(), claimed_at = now(), pending = false
  where site_id = p_site_id
  returning * into link;
  return link.claim_id;
end;
$$;

-- Ends a sync and records how it went. Returns true if another round was asked for meanwhile.
create function public.release_github_sync(
  p_site_id uuid,
  p_claim_id uuid,
  p_status text,
  p_message text,
  p_repo_name text,
  p_sha text,
  p_version_id uuid
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  again boolean;
begin
  select pending into again from public.github_links
  where site_id = p_site_id and claim_id = p_claim_id for update;
  if not found then
    return false; -- Unlinked, or taken over after being cut off.
  end if;
  update public.github_links
  set status = p_status,
      message = p_message,
      repo_name = coalesce(p_repo_name, repo_name),
      last_sha = case when p_status = 'idle' then p_sha else last_sha end,
      last_version_id = case when p_status = 'idle' then p_version_id else last_version_id end,
      synced_at = case when p_status = 'idle' then now() else synced_at end,
      claim_id = null,
      claimed_at = null,
      pending = false
  where site_id = p_site_id;
  return again;
end;
$$;

-- Saves files from GitHub as a new version. Changes nothing if BuildFlow is working on the site
-- ("busy") or the site has moved on from the version the files were merged with ("changed").
create function public.import_github_version(
  p_site_id uuid,
  p_expected_version_id uuid,
  p_files jsonb,
  p_summary text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_id uuid;
  new_version_id uuid;
begin
  -- The same lock as start_generation, so an AI request can't start halfway through.
  perform pg_advisory_xact_lock(hashtext('buildflow.start_generation'));
  select current_version_id into current_id from public.sites where id = p_site_id for update;
  if not found or current_id is distinct from p_expected_version_id then
    return jsonb_build_object('status', 'changed');
  end if;
  if exists (
    select 1 from public.generations
    where site_id = p_site_id and status = 'running' and created_at > now() - interval '7 minutes'
  ) then
    return jsonb_build_object('status', 'busy');
  end if;

  insert into public.site_versions (site_id, number, files, summary)
  select p_site_id, coalesce(max(number), 0) + 1, p_files, p_summary
  from public.site_versions where site_id = p_site_id
  returning id into new_version_id;
  update public.sites set current_version_id = new_version_id where id = p_site_id;
  insert into public.chat_messages (site_id, role, content, version_id)
  values (p_site_id, 'assistant', 'I brought in your changes from GitHub.', new_version_id);
  return jsonb_build_object('status', 'ok', 'id', new_version_id);
end;
$$;

revoke all on function public.claim_github_sync(uuid) from public, anon, authenticated;
revoke all on function public.release_github_sync(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.import_github_version(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.claim_github_sync(uuid) to service_role;
grant execute on function public.release_github_sync(uuid, uuid, text, text, text, text, uuid) to service_role;
grant execute on function public.import_github_version(uuid, uuid, jsonb, text) to service_role;
