-- Credits: every account gets some free prompts, then buys packs through Paystack.
-- The balance is always calculated: free credits + paid packs - prompts used.

-- One row, editable in the dashboard. Changing free_credits affects every account.
create table public.billing_settings (
  id boolean primary key default true check (id),
  free_credits integer not null default 7 check (free_credits >= 0),
  -- Prompts per 24 hours across all accounts that have never paid. Caps what free use can cost.
  daily_free_prompts integer not null default 100 check (daily_free_prompts >= 0),
  -- Failed prompts are free for the person but not for us, so each account gets this many per 24 hours.
  daily_failed_prompts integer not null default 10 check (daily_failed_prompts > 0)
);
insert into public.billing_settings default values;

create table public.credit_packs (
  id text primary key,
  name text not null,
  credits integer not null check (credits > 0),
  -- In kobo: 100 kobo = 1 naira.
  price_kobo integer not null check (price_kobo > 0),
  active boolean not null default true,
  position integer not null default 0
);
-- Placeholder prices, to be set once the real cost of a prompt has been measured.
insert into public.credit_packs (id, name, credits, price_kobo, position) values
  ('small', 'Small', 15, 500000, 1),
  ('medium', 'Medium', 32, 1000000, 2),
  ('large', 'Large', 70, 2000000, 3);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  -- Kept when an account is deleted, as a record of the payment.
  owner_id uuid references auth.users (id) on delete set null,
  reference text not null unique default 'bf-' || gen_random_uuid(),
  pack_name text not null,
  credits integer not null check (credits > 0),
  price_kobo integer not null check (price_kobo > 0),
  -- Set to 'refunded' by hand after refunding in Paystack; the credits are then taken back.
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded')),
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index purchases_owner_created on public.purchases (owner_id, created_at);

alter table public.billing_settings enable row level security;
alter table public.credit_packs enable row level security;
alter table public.purchases enable row level security;

create policy credit_packs_select on public.credit_packs
  for select to authenticated using (active);
create policy purchases_select_owner on public.purchases
  for select to authenticated using (owner_id = (select auth.uid()));

revoke all on public.billing_settings, public.credit_packs, public.purchases from anon, authenticated;
grant select on public.credit_packs, public.purchases to authenticated;
grant all on public.billing_settings, public.credit_packs, public.purchases to service_role;

create function public.credit_balance(p_owner_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select greatest(0, (
    (select free_credits from public.billing_settings)
    + (select coalesce(sum(credits), 0) from public.purchases where owner_id = p_owner_id and status = 'paid')
    - (select count(*) from public.generations where owner_id = p_owner_id and status in ('running', 'succeeded'))
  )::integer);
$$;

-- The signed-in user's own balance. Elevated rights, because users can't read usage records.
create function public.get_credits()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'balance', public.credit_balance((select auth.uid())),
    'free', (select free_credits from public.billing_settings)
  );
$$;

drop function public.start_generation(uuid, uuid, text, integer, integer);

-- Reserves an AI request: one at a time per site, and one credit each. A failed request gives the
-- credit back. Returns {"status": "ok"|"busy"|"no_credits"|"too_many_failures"|"free_limit", "id"}.
create function public.start_generation(p_owner_id uuid, p_site_id uuid, p_message text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  settings public.billing_settings;
  generation_id uuid;
begin
  -- One at a time, so two requests can't spend the same credit.
  perform pg_advisory_xact_lock(hashtext('buildflow.start_generation'));
  select * into settings from public.billing_settings;

  -- A function that was killed never reports back. The platform stops them after 400s at most.
  update public.generations set status = 'failed', finished_at = now()
  where status = 'running' and created_at < now() - interval '7 minutes';

  if exists (select 1 from public.generations where site_id = p_site_id and status = 'running') then
    return jsonb_build_object('status', 'busy');
  end if;

  if public.credit_balance(p_owner_id) < 1 then
    return jsonb_build_object('status', 'no_credits');
  end if;

  if (
    select count(*) from public.generations
    where owner_id = p_owner_id and status = 'failed' and output_tokens > 0
      and created_at > now() - interval '24 hours'
  ) >= settings.daily_failed_prompts then
    return jsonb_build_object('status', 'too_many_failures');
  end if;

  if not exists (select 1 from public.purchases where owner_id = p_owner_id and status = 'paid') and (
    select count(*) from public.generations g
    where g.created_at > now() - interval '24 hours' and (g.status <> 'failed' or g.output_tokens > 0)
      and not exists (select 1 from public.purchases p where p.owner_id = g.owner_id and p.status = 'paid')
  ) >= settings.daily_free_prompts then
    return jsonb_build_object('status', 'free_limit');
  end if;

  insert into public.generations (owner_id, site_id) values (p_owner_id, p_site_id)
  returning id into generation_id;
  insert into public.chat_messages (site_id, role, content) values (p_site_id, 'user', p_message);

  return jsonb_build_object('status', 'ok', 'id', generation_id);
end;
$$;

-- Records that Paystack confirmed a payment. Safe to call repeatedly: only the first call counts.
-- Returns true when the purchase is paid.
create function public.complete_purchase(
  p_reference text,
  p_amount_kobo integer,
  p_currency text,
  p_is_test boolean
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.purchases
  set status = 'paid', paid_at = now(), is_test = p_is_test
  where reference = p_reference and status = 'pending'
    and p_currency = 'NGN' and p_amount_kobo >= price_kobo;
  return exists (select 1 from public.purchases where reference = p_reference and status = 'paid');
end;
$$;

revoke all on function public.credit_balance(uuid) from public, anon, authenticated;
revoke all on function public.start_generation(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.complete_purchase(text, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.get_credits() from public, anon;
grant execute on function public.credit_balance(uuid) to service_role;
grant execute on function public.start_generation(uuid, uuid, text) to service_role;
grant execute on function public.complete_purchase(text, integer, text, boolean) to service_role;
grant execute on function public.get_credits() to authenticated;
