-- =============================================================================
-- 0019  THE MONTH'S PLAN                                      24 December 2026
-- =============================================================================
-- Ammar: "I want an option to set a plan for the next month, and this should
-- only be put in by top people. What should be done by this month, what should
-- be sold, what is the percentage of our gain, and who is responsible to do
-- what exactly. You build the entire graph that people should walk in. The one
-- responsible for the advertisement has to enter every day, advertise this
-- amount of things, check if our advertisement is on the first page, second
-- page, third page."
--
--   1. ONE PLAN PER MONTH, a draft until it is published. Written by the owner,
--      and by whoever the owner allows. The team sees a published plan only.
--   2. GOALS: what should be sold, let, brought in, shown. Most count
--      themselves from what the site already records; a goal of any other kind
--      is counted by whoever it belongs to.
--   3. THE PATH: steps with a person, a first and a last day, and what comes
--      before what.
--   4. DUTIES: what one person does on the days of the week that were chosen,
--      and how much of it. Ticked that day, or the day after and marked late.
--      An older day is closed: nobody can fill last week in afterwards.
--   5. WHERE OUR ADVERT STANDS: somebody searches the portal the way a buyer
--      does and writes down the page they found us on. A person looks. Nothing
--      here reads another company's site.
--   6. MONEY: commission and gain are sent to the owner alone. Somebody allowed
--      to write the plan writes what to sell; the percentage stays the owner's.
--
-- Also: an owner's request now comes back whole (floor, view, instalments...),
-- so turning it into a unit does not mean typing it again.
-- Safe to run again.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. THE TABLES
-- -----------------------------------------------------------------------------
alter table public.desk_people add column if not exists may_plan boolean not null default false;

