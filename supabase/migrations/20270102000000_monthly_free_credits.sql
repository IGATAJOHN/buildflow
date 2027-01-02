-- Free credits come back: 5 a day, on up to 5 days a month, instead of 7 once.
-- Days and months start at 1am in Lagos, which is midnight UTC all year.
-- Free credits are used before bought ones. Unused free credits don't carry over.

alter table public.generations add column is_free boolean not null default false;
comment on column public.generations.is_free is 'Paid for by the free allowance, not by a bought credit.';

-- Until now the first 7 were free. Keeping that record means nobody loses credits they bought.
update public.generations g set is_free = true
from (
  select id, row_number() over (partition by owner_id order by created_at, id) as n
  from public.generations where status in ('running', 'succeeded')
) used
where used.id = g.id and used.n <= (select free_credits from public.billing_settings);

alter table public.billing_settings
  add column free_per_day integer not null default 5 check (free_per_day >= 0),
  add column free_days_per_month integer not null default 5 check (free_days_per_month between 0 and 31);

-- What someone can use now, and when their free credits next come back.
create function public.credit_details(p_owner_id uuid)
returns table (free_left integer, bought_left integer, resets_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  with period as (
    select date_trunc('day', now(), 'UTC') as today, date_trunc('month', now(), 'UTC') as month
  ), used as (
    select
      count(*) filter (where g.created_at >= period.today) as today,
      count(distinct date_trunc('day', g.created_at, 'UTC')) as days
    from period
    left join public.generations g
      on g.owner_id = p_owner_id and g.is_free and g.status in ('running', 'succeeded')
      and g.created_at >= period.month
  )
  select
    case when used.today = 0 and used.days >= s.free_days_per_month then 0
      else greatest(0, s.free_per_day - used.today) end::integer,
    greatest(0,
      (select coalesce(sum(p.credits), 0) from public.purchases p where p.owner_id = p_owner_id and p.status = 'paid')
      - (select count(*) from public.generations g
         where g.owner_id = p_owner_id and not g.is_free and g.status in ('running', 'succeeded'))
    )::integer,
    case when used.days >= s.free_days_per_month
      then date_trunc('month', (period.month at time zone 'UTC') + interval '1 month') at time zone 'UTC'
      else period.today + interval '24 hours' end
  from period, used, public.billing_settings s;
$$;

create or replace function public.credit_balance(p_owner_id uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select free_left + bought_left from public.credit_details(p_owner_id);
$$;

create or replace function public.get_credits()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'balance', d.free_left + d.bought_left,
    'free', s.free_per_day,
    'free_days', s.free_days_per_month,
    'free_left', d.free_left,
    'bought_left', d.bought_left,
    'resets_at', d.resets_at
  )
  from public.credit_details((select auth.uid())) d, public.billing_settings s;
$$;

-- As before, but records which kind of credit a request uses. The platform-wide limit now counts
-- free requests only, and people with bought credits use those when it has been reached.
create or replace function public.start_generation(p_owner_id uuid, p_site_id uuid, p_message text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  settings public.billing_settings;
  credits record;
  use_free boolean;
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

  select * into credits from public.credit_details(p_owner_id);
  if credits.free_left + credits.bought_left < 1 then
    return jsonb_build_object('status', 'no_credits');
  end if;

  if (
    select count(*) from public.generations
    where owner_id = p_owner_id and status = 'failed' and output_tokens > 0
      and created_at > now() - interval '24 hours'
  ) >= settings.daily_failed_prompts then
    return jsonb_build_object('status', 'too_many_failures');
  end if;

  use_free := credits.free_left > 0 and (
    select count(*) from public.generations
    where is_free and created_at > now() - interval '24 hours' and (status <> 'failed' or output_tokens > 0)
  ) < settings.daily_free_prompts;
  if not use_free and credits.bought_left < 1 then
    return jsonb_build_object('status', 'free_limit');
  end if;

  insert into public.generations (owner_id, site_id, is_free) values (p_owner_id, p_site_id, use_free)
  returning id into generation_id;
  insert into public.chat_messages (site_id, role, content) values (p_site_id, 'user', p_message);

  return jsonb_build_object('status', 'ok', 'id', generation_id);
end;
$$;

alter table public.billing_settings drop column free_credits;

revoke all on function public.credit_details(uuid) from public, anon, authenticated;
grant execute on function public.credit_details(uuid) to service_role;

-- Packs now start at 10,000 naira. Past purchases keep the name and price they were bought with.
update public.credit_packs set active = false where id = 'small';
update public.credit_packs set name = 'Starter', position = 1 where id = 'medium';
update public.credit_packs set name = 'Plus', position = 2 where id = 'large';