create table if not exists public.desk_plans (
  id         bigserial   primary key,
  month      date        not null unique check (extract(day from month) = 1),
  title      text        check (length(title) <= 160),
  note       text        check (length(note) <= 2000),
  state      text        not null default 'draft' check (state in ('draft', 'live')),
  live_at    timestamptz,
  created_by text        references public.desk_people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by text        references public.desk_people(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.desk_plan_goals (
  id         bigserial   primary key,
  plan       bigint      not null references public.desk_plans(id) on delete cascade,
  kind       text        not null check (kind in ('sale', 'rent', 'units', 'clients', 'visits', 'ads', 'other')),
  title      text        check (length(title) <= 160),
  place      text,
  qty        numeric     not null check (qty > 0 and qty <= 100000),
  price      numeric     check (price >= 0),            -- a usual price for one, or a month's rent
  pct_buyer  numeric     check (pct_buyer between 0 and 100),   -- owner only; a let: % of one month's rent
  pct_seller numeric     check (pct_seller between 0 and 100),
  person     text        references public.desk_people(id) on delete set null,
  by_day     date,
  did        numeric     not null default 0 check (did >= 0),    -- kind 'other' only
  sort       int         not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists desk_plan_goals_plan on public.desk_plan_goals (plan);

create table if not exists public.desk_plan_steps (
  id         bigserial   primary key,
  plan       bigint      not null references public.desk_plans(id) on delete cascade,
  title      text        not null check (length(btrim(title)) between 2 and 160),
  detail     text        check (length(detail) <= 1000),
  person     text        references public.desk_people(id) on delete set null,
  from_day   date        not null,
  to_day     date        not null check (to_day >= from_day),
  after      bigint      references public.desk_plan_steps(id) on delete set null,
  state      text        not null default 'todo' check (state in ('todo', 'doing', 'done', 'stuck')),
  said       text        check (length(said) <= 1000),
  said_by    text        references public.desk_people(id) on delete set null,
  said_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists desk_plan_steps_plan on public.desk_plan_steps (plan);

create table if not exists public.desk_duties (
  id         bigserial   primary key,
  plan       bigint      not null references public.desk_plans(id) on delete cascade,
  kind       text        not null check (kind in ('ads', 'check', 'calls', 'other')),
  title      text        not null check (length(btrim(title)) between 2 and 160),
  detail     text        check (length(detail) <= 1000),
  person     text        not null references public.desk_people(id) on delete cascade,
  amount     int         not null default 1 check (amount between 1 and 500),
  days       int[]       not null default '{0,1,2,3,4,6}',      -- 0 Sunday ... 5 Friday, 6 Saturday
  portals    text[]      not null default '{}',
  from_day   date        not null,
  to_day     date        not null check (to_day >= from_day),
  gone       boolean     not null default false,                -- stopped, and its past days are kept
  created_at timestamptz not null default now()
);
create index if not exists desk_duties_plan on public.desk_duties (plan);
create index if not exists desk_duties_person on public.desk_duties (person);

create table if not exists public.desk_duty_days (
  duty    bigint      not null references public.desk_duties(id) on delete cascade,
  day     date        not null,
  person  text        not null references public.desk_people(id) on delete cascade,
  n       int         not null default 0 check (n between 0 and 5000),
  note    text        check (length(note) <= 500),
  late    boolean     not null default false,
  at      timestamptz not null default now(),
  primary key (duty, day)
);

create table if not exists public.desk_ad_checks (
  id      bigserial   primary key,
  person  text        references public.desk_people(id) on delete set null,
  day     date        not null,
  at      timestamptz not null default now(),
  portal  text        not null check (portal in ('propertyfinder', 'bayut', 'dubizzle', 'aqarmap', 'facebook', 'google', 'other')),
  code    bigint,
  term    text        check (length(term) <= 160),               -- what was typed in the portal's search
  page    int         not null check (page between 0 and 4),     -- 1 2 3, 4 = further than that, 0 = not found
  rank    int         check (rank between 1 and 200),            -- its place on that page, if counted
  note    text        check (length(note) <= 500),
  gone    boolean     not null default false,
  check (code is not null or length(btrim(term)) >= 2)
);
create index if not exists desk_ad_checks_day on public.desk_ad_checks (day desc);

do $$
declare t text;
begin
  foreach t in array array['desk_plans', 'desk_plan_goals', 'desk_plan_steps', 'desk_duties', 'desk_duty_days', 'desk_ad_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;


-- -----------------------------------------------------------------------------
-- 2. SMALL THINGS EVERYTHING BELOW USES
-- -----------------------------------------------------------------------------
create or replace function public.desk_plans_may(p public.desk_people)
returns boolean language sql immutable as $$ select coalesce(p.role = 'owner' or p.may_plan, false); $$;

create or replace function public.desk_on(p_at timestamptz)
returns date language sql immutable as $$ select (p_at at time zone 'Africa/Cairo')::date; $$;

-- A date sent by the page, or nothing if it is not one.
create or replace function public.desk_date(p text)
returns date language plpgsql immutable as $$
begin
  if p ~ '^\d{4}-\d{2}-\d{2}$' then return p::date; end if;
  return null;
exception when others then return null;
end;
$$;

-- How far a goal has got, counted from what was already recorded.
create or replace function public.desk_goal_done(g public.desk_plan_goals, m date)
returns numeric
language sql stable security definer set search_path = public as $$
  select case g.kind
    when 'other' then g.did
    when 'sale' then (select count(*) from public.desk_deals d where d.state = 'ok' and d.kind = 'sale' and d.day >= m and d.day < m + interval '1 month'
        and (g.place is null or d.place = g.place) and (g.person is null or exists (select 1 from public.desk_deal_parts p where p.deal = d.id and p.person = g.person)))
    when 'rent' then (select count(*) from public.desk_deals d where d.state = 'ok' and d.kind = 'rent' and d.day >= m and d.day < m + interval '1 month'
        and (g.person is null or exists (select 1 from public.desk_deal_parts p where p.deal = d.id and p.person = g.person)))
    when 'units' then (select count(distinct a.ref) from public.desk_actions a where a.what = 'unit-new' and public.desk_on(a.at) >= m and public.desk_on(a.at) < m + interval '1 month' and (g.person is null or a.person = g.person))
    when 'clients' then case when g.person is null
        then (select count(*) from public.enquiries e where public.desk_on(e.created_at) >= m and public.desk_on(e.created_at) < m + interval '1 month')
        else (select count(distinct a.ref) from public.desk_actions a where a.what in ('lead-new', 'lead-add') and a.person = g.person and public.desk_on(a.at) >= m and public.desk_on(a.at) < m + interval '1 month') end
    when 'visits' then (select count(distinct x.k) from (
        select coalesce('c' || e.client::text, 'e' || e.id::text) || '/' || public.desk_on(e.at)::text as k from public.desk_events e
         where e.kind = 'visit' and e.state = 'done' and public.desk_on(e.at) >= m and public.desk_on(e.at) < m + interval '1 month' and (g.person is null or e.person = g.person)
        union all
        select 'c' || a.ref || '/' || public.desk_on(a.at)::text from public.desk_actions a
         where a.what = 'lead-visit' and a.meta->>'state' = 'done' and public.desk_on(a.at) >= m and public.desk_on(a.at) < m + interval '1 month' and (g.person is null or a.person = g.person)) x)
    when 'ads' then (select coalesce(sum(y.n), 0) from public.desk_duty_days y join public.desk_duties d on d.id = y.duty
         where d.kind = 'ads' and y.day >= m and y.day < m + interval '1 month' and (g.person is null or y.person = g.person))
    else 0 end::numeric;
$$;

-- How much of a duty was done on one day. Contacts are counted from the
-- clients' log too, so nobody writes the same call twice.
create or replace function public.desk_duty_n(d public.desk_duties, p_day date)
returns int
language sql stable security definer set search_path = public as $$
  select greatest(
    coalesce((select y.n from public.desk_duty_days y where y.duty = d.id and y.day = p_day), 0),
    case d.kind
      when 'calls' then (select count(distinct a.ref)::int from public.desk_actions a where a.person = d.person and a.what = 'lead-log' and coalesce(a.meta->>'how', '') <> 'note' and public.desk_on(a.at) = p_day)
      when 'check' then (select count(*)::int from public.desk_ad_checks c where c.person = d.person and c.day = p_day and not c.gone and (cardinality(d.portals) = 0 or c.portal = any (d.portals)))
      else 0 end);
$$;

create or replace function public.desk_duty_on(d public.desk_duties, p_day date)
returns boolean language sql immutable as $$
  select not d.gone and p_day between d.from_day and d.to_day and extract(dow from p_day)::int = any (d.days);
$$;

-- What still waits for this person today: duties not finished, and steps whose
-- last day is today or has passed. For whoever writes the plan, stuck steps.
create or replace function public.desk_plan_wait(p public.desk_people)
returns int
language sql stable security definer set search_path = public as $$
  select ((select count(*) from public.desk_duties d join public.desk_plans l on l.id = d.plan and l.state = 'live'
            where d.person = p.id and public.desk_duty_on(d, public.cairo_day()) and public.desk_duty_n(d, public.cairo_day()) < d.amount)
        + (select count(*) from public.desk_plan_steps s join public.desk_plans l on l.id = s.plan and l.state = 'live'
            where s.person = p.id and s.state in ('todo', 'doing') and s.to_day <= public.cairo_day() and l.month > public.cairo_day() - 62)
        + (select count(*) from public.desk_plan_steps s join public.desk_plans l on l.id = s.plan and l.state = 'live'
            where public.desk_plans_may(p) and s.state = 'stuck' and l.month > public.cairo_day() - 62))::int;
$$;


-- -----------------------------------------------------------------------------
-- 3. READING IT
-- -----------------------------------------------------------------------------
create or replace function public.desk_plan_get(p_token uuid, p_month date default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me public.desk_people; own boolean; may boolean; l public.desk_plans; t date := public.cairo_day();
  m date := date_trunc('month', coalesce(p_month, public.cairo_day()))::date; e date; rates jsonb; out jsonb;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  own := me.role = 'owner'; may := public.desk_plans_may(me);
  e := (m + interval '1 month - 1 day')::date;
  select * into l from public.desk_plans where month = m;
  if l.id is not null and l.state = 'draft' and not may then l := null; end if;
  select coalesce(r.deal_rates, '{}'::jsonb) into rates from public.desk_rules r limit 1;

  out := jsonb_build_object('ok', true, 'me', me.id, 'owner', own, 'may', may, 'month', m, 'last', e, 'today', t,
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', x.month, 'state', x.state) order by x.month) from public.desk_plans x where x.state = 'live' or may), '[]'::jsonb),
    'mates', coalesce((select jsonb_agg(public.desk_name(p.id) || jsonb_build_object('main', p.main_job) order by p.name_ar) from public.desk_people p where p.active), '[]'::jsonb),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'who', public.desk_name(c.person), 'mine', c.person = me.id, 'day', c.day, 'at', c.at, 'portal', c.portal, 'code', c.code, 'term', c.term,
                  'page', c.page, 'rank', c.rank, 'note', c.note) order by c.id desc)
        from (select * from public.desk_ad_checks where not gone and day > t - 60 order by id desc limit 600) c), '[]'::jsonb));
  if own then
    out := out || jsonb_build_object('rates', rates, 'writers', coalesce((select jsonb_agg(p.id) from public.desk_people p where p.active and p.may_plan), '[]'::jsonb));
  end if;
  if l.id is null then return out || jsonb_build_object('plan', null); end if;

  return out || jsonb_build_object(
    'plan', jsonb_build_object('id', l.id, 'title', l.title, 'note', l.note, 'state', l.state, 'live_at', l.live_at, 'by', public.desk_name(l.created_by)),
    'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'kind', g.kind, 'title', g.title, 'place', g.place, 'qty', g.qty, 'by_day', g.by_day,
                 'who', public.desk_name(g.person), 'done', public.desk_goal_done(g, m))
               || case when may then jsonb_build_object('price', g.price) else '{}'::jsonb end
               || case when own then jsonb_build_object('pct_buyer', g.pct_buyer, 'pct_seller', g.pct_seller,
                    'gain', case when g.kind in ('sale', 'rent') and g.price is not null and coalesce(g.pct_buyer, g.pct_seller) is not null
                                 then round(g.qty * g.price * (coalesce(g.pct_buyer, 0) + coalesce(g.pct_seller, 0)) / 100) end) else '{}'::jsonb end
               order by g.sort, g.id) from public.desk_plan_goals g where g.plan = l.id), '[]'::jsonb),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'detail', s.detail, 'who', public.desk_name(s.person), 'from', s.from_day, 'to', s.to_day, 'after', s.after,
                 'state', s.state, 'said', s.said, 'said_by', public.desk_name(s.said_by), 'said_at', s.said_at) order by s.from_day, s.to_day, s.id)
               from public.desk_plan_steps s where s.plan = l.id), '[]'::jsonb),
    'duties', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'detail', d.detail, 'who', public.desk_name(d.person), 'amount', d.amount, 'days', to_jsonb(d.days),
                 'portals', to_jsonb(d.portals), 'from', d.from_day, 'to', d.to_day)
               -- how it went, day by day: for the person it belongs to and for whoever writes the plan
               || case when may or d.person = me.id then jsonb_build_object('log', coalesce((
                    select jsonb_agg(jsonb_build_object('day', x.day, 'n', public.desk_duty_n(d, x.day), 'note', y.note, 'late', coalesce(y.late, false)) order by x.day)
                      from (select g::date as day from generate_series(greatest(d.from_day, public.desk_on(coalesce(l.live_at, now())))::timestamp, least(d.to_day, t)::timestamp, interval '1 day') g) x
                      left join public.desk_duty_days y on y.duty = d.id and y.day = x.day
                     where extract(dow from x.day)::int = any (d.days)), '[]'::jsonb)) else '{}'::jsonb end
               order by d.id) from public.desk_duties d where d.plan = l.id and not d.gone), '[]'::jsonb),
    -- what really came in this month, for the owner alone
    'got', case when own then (select jsonb_build_object('n', count(*), 'value', coalesce(sum(d.price) filter (where d.kind = 'sale'), 0), 'gain', coalesce(sum(d.com_buyer + d.com_seller - d.com_out), 0))
             from public.desk_deals d where d.state = 'ok' and d.day between m and e) end);
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. WRITING IT: the owner, and whoever the owner allows
-- -----------------------------------------------------------------------------
create or replace function public.desk_plan_save(p_token uuid, p_month date, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; m date := date_trunc('month', p_month)::date; l public.desk_plans; v_state text; t date := public.cairo_day();
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not public.desk_plans_may(me) then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if m is null or m > t + 370 then return jsonb_build_object('ok', false, 'why', 'nomonth'); end if;
  if m < date_trunc('month', t)::date then return jsonb_build_object('ok', false, 'why', 'past'); end if;
  if length(coalesce(p->>'title', '')) > 160 or length(coalesce(p->>'note', '')) > 2000 then return jsonb_build_object('ok', false, 'why', 'toolong'); end if;
  select * into l from public.desk_plans where month = m for update;
  v_state := coalesce(p->>'state', l.state, 'draft');
  if v_state not in ('draft', 'live') then return jsonb_build_object('ok', false, 'why', 'badstate'); end if;
  if l.id is null then
    insert into public.desk_plans (month, title, note, state, live_at, created_by, updated_by)
    values (m, nullif(btrim(p->>'title'), ''), nullif(btrim(p->>'note'), ''), 'draft', null, me.id, me.id) returning * into l;
    perform public.desk_note(p_token, 'plan-new', 'plan', l.id::text, jsonb_build_object('month', m));
  end if;
  if v_state = 'live' and l.state <> 'live'
     and not exists (select 1 from public.desk_plan_goals where plan = l.id union all select 1 from public.desk_plan_steps where plan = l.id union all select 1 from public.desk_duties where plan = l.id and not gone) then
    return jsonb_build_object('ok', false, 'why', 'empty', 'id', l.id);
  end if;
  update public.desk_plans set
    title = case when p ? 'title' then nullif(btrim(p->>'title'), '') else title end,
    note  = case when p ? 'note'  then nullif(btrim(p->>'note'), '')  else note end,
    state = v_state, live_at = case when v_state = 'live' then coalesce(live_at, now()) else live_at end,
    updated_by = me.id, updated_at = now()
  where id = l.id;
  if v_state <> l.state then perform public.desk_note(p_token, case when v_state = 'live' then 'plan-live' else 'plan-draft' end, 'plan', l.id::text, jsonb_build_object('month', m)); end if;
  return jsonb_build_object('ok', true, 'id', l.id, 'state', v_state);
end;
$$;

-- One goal, one step or one daily duty: added, changed, or taken off.
create or replace function public.desk_plan_item(p_token uuid, p_plan bigint, p_what text, p_id bigint, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; l public.desk_plans; own boolean; v_id bigint; e date; f date; o date; who text; rates jsonb; pl text;
  g public.desk_plan_goals; q numeric; pr numeric; pb numeric; ps numeric; k text; ds int[]; po text[]; a bigint;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not public.desk_plans_may(me) then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  own := me.role = 'owner';
  select * into l from public.desk_plans where id = p_plan;
  if l.id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if l.month < date_trunc('month', public.cairo_day())::date then return jsonb_build_object('ok', false, 'why', 'past'); end if;
  if p_what not in ('goal', 'step', 'duty') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  e := (l.month + interval '1 month - 1 day')::date;

  if coalesce((p->>'del')::boolean, false) then
    if p_what = 'goal' then delete from public.desk_plan_goals where id = p_id and plan = l.id;
    elsif p_what = 'step' then delete from public.desk_plan_steps where id = p_id and plan = l.id;
    -- days that were already worked stay in the record
    elsif exists (select 1 from public.desk_duty_days where duty = p_id) then update public.desk_duties set gone = true where id = p_id and plan = l.id;
    else delete from public.desk_duties where id = p_id and plan = l.id; end if;
    perform public.desk_note(p_token, 'plan-edit', 'plan', l.id::text, jsonb_build_object('what', p_what, 'gone', p_id));
    return jsonb_build_object('ok', true);
  end if;

  who := nullif(btrim(coalesce(p->>'person', '')), '');
  if who is not null and not exists (select 1 from public.desk_people where id = who and active) then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  if p_what = 'goal' then
    k := p->>'kind'; q := public.unit_num(p->>'qty'); pr := public.unit_num(p->>'price');
    if k not in ('sale', 'rent', 'units', 'clients', 'visits', 'ads', 'other') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
    if q is null or q <= 0 or q > 100000 then return jsonb_build_object('ok', false, 'why', 'noqty'); end if;
    if k = 'other' and length(btrim(coalesce(p->>'title', ''))) < 2 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
    if length(coalesce(p->>'title', '')) > 160 then return jsonb_build_object('ok', false, 'why', 'toolong'); end if;
    o := public.desk_date(p->>'by_day'); if o is not null and (o < l.month or o > e) then return jsonb_build_object('ok', false, 'why', 'badday'); end if;
    pl := case when k = 'sale' then nullif(btrim(coalesce(p->>'place', '')), '') end;
    if p_id is not null then select * into g from public.desk_plan_goals where id = p_id and plan = l.id; if g.id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if; end if;
    if own then
      pb := public.unit_num(p->>'pct_buyer'); ps := public.unit_num(p->>'pct_seller');
      if greatest(coalesce(pb, 0), coalesce(ps, 0)) > (case when k = 'rent' then 100 else 20 end) then return jsonb_build_object('ok', false, 'why', 'badpct'); end if;
    elsif g.id is not null and g.kind = k and g.place is not distinct from pl then
      pb := g.pct_buyer; ps := g.pct_seller;                    -- not theirs to see, and not lost either
    elsif k = 'sale' then
      select coalesce(r.deal_rates, '{}'::jsonb) into rates from public.desk_rules r limit 1;
      pb := public.unit_num(coalesce(rates->pl, rates->'other')->>'buyer'); ps := public.unit_num(coalesce(rates->pl, rates->'other')->>'seller');
    end if;
    if p_id is null then
      insert into public.desk_plan_goals (plan, kind, title, place, qty, price, pct_buyer, pct_seller, person, by_day)
      values (l.id, k, nullif(btrim(p->>'title'), ''), pl, q, case when k in ('sale', 'rent') then pr end, pb, ps, who, o) returning id into v_id;
    else
      update public.desk_plan_goals set kind = k, title = nullif(btrim(p->>'title'), ''), place = pl, qty = q, price = case when k in ('sale', 'rent') then pr end, pct_buyer = pb, pct_seller = ps, person = who, by_day = o where id = p_id;
      v_id := p_id;
    end if;
  else
    if length(btrim(coalesce(p->>'title', ''))) < 2 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
    if length(p->>'title') > 160 or length(coalesce(p->>'detail', '')) > 1000 then return jsonb_build_object('ok', false, 'why', 'toolong'); end if;
    f := coalesce(public.desk_date(p->>'from'), l.month); o := coalesce(public.desk_date(p->>'to'), e);
    if f < l.month or o > e then return jsonb_build_object('ok', false, 'why', 'badday'); end if;
    if o < f then return jsonb_build_object('ok', false, 'why', 'backwards'); end if;
    if who is null then return jsonb_build_object('ok', false, 'why', 'noperson'); end if;
    if p_what = 'step' then
      a := public.unit_num(p->>'after')::bigint;
      if a is not null then
        if a = p_id or not exists (select 1 from public.desk_plan_steps where id = a and plan = l.id) then return jsonb_build_object('ok', false, 'why', 'badafter'); end if;
        -- a ring of steps, each waiting for the next, could never start
        if p_id is not null and exists (with recursive up(i, n) as (select a, 1 union all select s.after, up.n + 1 from up join public.desk_plan_steps s on s.id = up.i where s.after is not null and up.n < 200) select 1 from up where i = p_id) then
          return jsonb_build_object('ok', false, 'why', 'ring');
        end if;
      end if;
      if p_id is null then insert into public.desk_plan_steps (plan, title, detail, person, from_day, to_day, after) values (l.id, btrim(p->>'title'), nullif(btrim(p->>'detail'), ''), who, f, o, a) returning id into v_id;
      else update public.desk_plan_steps set title = btrim(p->>'title'), detail = nullif(btrim(p->>'detail'), ''), person = who, from_day = f, to_day = o, after = a where id = p_id and plan = l.id returning id into v_id; end if;
    else
      k := p->>'kind'; q := public.unit_num(p->>'amount');
      if k not in ('ads', 'check', 'calls', 'other') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
      if q is null or q < 1 or q > 500 then return jsonb_build_object('ok', false, 'why', 'noqty'); end if;
      select coalesce(array_agg(distinct x::int), '{}') into ds from jsonb_array_elements_text(case when jsonb_typeof(p->'days') = 'array' then p->'days' else '[]'::jsonb end) x where x ~ '^[0-6]$';
      if cardinality(ds) = 0 then return jsonb_build_object('ok', false, 'why', 'nodays'); end if;
      select coalesce(array_agg(distinct x), '{}') into po from jsonb_array_elements_text(case when jsonb_typeof(p->'portals') = 'array' then p->'portals' else '[]'::jsonb end) x
        where x in ('propertyfinder', 'bayut', 'dubizzle', 'aqarmap', 'facebook', 'instagram', 'google', 'site', 'other');
      if p_id is null then insert into public.desk_duties (plan, kind, title, detail, person, amount, days, portals, from_day, to_day) values (l.id, k, btrim(p->>'title'), nullif(btrim(p->>'detail'), ''), who, q::int, ds, po, f, o) returning id into v_id;
      else
        -- given to somebody else: what the first person did stays theirs
        if exists (select 1 from public.desk_duties d join public.desk_duty_days y on y.duty = d.id where d.id = p_id and d.plan = l.id and d.person <> who) then
          update public.desk_duties set gone = true where id = p_id;
          insert into public.desk_duties (plan, kind, title, detail, person, amount, days, portals, from_day, to_day) values (l.id, k, btrim(p->>'title'), nullif(btrim(p->>'detail'), ''), who, q::int, ds, po, greatest(f, least(public.cairo_day(), o)), o) returning id into v_id;
        else update public.desk_duties set kind = k, title = btrim(p->>'title'), detail = nullif(btrim(p->>'detail'), ''), person = who, amount = q::int, days = ds, portals = po, from_day = f, to_day = o where id = p_id and plan = l.id and not gone returning id into v_id; end if;
      end if;
    end if;
  end if;
  if v_id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  update public.desk_plans set updated_by = me.id, updated_at = now() where id = l.id;
  if l.state = 'live' then perform public.desk_note(p_token, 'plan-edit', 'plan', l.id::text, jsonb_build_object('what', p_what, 'id', v_id)); end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Next month usually looks like this one: start from a copy.
create or replace function public.desk_plan_copy(p_token uuid, p_from date, p_to date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; a public.desk_plans; b public.desk_plans; r jsonb; m date := date_trunc('month', p_to)::date; e date; s record; ids jsonb := '{}'::jsonb; n bigint;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not public.desk_plans_may(me) then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  select * into a from public.desk_plans where month = date_trunc('month', p_from)::date;
  if a.id is null or a.month = m then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  r := public.desk_plan_save(p_token, m, '{}'::jsonb);
  if not (r->>'ok')::boolean then return r; end if;
  select * into b from public.desk_plans where month = m;
  if exists (select 1 from public.desk_plan_goals where plan = b.id union all select 1 from public.desk_plan_steps where plan = b.id union all select 1 from public.desk_duties where plan = b.id and not gone) then
    return jsonb_build_object('ok', false, 'why', 'notempty');
  end if;
  e := (m + interval '1 month - 1 day')::date;
  update public.desk_plans set title = coalesce(title, a.title), note = coalesce(note, a.note) where id = b.id;
  insert into public.desk_plan_goals (plan, kind, title, place, qty, price, pct_buyer, pct_seller, person, by_day, sort)
  select b.id, g.kind, g.title, g.place, g.qty, g.price, g.pct_buyer, g.pct_seller, (select p.id from public.desk_people p where p.id = g.person and p.active), least(m + (g.by_day - a.month), e), g.sort
    from public.desk_plan_goals g where g.plan = a.id order by g.sort, g.id;
  insert into public.desk_duties (plan, kind, title, detail, person, amount, days, portals, from_day, to_day)
  select b.id, d.kind, d.title, d.detail, d.person, d.amount, d.days, d.portals, m, e from public.desk_duties d join public.desk_people p on p.id = d.person and p.active where d.plan = a.id and not d.gone order by d.id;
  for s in select * from public.desk_plan_steps where plan = a.id order by id loop
    insert into public.desk_plan_steps (plan, title, detail, person, from_day, to_day)
    values (b.id, s.title, s.detail, (select p.id from public.desk_people p where p.id = s.person and p.active), least(m + (s.from_day - a.month), e), least(m + (s.to_day - a.month), e)) returning id into n;
    ids := ids || jsonb_build_object(s.id::text, n);
  end loop;
  for s in select * from public.desk_plan_steps where plan = a.id and after is not null loop
    update public.desk_plan_steps set after = (ids->>s.after::text)::bigint where id = (ids->>s.id::text)::bigint;
  end loop;
  return jsonb_build_object('ok', true, 'id', b.id);
end;
$$;

-- The owner lets somebody write the plan, or stops it.
create or replace function public.desk_plan_writer(p_token uuid, p_person text, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  update public.desk_people set may_plan = coalesce(p_on, false) where id = p_person and active and role <> 'owner';
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  perform public.desk_note(p_token, 'right-change', 'person', p_person, jsonb_build_object('right', 'plan', 'on', coalesce(p_on, false)));
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 5. WALKING IT: each person, their own part
-- -----------------------------------------------------------------------------
create or replace function public.desk_step_do(p_token uuid, p_id bigint, p_what text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; s public.desk_plan_steps; l public.desk_plans; b public.desk_plan_steps;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into s from public.desk_plan_steps where id = p_id for update;
  if s.id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  select * into l from public.desk_plans where id = s.plan;
  if s.person is distinct from me.id and not public.desk_plans_may(me) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  if l.state <> 'live' then return jsonb_build_object('ok', false, 'why', 'notlive'); end if;
  if p_what not in ('doing', 'done', 'stuck', 'todo') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if p_what in ('done', 'stuck') and length(btrim(coalesce(p_note, ''))) < 2 then return jsonb_build_object('ok', false, 'why', case when p_what = 'done' then 'noresult' else 'noreason' end); end if;
  if p_what in ('doing', 'done') and s.after is not null then
    select * into b from public.desk_plan_steps where id = s.after;
    if b.id is not null and b.state <> 'done' then return jsonb_build_object('ok', false, 'why', 'notyet', 'first', b.title, 'who', public.desk_name(b.person)); end if;
  end if;
  update public.desk_plan_steps set state = p_what, said = case when p_what = 'todo' then null else coalesce(nullif(btrim(left(p_note, 1000)), ''), said) end, said_by = me.id, said_at = now() where id = s.id;
  if p_what <> s.state then perform public.desk_note(p_token, 'step-' || p_what, 'step', s.id::text, jsonb_strip_nulls(jsonb_build_object('title', s.title, 'note', left(p_note, 200)))); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Today's count for a daily duty. Yesterday may still be filled in, marked late.
create or replace function public.desk_duty_do(p_token uuid, p_id bigint, p_n int, p_note text default null, p_day date default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_duties; l public.desk_plans; t date := public.cairo_day(); x date := coalesce(p_day, public.cairo_day()); was int; now_ int;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into d from public.desk_duties where id = p_id and not gone;
  if d.id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if d.person <> me.id then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  select * into l from public.desk_plans where id = d.plan;
  if l.state <> 'live' then return jsonb_build_object('ok', false, 'why', 'notlive'); end if;
  if x > t or x < t - 1 then return jsonb_build_object('ok', false, 'why', 'closedday'); end if;
  if not public.desk_duty_on(d, x) then return jsonb_build_object('ok', false, 'why', 'notthatday'); end if;
  if p_n is null or p_n < 0 or p_n > 5000 then return jsonb_build_object('ok', false, 'why', 'noqty'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('ok', false, 'why', 'toolong'); end if;
  was := public.desk_duty_n(d, x);
  insert into public.desk_duty_days (duty, day, person, n, note, late) values (d.id, x, me.id, p_n, nullif(btrim(p_note), ''), x < t)
  on conflict (duty, day) do update set n = excluded.n, note = coalesce(excluded.note, public.desk_duty_days.note), late = public.desk_duty_days.late or excluded.late, at = now();
  now_ := public.desk_duty_n(d, x);
  if was < d.amount and now_ >= d.amount then perform public.desk_note(p_token, 'duty-done', 'duty', d.id::text || '/' || x::text, jsonb_build_object('title', d.title, 'n', now_)); end if;
  return jsonb_build_object('ok', true, 'n', now_, 'amount', d.amount);
end;
$$;

-- "Other" goals count nothing by themselves: whoever holds one says how far it is.
create or replace function public.desk_goal_say(p_token uuid, p_id bigint, p_n numeric)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; g public.desk_plan_goals; l public.desk_plans;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into g from public.desk_plan_goals where id = p_id;
  if g.id is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  select * into l from public.desk_plans where id = g.plan;
  if g.person is distinct from me.id and not public.desk_plans_may(me) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  if g.kind <> 'other' then return jsonb_build_object('ok', false, 'why', 'counts'); end if;
  if l.state <> 'live' then return jsonb_build_object('ok', false, 'why', 'notlive'); end if;
  if l.month < date_trunc('month', public.cairo_day())::date then return jsonb_build_object('ok', false, 'why', 'past'); end if;
  if p_n is null or p_n < 0 or p_n > 1000000 then return jsonb_build_object('ok', false, 'why', 'noqty'); end if;
  update public.desk_plan_goals set did = p_n where id = g.id;
  perform public.desk_note(p_token, 'goal-count', 'goal', g.id::text, jsonb_build_object('title', g.title, 'from', g.did, 'to', p_n));
  return jsonb_build_object('ok', true);
end;
$$;

-- Where our advert was found today.
create or replace function public.desk_ad_check(p_token uuid, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; c public.desk_ad_checks; v_page int; v_code bigint; v_rank numeric; v_id bigint; t date := public.cairo_day(); o public.desk_ad_checks;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p ? 'undo' then                                             -- a slip, the same day, by the same person
    update public.desk_ad_checks set gone = true where id = public.unit_num(p->>'undo') and person = me.id and day = t;
    return jsonb_build_object('ok', found, 'why', case when not found then 'closedday' end);
  end if;
  v_page := public.unit_num(p->>'page')::int; v_code := public.unit_num(p->>'code')::bigint; v_rank := public.unit_num(p->>'rank');
  if coalesce(p->>'portal', '') not in ('propertyfinder', 'bayut', 'dubizzle', 'aqarmap', 'facebook', 'google', 'other') then return jsonb_build_object('ok', false, 'why', 'noportal'); end if;
  if v_page is null or v_page not between 0 and 4 then return jsonb_build_object('ok', false, 'why', 'nopage'); end if;
  if v_code is null and length(btrim(coalesce(p->>'term', ''))) < 2 then return jsonb_build_object('ok', false, 'why', 'nothing'); end if;
  if v_code is not null and not exists (select 1 from public.units where code = v_code) then return jsonb_build_object('ok', false, 'why', 'nounit'); end if;
  if length(coalesce(p->>'term', '')) > 160 or length(coalesce(p->>'note', '')) > 500 then return jsonb_build_object('ok', false, 'why', 'toolong'); end if;
  select * into o from public.desk_ad_checks where not gone and portal = p->>'portal' and code is not distinct from v_code
     and lower(btrim(coalesce(term, ''))) = lower(btrim(coalesce(p->>'term', ''))) order by id desc limit 1;
  insert into public.desk_ad_checks (person, day, portal, code, term, page, rank, note)
  values (me.id, t, p->>'portal', v_code, nullif(btrim(p->>'term'), ''), v_page, case when v_rank between 1 and 200 and v_page between 1 and 3 then v_rank::int end, nullif(btrim(p->>'note'), '')) returning id into v_id;
  -- without a unit there is nothing to link to, so the log must not call it one
  perform public.desk_note(p_token, 'ad-check', case when v_code is null then 'portal' else 'unit' end, coalesce(v_code::text, p->>'portal'), jsonb_build_object('portal', p->>'portal', 'page', v_page));
  return jsonb_build_object('ok', true, 'id', v_id, 'was', o.page);
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. AN OWNER'S REQUEST, WHOLE
-- -----------------------------------------------------------------------------
create or replace function public.desk_requests(
  p_token uuid, p_which text default 'open', p_limit int default 100)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; mine text; out jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  mine := lower(btrim(public.desk_label(me)));
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) into out
    from (
      select r.id, r.ref, r.created_at, r.name, r.phone, r.purpose, r.type,
             r.city, r.phase, r.model, r.area, r.beds, r.baths, r.floor, r.finishing, r."view", r.aspect, r.furnished,
             r.budget, r.paid_to_developer, r.monthly_instalment, r.years_left, r.delivery_date, r.photos, r.summary, r.message,
             r.stage, r.note, r.assigned_to, r.listing_code,
             public.desk_touch(me, r.assigned_to) as may_edit
        from public.requests r
       where (me.may_see_all or r.assigned_to is null or btrim(r.assigned_to) = '' or lower(btrim(r.assigned_to)) = mine)
         and case p_which
               when 'all'      then true
               when 'listed'   then r.stage = 'listed'
               when 'declined' then r.stage = 'declined'
               else r.stage in ('sent','checking')
             end
       order by r.created_at desc
       limit greatest(1, least(coalesce(p_limit, 100), 500))) x;
  return jsonb_build_object('ok', true, 'rows', out);
end;
$$;


-- -----------------------------------------------------------------------------
-- 7. THE REST OF THE OFFICE HEARS ABOUT IT
-- -----------------------------------------------------------------------------
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_pulse(uuid)'::regprocedure);
  if position('desk_plan_wait' in v) = 0 then
    n := replace(v, '''calls'', public.desk_calls_now(me),', '''calls'', public.desk_calls_now(me), ''plan'', public.desk_plan_wait(me),');
    if n = v then raise exception 'desk_pulse was not changed'; end if;
    execute n;
  end if;
end $$;

create or replace function public.desk_counts(p_what text)
returns boolean language sql immutable as $$
  select p_what in ('lead-log', 'lead-new', 'lead-add', 'lead-visit', 'job-done', 'job-ok', 'event-done', 'deal-new',
                    'unit-new', 'unit-edit', 'unit-status', 'unit-channels', 'request-decide', 'request-reply',
                    'duty-done', 'step-done', 'ad-check');
$$;


-- -----------------------------------------------------------------------------
-- 8. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_plans_may', 'desk_on', 'desk_date', 'desk_goal_done', 'desk_duty_n', 'desk_duty_on', 'desk_plan_wait', 'desk_plan_get', 'desk_plan_save', 'desk_plan_item',
              'desk_plan_copy', 'desk_plan_writer', 'desk_step_do', 'desk_duty_do', 'desk_goal_say', 'desk_ad_check', 'desk_requests', 'desk_pulse', 'desk_counts') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_plan_get', 'desk_plan_save', 'desk_plan_item', 'desk_plan_copy', 'desk_plan_writer', 'desk_step_do', 'desk_duty_do', 'desk_goal_say', 'desk_ad_check', 'desk_requests', 'desk_pulse') loop
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

commit;
select 'ok: 0019 the plan' as done;
