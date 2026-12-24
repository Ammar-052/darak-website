-- =============================================================================
-- 0018 -- A DEAL IS EVERYBODY'S WHO WORKED ON IT
-- =============================================================================
-- Ammar, 24 December:
--   "Calculating the sum of the month... it's not something that I want everyone
--    to see because you can easily get envy. But I want to know, for example,
--    each member how much did they sell for this month."
--   "Who organizes it? Who approves each part? How is it divided so the credit
--    don't go to the last one who made the last sentence? It goes to each and
--    everyone who worked on selling what was sold."
--
--   1. A deal: the unit, the client, the price, the commission from each side.
--   2. Its parts: who brought the unit, who brought the client, who showed it,
--      who closed, who made the advert, who did the papers. The log already
--      knows most of this, so the page proposes the names (desk_deal_hint).
--   3. Each person says "yes, that is what I did" or "no, and here is why".
--      The owner approves the split. Nothing is anybody's before that.
--   4. Commission is collected in payments and handed over in payments. A
--      person's share becomes ready as the commission comes in.
--   5. WHO SEES MONEY: the owner sees all of it. A person sees their own share
--      and nobody else's. Nobody but the owner sees the office's part or how
--      the parts are weighted. That is decided here, not on the page.
--   6. The branches: a monthly goal, office costs, papers of a deal, a let
--      that is about to end, keys, the written agreement with a unit's owner,
--      a report for that owner, where a client came from.
--
-- The percentages are the owner's to set. Until he does, deals can be written
-- down but not approved. No page says money will be taken from anybody.
-- Safe to run again.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. THE TABLES
-- -----------------------------------------------------------------------------
alter table public.desk_rules  add column if not exists deal_pool    numeric check (deal_pool between 0 and 100);   -- the team's part of the commission, %
-- The usual commission from each side, place by place: Madinaty is not the New
-- Capital. {"madinaty": {"buyer": 1, "seller": 1}, "other": {...}}, in %.
alter table public.desk_rules  add column if not exists deal_rates   jsonb not null default '{}'::jsonb;
alter table public.desk_rules  add column if not exists deal_weights jsonb not null
  default '{"unit":25,"client":25,"show":20,"close":15,"ads":10,"papers":5}'::jsonb;
alter table public.desk_people add column if not exists goal   numeric check (goal >= 0);    -- sales this person aims for in a month
alter table public.enquiries   add column if not exists source text;                         -- where the client heard of us
alter table public.unit_private add column if not exists agreed_until date;                  -- the written agreement with the unit's owner
alter table public.unit_private add column if not exists agreed_only  boolean not null default false;   -- only with us

create table if not exists public.desk_deals (
  id           bigserial   primary key,
  kind         text        not null default 'sale' check (kind in ('sale', 'rent')),
  unit         text,
  place        text,                                                      -- which place's rate applies
  title        text        not null check (length(btrim(title)) between 2 and 200),
  client       bigint      references public.enquiries(id) on delete set null,
  buyer        text,
  buyer_phone  text,
  seller       text,
  seller_phone text,
  price        numeric     not null check (price > 0),
  com_buyer    numeric     not null default 0 check (com_buyer >= 0),
  com_seller   numeric     not null default 0 check (com_seller >= 0),
  com_out      numeric     not null default 0 check (com_out >= 0),      -- what another office takes
  out_name     text,
  day          date        not null,
  ends_on      date,                                                      -- a let: when the contract ends
  source       text,
  note         text,
  papers       jsonb       not null default '{}'::jsonb,
  state        text        not null default 'open' check (state in ('open', 'ok', 'no')),
  pool         numeric,
  why          text,
  created_by   text        references public.desk_people(id) on delete set null,
  created_at   timestamptz not null default now(),
  decided_by   text        references public.desk_people(id) on delete set null,
  decided_at   timestamptz,
  updated_at   timestamptz not null default now()
);
create index if not exists desk_deals_day on public.desk_deals (day desc);
create index if not exists desk_deals_unit on public.desk_deals (unit);

create table if not exists public.desk_deal_parts (
  id        bigserial   primary key,
  deal      bigint      not null references public.desk_deals(id) on delete cascade,
  person    text        not null references public.desk_people(id) on delete cascade,
  part      text        not null check (part in ('unit', 'client', 'show', 'close', 'ads', 'papers')),
  share     numeric,                       -- % of the team's part, set when approved
  amount    numeric,                       -- pounds, set when approved
  said      text        check (said in ('yes', 'no')),
  said_note text,
  said_at   timestamptz,
  self      boolean     not null default false,   -- added by the person themselves
  unique (deal, person, part)
);
create index if not exists desk_deal_parts_who on public.desk_deal_parts (person);

-- in: commission that arrived.  out: a share handed to the person it belongs to.
create table if not exists public.desk_deal_cash (
  id     bigserial   primary key,
  deal   bigint      not null references public.desk_deals(id) on delete cascade,
  way    text        not null check (way in ('in', 'out')),
  person text        references public.desk_people(id) on delete set null,
  amount numeric     not null check (amount > 0),
  day    date        not null,
  how    text,
  note   text,
  by_id  text        references public.desk_people(id) on delete set null,
  at     timestamptz not null default now(),
  gone   boolean     not null default false
);
create index if not exists desk_deal_cash_deal on public.desk_deal_cash (deal);

create table if not exists public.desk_costs (
  id     bigserial   primary key,
  day    date        not null,
  what   text        not null check (length(btrim(what)) between 2 and 160),
  amount numeric     not null check (amount > 0),
  by_id  text        references public.desk_people(id) on delete set null,
  at     timestamptz not null default now(),
  gone   boolean     not null default false
);

create table if not exists public.unit_keys (
  id     bigserial   primary key,
  code   bigint      not null references public.units(code) on delete cascade,
  what   text        not null check (what in ('take', 'back')),
  person text        references public.desk_people(id) on delete set null,
  note   text,
  at     timestamptz not null default now()
);
create index if not exists unit_keys_code on public.unit_keys (code, id desc);

alter table public.desk_deals      enable row level security;
alter table public.desk_deal_parts enable row level security;
alter table public.desk_deal_cash  enable row level security;
alter table public.desk_costs      enable row level security;
alter table public.unit_keys       enable row level security;
revoke all on public.desk_deals, public.desk_deal_parts, public.desk_deal_cash, public.desk_costs, public.unit_keys from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. HOW A SPLIT IS WORKED OUT
-- -----------------------------------------------------------------------------
-- Each part has a weight. Two people on one part share it. A part nobody did
-- is shared out among the parts somebody did, so the whole always reaches the
-- people who worked.
create or replace function public.desk_deal_shares(p_deal bigint)
returns table (id bigint, share numeric)
language sql stable security definer set search_path = public as $$
  with r as (select deal_weights as j from public.desk_rules limit 1),
       p as (select x.id, greatest(coalesce((r.j->>x.part)::numeric, 0), 0) / count(*) over (partition by x.part) as w
               from public.desk_deal_parts x, r where x.deal = p_deal),
       t as (select sum(w) as s, count(*) as n from p)
  select p.id, round(case when t.s > 0 then p.w / t.s * 100 else 100.0 / t.n end, 2) from p, t;
$$;

-- What has come in of a commission, 0 to 1.
create or replace function public.desk_deal_ratio(d public.desk_deals)
returns numeric
language sql stable security definer set search_path = public as $$
  select case when d.com_buyer + d.com_seller <= 0 then 0
    else least(1, coalesce((select sum(c.amount) from public.desk_deal_cash c where c.deal = d.id and c.way = 'in' and not c.gone), 0)
                  / (d.com_buyer + d.com_seller)) end;
$$;

-- One person on one deal: theirs, ready to be handed over, handed over.
create or replace function public.desk_deal_of(d public.desk_deals, p_person text)
returns jsonb
language sql stable security definer set search_path = public as $$
  with a as (select coalesce(sum(p.amount), 0) as amount, coalesce(sum(p.share), 0) as share
               from public.desk_deal_parts p where p.deal = d.id and p.person = p_person),
       o as (select coalesce(sum(c.amount), 0) as paid from public.desk_deal_cash c
              where c.deal = d.id and c.way = 'out' and c.person = p_person and not c.gone)
  select case when d.state <> 'ok' then null else jsonb_build_object('amount', a.amount, 'paid', o.paid,
           'ready', greatest(0, floor(a.amount * public.desk_deal_ratio(d)) - o.paid)) end from a, o;
$$;

-- A deal, as this person may see it.
create or replace function public.desk_deal_json(me public.desk_people, d public.desk_deals)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
      'id', d.id, 'kind', d.kind, 'unit', d.unit, 'place', d.place, 'title', d.title, 'client', d.client, 'buyer', d.buyer,
      'price', d.price, 'day', d.day, 'ends_on', d.ends_on, 'source', d.source, 'note', d.note, 'papers', d.papers,
      'state', d.state, 'why', d.why, 'by', public.desk_name(d.created_by), 'at', d.created_at,
      'may_edit', d.state = 'open' and (d.created_by = me.id or me.role = 'owner'),
      'may_drop', d.state = 'open' and d.created_by = me.id,
      'mine', public.desk_deal_of(d, me.id),
      'parts', coalesce((select jsonb_agg(public.desk_name(p.person) || jsonb_build_object('part', p.part, 'said', p.said, 'said_note', p.said_note, 'self', p.self)
                  || case when me.role = 'owner' then jsonb_build_object('id', p.id, 'amount', p.amount, 'share', coalesce(p.share, s.share)) else '{}'::jsonb end
                  order by array_position(array['unit', 'client', 'show', 'close', 'ads', 'papers'], p.part), p.id)
                from public.desk_deal_parts p left join public.desk_deal_shares(d.id) s on s.id = p.id where p.deal = d.id), '[]'::jsonb))
    || case when me.role = 'owner' or d.created_by = me.id then jsonb_build_object(
      'com_buyer', d.com_buyer, 'com_seller', d.com_seller, 'com_out', d.com_out, 'out_name', d.out_name,
      'buyer_phone', d.buyer_phone, 'seller', d.seller, 'seller_phone', d.seller_phone) else '{}'::jsonb end
    || case when me.role = 'owner' then jsonb_build_object(
      'pool', d.pool, 'net', d.com_buyer + d.com_seller - d.com_out, 'ratio', public.desk_deal_ratio(d),
      'got', coalesce((select sum(c.amount) from public.desk_deal_cash c where c.deal = d.id and c.way = 'in' and not c.gone), 0),
      'cash', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'way', c.way, 'who', public.desk_name(c.person), 'amount', c.amount, 'day', c.day, 'how', c.how, 'note', c.note) order by c.day, c.id)
                 from public.desk_deal_cash c where c.deal = d.id and not c.gone), '[]'::jsonb),
      'people', coalesce((select jsonb_agg(public.desk_name(x.person) || coalesce(public.desk_deal_of(d, x.person), '{}'::jsonb) order by x.person)
                 from (select distinct person from public.desk_deal_parts where deal = d.id) x), '[]'::jsonb)) else '{}'::jsonb end;
$$;


-- -----------------------------------------------------------------------------
-- 3. THE PAGE
-- -----------------------------------------------------------------------------
create or replace function public.desk_deals(p_token uuid, p_month date default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me public.desk_people; r public.desk_rules; own boolean;
  a date := date_trunc('month', coalesce(p_month, public.cairo_day()))::date;
  z date := (date_trunc('month', coalesce(p_month, public.cairo_day())) + interval '1 month')::date;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  own := me.role = 'owner';
  select * into r from public.desk_rules limit 1;

  return jsonb_build_object('ok', true, 'me', me.id, 'owner', own, 'month', a, 'today', public.cairo_day(),
    'usual', coalesce(r.deal_rates, '{}'::jsonb),
    'mates', (select jsonb_agg(public.desk_name(id) order by name_ar) from public.desk_people where active),
    -- this month, and anything older that still waits for somebody
    'rows', coalesce((select jsonb_agg(public.desk_deal_json(me, d) order by (d.state = 'open') desc, d.day desc, d.id desc)
      from public.desk_deals d
     where (own or d.created_by = me.id or exists (select 1 from public.desk_deal_parts p where p.deal = d.id and p.person = me.id))
       and ((d.day >= a and d.day < z) or d.state = 'open'
            or (d.state = 'ok' and case when own then public.desk_deal_ratio(d) < 1
                       or exists (select 1 from (select distinct person from public.desk_deal_parts where deal = d.id) x where (public.desk_deal_of(d, x.person)->>'ready')::numeric > 0)
                  else (public.desk_deal_of(d, me.id)->>'amount')::numeric > (public.desk_deal_of(d, me.id)->>'paid')::numeric end))), '[]'::jsonb),
    -- my own month, and only mine
    'my', (select jsonb_build_object('n', count(distinct d.id), 'value', coalesce(round(sum(d.price * p.share / 100)), 0), 'amount', coalesce(sum(p.amount), 0), 'goal', me.goal)
             from public.desk_deals d join public.desk_deal_parts p on p.deal = d.id and p.person = me.id
            where d.state = 'ok' and d.day >= a and d.day < z)
          || (select jsonb_build_object('ready', coalesce(sum((x.o->>'ready')::numeric), 0), 'paid', coalesce(sum((x.o->>'paid')::numeric), 0),
                                        'left', coalesce(sum((x.o->>'amount')::numeric - (x.o->>'paid')::numeric), 0))
                from (select public.desk_deal_of(d, me.id) as o from public.desk_deals d
                       where d.state = 'ok' and exists (select 1 from public.desk_deal_parts p where p.deal = d.id and p.person = me.id)) x),
    -- a let about to end: call before somebody else does
    'ends', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'unit', d.unit, 'buyer', d.buyer, 'phone', case when own or d.created_by = me.id then d.buyer_phone end, 'ends_on', d.ends_on) order by d.ends_on)
      from public.desk_deals d where d.kind = 'rent' and d.state = 'ok' and d.ends_on between public.cairo_day() - 30 and public.cairo_day() + 75
       and (own or d.created_by = me.id or exists (select 1 from public.desk_deal_parts p where p.deal = d.id and p.person = me.id))), '[]'::jsonb))
  || case when not own then '{}'::jsonb else jsonb_build_object(
    'rules', jsonb_build_object('pool', r.deal_pool, 'rates', coalesce(r.deal_rates, '{}'::jsonb), 'weights', r.deal_weights),
    'sum', (select jsonb_build_object('n', count(*), 'value', coalesce(sum(d.price), 0), 'net', coalesce(sum(d.com_buyer + d.com_seller - d.com_out), 0),
              'team', coalesce(sum((select sum(p.amount) from public.desk_deal_parts p where p.deal = d.id)), 0))
              from public.desk_deals d where d.state = 'ok' and d.day >= a and d.day < z)
      || jsonb_build_object(
        'wait', (select count(*) from public.desk_deals d where d.state = 'open'),
        'got', (select coalesce(sum(c.amount), 0) from public.desk_deal_cash c join public.desk_deals d on d.id = c.deal where c.way = 'in' and not c.gone and d.state <> 'no' and c.day >= a and c.day < z),
        'given', (select coalesce(sum(c.amount), 0) from public.desk_deal_cash c join public.desk_deals d on d.id = c.deal where c.way = 'out' and not c.gone and c.day >= a and c.day < z),
        'costs', (select coalesce(sum(c.amount), 0) from public.desk_costs c where not c.gone and c.day >= a and c.day < z),
        'ready', (select coalesce(sum((public.desk_deal_of(d, x.person)->>'ready')::numeric), 0) from public.desk_deals d
                   cross join lateral (select distinct person from public.desk_deal_parts where deal = d.id) x where d.state = 'ok')),
    'people', coalesce((select jsonb_agg(public.desk_name(p.id) || jsonb_build_object('goal', p.goal, 'n', x.n, 'value', x.value, 'amount', x.amount, 'ready', x.ready, 'paid', x.paid) order by x.value desc, p.name_ar)
      from public.desk_people p
      cross join lateral (select count(distinct d.id) filter (where d.day >= a and d.day < z) as n,
              coalesce(round(sum(d.price * q.share / 100) filter (where d.day >= a and d.day < z)), 0) as value,
              coalesce(sum(q.amount) filter (where d.day >= a and d.day < z), 0) as amount,
              (select coalesce(sum((public.desk_deal_of(e, p.id)->>'ready')::numeric), 0) from public.desk_deals e where e.state = 'ok'
                  and exists (select 1 from public.desk_deal_parts y where y.deal = e.id and y.person = p.id)) as ready,
              (select coalesce(sum(c.amount), 0) from public.desk_deal_cash c where c.way = 'out' and c.person = p.id and not c.gone and c.day >= a and c.day < z) as paid
           from public.desk_deals d join public.desk_deal_parts q on q.deal = d.id and q.person = p.id where d.state = 'ok') x
      where p.active or x.n > 0 or x.ready > 0), '[]'::jsonb),
    'months', (select jsonb_agg(jsonb_build_object('month', m::date, 'n', (select count(*) from public.desk_deals d where d.state = 'ok' and d.day >= m and d.day < m + interval '1 month'),
                 'net', (select coalesce(sum(d.com_buyer + d.com_seller - d.com_out), 0) from public.desk_deals d where d.state = 'ok' and d.day >= m and d.day < m + interval '1 month')) order by m)
                 from generate_series(a - interval '5 months', a::timestamp, interval '1 month') m),
    'from', coalesce((select jsonb_agg(jsonb_build_object('source', x.s, 'n', x.n, 'net', x.net) order by x.net desc)
                 from (select coalesce(d.source, '') as s, count(*) as n, sum(d.com_buyer + d.com_seller - d.com_out) as net
                         from public.desk_deals d where d.state = 'ok' and d.day >= a - interval '11 months' and d.day < z group by 1) x), '[]'::jsonb),
    'costs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'day', c.day, 'what', c.what, 'amount', c.amount) order by c.day desc, c.id desc)
                 from public.desk_costs c where not c.gone and c.day >= a and c.day < z), '[]'::jsonb)) end;
end;
$$;

-- Who worked on this, according to what was really written down as it
-- happened. A proposal: whoever writes the deal can change it, the people
-- named answer for themselves, and the owner decides.
create or replace function public.desk_deal_hint(p_token uuid, p_unit text, p_client bigint default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; v_unit text := nullif(regexp_replace(translate(coalesce(p_unit, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), ''); q public.enquiries;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_client is not null then select * into q from public.enquiries where id = p_client; end if;
  return jsonb_build_object('ok', true, 'source', q.source, 'rows', coalesce((
    with h as (
      select u.created_by as person, 'unit' as part, 'added' as why from public.units u where u.code::text = v_unit and u.created_by is not null
      union all
      select p.id, 'unit', 'holds' from public.units u join public.desk_people p on lower(btrim(p.agent_name)) = lower(btrim(u.agent))
        where u.code::text = v_unit and u.created_by is null
      union all
      select (select a.person from public.desk_actions a where a.subject = 'enquiry' and a.ref = p_client::text
                 and a.what in ('lead-new', 'lead-add', 'lead-take', 'lead-log') order by a.at limit 1), 'client', 'first' where p_client is not null
      union all
      select e.person, 'show', 'visit' from public.desk_events e where e.kind = 'visit' and e.state = 'done'
        and ((p_client is not null and e.client = p_client) or (p_client is null and v_unit is not null and e.unit = v_unit))
      union all
      select a.person, 'show', 'visit' from public.desk_actions a where a.subject = 'enquiry' and a.ref = p_client::text and a.what = 'lead-visit' and a.meta->>'state' = 'done'
      union all
      select p.id, 'close', 'holds' from public.desk_people p where p_client is not null and lower(btrim(public.desk_label(p))) = lower(btrim(coalesce(q.assigned_to, '')))
      union all
      select j.done_by, case when j.kind = 'contract' then 'papers' else 'ads' end, j.kind from public.desk_jobs j
        where v_unit is not null and j.about_kind = 'unit' and j.about_ref = v_unit and j.status = 'done' and j.kind in ('photos', 'video', 'publish', 'social', 'details', 'contract')
    )
    select jsonb_agg(public.desk_name(x.person) || jsonb_build_object('part', x.part, 'why', x.why) order by x.part)
      from (select h.person, h.part, min(h.why) as why from h join public.desk_people p on p.id = h.person and p.active group by h.person, h.part) x), '[]'::jsonb));
end;
$$;

create or replace function public.desk_deal_save(p_token uuid, p_id bigint, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; d public.desk_deals; q public.enquiries; t record; x jsonb;
  v_unit text := nullif(regexp_replace(translate(coalesce(p->>'unit', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), '');
  v_title text := left(btrim(coalesce(p->>'title', '')), 200);
  v_kind text := coalesce(nullif(p->>'kind', ''), 'sale');
  v_price numeric := public.unit_num(p->>'price');
  v_b numeric := coalesce(public.unit_num(p->>'com_buyer'), 0); v_s numeric := coalesce(public.unit_num(p->>'com_seller'), 0);
  v_o numeric := coalesce(public.unit_num(p->>'com_out'), 0);
  v_day date; v_ends date; v_client bigint := nullif(p->>'client', '')::bigint; v_new boolean := p_id is null; v_n int := 0;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  begin v_day := coalesce(nullif(p->>'day', '')::date, public.cairo_day()); v_ends := nullif(p->>'ends_on', '')::date;
  exception when others then return jsonb_build_object('ok', false, 'why', 'noday'); end;
  if length(v_title) < 2 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
  if v_kind not in ('sale', 'rent') then return jsonb_build_object('ok', false, 'why', 'badkind'); end if;
  if coalesce(v_price, 0) <= 0 then return jsonb_build_object('ok', false, 'why', 'noprice'); end if;
  if v_b < 0 or v_s < 0 or v_o < 0 or v_b + v_s <= 0 then return jsonb_build_object('ok', false, 'why', 'nocom'); end if;
  -- a slipped zero: no commission here is a fifth of a sale, or more than three months of a let
  if v_b + v_s > v_price * (case when v_kind = 'rent' then 3 else 0.2 end) then return jsonb_build_object('ok', false, 'why', 'bigcom'); end if;
  if v_o >= v_b + v_s then return jsonb_build_object('ok', false, 'why', 'bigout'); end if;
  if v_day > public.cairo_day() + 1 or v_day < public.cairo_day() - 1500 then return jsonb_build_object('ok', false, 'why', 'noday'); end if;
  if v_ends is not null and v_ends <= v_day then return jsonb_build_object('ok', false, 'why', 'noend'); end if;
  if v_unit is not null and not exists (select 1 from public.units where code::text = v_unit) then return jsonb_build_object('ok', false, 'why', 'nounit'); end if;
  if jsonb_typeof(p->'parts') is distinct from 'array' or jsonb_array_length(p->'parts') = 0 then return jsonb_build_object('ok', false, 'why', 'nopeople'); end if;
  if jsonb_array_length(p->'parts') > 40 then return jsonb_build_object('ok', false, 'why', 'nopeople'); end if;
  for x in select * from jsonb_array_elements(p->'parts') loop
    if coalesce(x->>'part', '') not in ('unit', 'client', 'show', 'close', 'ads', 'papers')
       or not exists (select 1 from public.desk_people where id = x->>'person') then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  end loop;

  if v_new then
    if v_unit is not null and not coalesce((p->>'force')::boolean, false) then
      select e.id, e.day, public.desk_name(e.created_by) as who into t from public.desk_deals e
       where e.unit = v_unit and e.kind = v_kind and e.state <> 'no' and e.day > v_day - 180 order by e.id desc limit 1;
      if found then return jsonb_build_object('ok', false, 'why', 'twindeal', 'day', t.day, 'who', t.who); end if;
    end if;
  else
    select * into d from public.desk_deals where id = p_id for update;
    if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
    if d.created_by is distinct from me.id and me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
    if d.state <> 'open' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  end if;
  -- a client card: only one this person may work on
  if v_client is not null and (v_new or v_client is distinct from d.client) then
    select * into q from public.enquiries where id = v_client;
    if not found then v_client := null;
    elsif not (me.may_see_all or public.desk_touch(me, q.assigned_to)) then return jsonb_build_object('ok', false, 'why', 'theirclient'); end if;
  end if;

  if v_new then
    insert into public.desk_deals (kind, unit, title, price, day, created_by) values (v_kind, v_unit, v_title, v_price, v_day, me.id) returning * into d;
  end if;
  update public.desk_deals set kind = v_kind, unit = v_unit, title = v_title,
    place = nullif(left(regexp_replace(lower(coalesce(p->>'place', '')), '[^a-z_]', '', 'g'), 20), ''), client = v_client, price = v_price,
    buyer = nullif(left(btrim(coalesce(p->>'buyer', q.name, '')), 120), ''), buyer_phone = nullif(left(btrim(coalesce(p->>'buyer_phone', q.phone, '')), 30), ''),
    seller = nullif(left(btrim(coalesce(p->>'seller', '')), 120), ''), seller_phone = nullif(left(btrim(coalesce(p->>'seller_phone', '')), 30), ''),
    com_buyer = v_b, com_seller = v_s, com_out = v_o, out_name = nullif(left(btrim(coalesce(p->>'out_name', '')), 120), ''),
    day = v_day, ends_on = case when v_kind = 'rent' then v_ends end, source = coalesce(nullif(left(btrim(coalesce(p->>'source', '')), 40), ''), q.source),
    note = nullif(left(btrim(coalesce(p->>'note', '')), 2000), ''), updated_at = now()
  where id = d.id returning * into d;

  -- keep an answer that is still about the same part, drop the rest
  delete from public.desk_deal_parts y where y.deal = d.id
     and not exists (select 1 from jsonb_array_elements(p->'parts') z where z->>'person' = y.person and z->>'part' = y.part);
  insert into public.desk_deal_parts (deal, person, part, said, said_at)
    select distinct d.id, z->>'person', z->>'part', case when z->>'person' = me.id then 'yes' end, case when z->>'person' = me.id then now() end
      from jsonb_array_elements(p->'parts') z
  on conflict (deal, person, part) do nothing;
  -- somebody said "not right" and it has been changed: ask again
  if not v_new then update public.desk_deal_parts set said = null, said_note = null, said_at = null where deal = d.id and said = 'no'; end if;
  select count(*) into v_n from public.desk_deal_parts where deal = d.id;

  if v_new and d.client is not null then
    update public.enquiries set status = 'won', next_at = null, next_step = null, handled_at = now() where id = d.client and status <> 'won';
  end if;
  perform public.desk_note(p_token, case when v_new then 'deal-new' else 'deal-edit' end, 'deal', d.id::text, jsonb_build_object('title', d.title, 'people', v_n));
  return jsonb_build_object('ok', true, 'id', d.id);
end;
$$;

-- "Yes, that is what I did", or "no", with why.
create or replace function public.desk_deal_say(p_token uuid, p_id bigint, p_yes boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_deals; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), ''); n int;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into d from public.desk_deals where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if d.state <> 'open' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if not p_yes and v_note is null then return jsonb_build_object('ok', false, 'why', 'noreason'); end if;
  update public.desk_deal_parts set said = case when p_yes then 'yes' else 'no' end, said_note = v_note, said_at = now() where deal = d.id and person = me.id;
  get diagnostics n = row_count;
  if n = 0 then
    -- "I worked on it and my name is not there": the owner reads it on the deal
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;
  perform public.desk_note(p_token, 'deal-say', 'deal', d.id::text, jsonb_strip_nulls(jsonb_build_object('title', d.title, 'yes', p_yes, 'note', v_note)));
  return jsonb_build_object('ok', true);
end;
$$;

-- "I worked on this one too." The name goes on the deal as something for the
-- owner to look at; it changes nobody's share until he approves.
create or replace function public.desk_deal_claim(p_token uuid, p_unit text, p_part text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_deals; v_unit text := nullif(regexp_replace(translate(coalesce(p_unit, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), ''); v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_part is null or p_part not in ('unit', 'client', 'show', 'close', 'ads', 'papers') then return jsonb_build_object('ok', false, 'why', 'nopart'); end if;
  if v_note is null then return jsonb_build_object('ok', false, 'why', 'noreason'); end if;
  select * into d from public.desk_deals where unit = v_unit and state <> 'no' order by (state = 'open') desc, id desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nodeal'); end if;
  if d.state <> 'open' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  insert into public.desk_deal_parts (deal, person, part, said, said_note, said_at, self) values (d.id, me.id, p_part, 'yes', v_note, now(), true)
  on conflict (deal, person, part) do update set said = 'yes', said_note = excluded.said_note, said_at = now();
  perform public.desk_note(p_token, 'deal-claim', 'deal', d.id::text, jsonb_build_object('title', d.title, 'note', v_note));
  return jsonb_build_object('ok', true, 'id', d.id);
end;
$$;

--   ok      the owner approves: p.pool (%), p.shares [{id, share}] that add up to 100
--   no      it did not happen: with why
--   again   open it again, to correct it
-- The person who wrote it may also take it back while it is still open.
create or replace function public.desk_deal_decide(p_token uuid, p_id bigint, p_what text, p jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; d public.desk_deals; v_pool numeric; v_net numeric; v_sum numeric; v_why text := nullif(left(btrim(coalesce(p->>'why', '')), 500), '');
  u public.units; r jsonb;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into d from public.desk_deals where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if me.role <> 'owner' and not (p_what = 'no' and d.state = 'open' and d.created_by = me.id) then return jsonb_build_object('ok', false, 'why', 'norules'); end if;

  if p_what = 'ok' then
    if d.state <> 'open' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
    v_pool := coalesce(public.unit_num(p->>'pool'), (select deal_pool from public.desk_rules limit 1));
    if v_pool is null then return jsonb_build_object('ok', false, 'why', 'nopool'); end if;
    if v_pool < 0 or v_pool > 100 then return jsonb_build_object('ok', false, 'why', 'badpool'); end if;
    update public.desk_deal_parts y set share = coalesce((select public.unit_num(z->>'share') from jsonb_array_elements(case when jsonb_typeof(p->'shares') = 'array' then p->'shares' else '[]'::jsonb end) z
                                                            where (z->>'id')::bigint = y.id limit 1), s.share)
      from public.desk_deal_shares(d.id) s where s.id = y.id and y.deal = d.id;
    select sum(share) into v_sum from public.desk_deal_parts where deal = d.id;
    if exists (select 1 from public.desk_deal_parts where deal = d.id and share < 0) or v_sum not between 99.5 and 100.5 then
      update public.desk_deal_parts set share = null where deal = d.id;
      return jsonb_build_object('ok', false, 'why', 'not100', 'sum', v_sum);
    end if;
    v_net := d.com_buyer + d.com_seller - d.com_out;
    update public.desk_deal_parts set amount = floor(v_net * v_pool / 100 * share / 100) where deal = d.id;
    update public.desk_deals set state = 'ok', pool = v_pool, why = null, decided_by = me.id, decided_at = now(), updated_at = now() where id = d.id;
    -- a unit that is sold should stop being advertised
    if coalesce((p->>'close_unit')::boolean, true) and d.unit is not null then
      select * into u from public.units where code::text = d.unit;
      if found and u.status in ('draft', 'review', 'live', 'reserved') then
        r := public.desk_unit_status(p_token, u.code, case d.kind when 'rent' then 'rented' else 'sold' end);
      end if;
    end if;
  elsif p_what = 'no' then
    if v_why is null then return jsonb_build_object('ok', false, 'why', 'noreason'); end if;
    if exists (select 1 from public.desk_deal_cash where deal = d.id and not gone) then return jsonb_build_object('ok', false, 'why', 'hascash'); end if;
    update public.desk_deals set state = 'no', why = v_why, decided_by = me.id, decided_at = now(), updated_at = now() where id = d.id;
    update public.desk_deal_parts set share = null, amount = null where deal = d.id;
    update public.enquiries set status = 'offer', next_at = now() + interval '1 hour', next_step = 'الصفقة اتلغت. كلّم العميل' where id = d.client and status = 'won';
  elsif p_what = 'again' then
    if d.state = 'open' then return jsonb_build_object('ok', true); end if;
    if exists (select 1 from public.desk_deal_cash where deal = d.id and way = 'out' and not gone) then return jsonb_build_object('ok', false, 'why', 'hasout'); end if;
    update public.desk_deals set state = 'open', why = v_why, decided_by = null, decided_at = null, pool = null, updated_at = now() where id = d.id;
    update public.desk_deal_parts set share = null, amount = null where deal = d.id;
    update public.enquiries set status = 'won', next_at = null, next_step = null where id = d.client;
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  perform public.desk_note(p_token, 'deal-' || p_what, 'deal', d.id::text, jsonb_strip_nulls(jsonb_build_object('title', d.title, 'why', v_why)));
  return jsonb_build_object('ok', true, 'unit', r);
end;
$$;

-- Money: the commission that came in, and a share handed to its owner. A
-- mistake is taken back, not rubbed out: the line stays, marked gone.
create or replace function public.desk_deal_cash(p_token uuid, p_id bigint, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_deals; v_amt numeric := public.unit_num(p->>'amount'); v_day date; v_way text := p->>'way'; v_left numeric; c public.desk_deal_cash;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  select * into d from public.desk_deals where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if v_way = 'undo' then
    select * into c from public.desk_deal_cash where id = (p->>'line')::bigint and deal = d.id and not gone;
    if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
    update public.desk_deal_cash set gone = true where id = c.id;
    perform public.desk_note(p_token, 'deal-undo', 'deal', d.id::text, jsonb_build_object('title', d.title));
    return jsonb_build_object('ok', true);
  end if;
  if d.state <> 'ok' then return jsonb_build_object('ok', false, 'why', 'notok'); end if;
  if coalesce(v_amt, 0) <= 0 then return jsonb_build_object('ok', false, 'why', 'noamount'); end if;
  begin v_day := coalesce(nullif(p->>'day', '')::date, public.cairo_day()); exception when others then return jsonb_build_object('ok', false, 'why', 'noday'); end;
  if v_day > public.cairo_day() + 1 then return jsonb_build_object('ok', false, 'why', 'noday'); end if;
  if v_way = 'in' then
    v_left := d.com_buyer + d.com_seller - coalesce((select sum(amount) from public.desk_deal_cash where deal = d.id and way = 'in' and not gone), 0);
    if v_amt > v_left + 1 then return jsonb_build_object('ok', false, 'why', 'toomuch', 'left', v_left); end if;
  elsif v_way = 'out' then
    v_left := (public.desk_deal_of(d, p->>'person')->>'ready')::numeric;
    if v_left is null or not exists (select 1 from public.desk_deal_parts where deal = d.id and person = p->>'person') then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
    if v_amt > v_left then return jsonb_build_object('ok', false, 'why', 'toomuch', 'left', v_left); end if;
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  insert into public.desk_deal_cash (deal, way, person, amount, day, how, note, by_id)
  values (d.id, v_way, case when v_way = 'out' then p->>'person' end, v_amt, v_day, nullif(left(btrim(coalesce(p->>'how', '')), 40), ''), nullif(left(btrim(coalesce(p->>'note', '')), 300), ''), me.id);
  perform public.desk_note(p_token, 'deal-' || v_way, 'deal', d.id::text, jsonb_strip_nulls(jsonb_build_object('title', d.title, 'to', case when v_way = 'out' then p->>'person' end)));
  return jsonb_build_object('ok', true);
end;
$$;

-- The papers of a deal, ticked by whoever saw them.
create or replace function public.desk_deal_paper(p_token uuid, p_id bigint, p_key text, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_deals;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into d from public.desk_deals where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not (me.role = 'owner' or d.created_by = me.id or me.main_job = 'contracts' or exists (select 1 from public.desk_deal_parts where deal = d.id and person = me.id)) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  if p_key not in ('contract', 'seller_id', 'buyer_id', 'receipts', 'transfer', 'agreement', 'handover') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  update public.desk_deals set papers = case when p_on then papers || jsonb_build_object(p_key, public.desk_name(me.id) || jsonb_build_object('at', now())) else papers - p_key end, updated_at = now() where id = d.id;
  perform public.desk_note(p_token, 'deal-paper', 'deal', d.id::text, jsonb_build_object('title', d.title, 'paper', p_key, 'on', p_on));
  return jsonb_build_object('ok', true);
end;
$$;

-- The owner's settings, a person's goal for the month, and the office's costs.
create or replace function public.desk_money_set(p_token uuid, p_what text, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; w jsonb; g jsonb := '{}'::jsonb; z record; v_b numeric; v_s numeric; v_sum numeric; v numeric; v_day date;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if p_what = 'rules' then
    v := public.unit_num(p->>'pool');
    -- may be left for later: a deal is still not approved without it
    if v < 0 or v > 100 or (v is null and coalesce(btrim(p->>'pool'), '') <> '') then return jsonb_build_object('ok', false, 'why', 'badpool'); end if;
    if jsonb_typeof(p->'rates') = 'object' then
      for z in select key, value from jsonb_each(p->'rates') limit 30 loop
        v_b := public.unit_num(z.value->>'buyer'); v_s := public.unit_num(z.value->>'seller');
        if z.key !~ '^[a-z_]{2,20}$' or coalesce(v_b, 0) not between 0 and 10 or coalesce(v_s, 0) not between 0 and 10 then return jsonb_build_object('ok', false, 'why', 'badpct'); end if;
        if v_b is not null or v_s is not null then g := g || jsonb_build_object(z.key, jsonb_build_object('buyer', v_b, 'seller', v_s)); end if;
      end loop;
    end if;
    select jsonb_object_agg(k, greatest(0, coalesce(public.unit_num(p->'weights'->>k), 0))) into w from unnest(array['unit', 'client', 'show', 'close', 'ads', 'papers']) k;
    select sum(value::numeric) into v_sum from jsonb_each_text(w);
    if v_sum <> 100 then return jsonb_build_object('ok', false, 'why', 'not100', 'sum', v_sum); end if;
    update public.desk_rules set deal_pool = v, deal_rates = g, deal_weights = w, updated_by = me.id, updated_at = now();
    perform public.desk_note(p_token, 'money-rules', 'office', null, null);
  elsif p_what = 'goal' then
    update public.desk_people set goal = nullif(public.unit_num(p->>'goal'), 0) where id = p->>'person' and active;
    if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
    perform public.desk_note(p_token, 'goal-set', 'person', p->>'person', null);
  elsif p_what = 'cost' then
    v := public.unit_num(p->>'amount');
    if length(btrim(coalesce(p->>'what', ''))) < 2 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
    if coalesce(v, 0) <= 0 then return jsonb_build_object('ok', false, 'why', 'noamount'); end if;
    begin v_day := coalesce(nullif(p->>'day', '')::date, public.cairo_day()); exception when others then return jsonb_build_object('ok', false, 'why', 'noday'); end;
    insert into public.desk_costs (day, what, amount, by_id) values (v_day, left(btrim(p->>'what'), 160), v, me.id);
    perform public.desk_note(p_token, 'cost-add', 'office', null, jsonb_build_object('title', left(btrim(p->>'what'), 160)));
  elsif p_what = 'cost-drop' then
    update public.desk_costs set gone = true where id = (p->>'id')::bigint;
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. A CLIENT'S DETAILS CAN BE CORRECTED, AND WE KNOW WHERE THEY CAME FROM
-- -----------------------------------------------------------------------------
create or replace function public.desk_lead_edit(p_token uuid, p_id bigint, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; q public.enquiries; v_phone text;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into q from public.enquiries where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, q.assigned_to) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  v_phone := case when p ? 'phone' then nullif(left(btrim(translate(coalesce(p->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')), 30), '') else q.phone end;
  if coalesce(nullif(btrim(case when p ? 'name' then p->>'name' else q.name end), ''), v_phone) is null then return jsonb_build_object('ok', false, 'why', 'empty'); end if;
  update public.enquiries set
    name    = case when p ? 'name'    then nullif(left(btrim(p->>'name'), 120), '') else name end,
    phone   = v_phone,
    message = case when p ? 'message' then nullif(left(btrim(p->>'message'), 4000), '') else message end,
    purpose = case when p ? 'purpose' then case when p->>'purpose' in ('sale', 'rent') then p->>'purpose' end else purpose end,
    budget  = case when p ? 'budget'  then public.unit_num(p->>'budget') else budget end,
    beds    = case when p ? 'beds'    then public.unit_num(p->>'beds')::int else beds end,
    property_code = case when p ? 'code' then nullif(left(btrim(p->>'code'), 40), '') else property_code end,
    source  = case when p ? 'source'  then nullif(left(btrim(p->>'source'), 40), '') else source end
  where id = p_id;
  if not coalesce((p->>'quiet')::boolean, false) then perform public.desk_note(p_token, 'lead-edit', 'enquiry', p_id::text, null); end if;
  return jsonb_build_object('ok', true);
end;
$$;
-- the list carries it too
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_leads(uuid,text,int)'::regprocedure);
  if position('e.source' in v) = 0 then
    n := replace(v, 'e.lost_reason,', 'e.lost_reason, e.source,');
    if n = v then raise exception 'desk_leads was not changed'; end if;
    execute n;
  end if;
end $$;


-- -----------------------------------------------------------------------------
-- 5. A UNIT: ITS KEY, THE AGREEMENT WITH ITS OWNER, AND WHAT TO TELL HIM
-- -----------------------------------------------------------------------------
create or replace function public.desk_unit_more(p_token uuid, p_code bigint, p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; u public.units; v public.unit_private; k public.unit_keys; pr boolean; a timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into u from public.units where code = p_code;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  select * into v from public.unit_private where code = p_code;
  select * into k from public.unit_keys where code = p_code order by id desc limit 1;
  pr := public.unit_may_see_private(me, u.agent);
  return jsonb_build_object('ok', true, 'me', me.id,
    'key', case when k.what = 'take' then public.desk_name(k.person) || jsonb_build_object('at', k.at, 'note', k.note) end)
  || case when not pr then '{}'::jsonb else jsonb_build_object(
    'agreed_until', v.agreed_until, 'agreed_only', coalesce(v.agreed_only, false),
    'report', jsonb_build_object(
      'views',  (select coalesce(sum(l.n), 0) from public.listing_views l where l.code = p_code::text and l.seen_on >= a::date),
      'asks',   (select count(*) from public.enquiries e where e.property_code = p_code::text and e.created_at >= a),
      'visits', (select count(*) from public.desk_events e where e.unit = p_code::text and e.kind = 'visit' and e.state = 'done' and e.at >= a),
      'soon',   (select count(*) from public.desk_events e where e.unit = p_code::text and e.kind = 'visit' and e.state = 'planned' and e.at >= now()),
      'since',  coalesce(u.published_at, u.created_at))) end;
end;
$$;

create or replace function public.desk_unit_key(p_token uuid, p_code bigint, p_what text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; k public.unit_keys;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_what not in ('take', 'back') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if not exists (select 1 from public.units where code = p_code) then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  perform pg_advisory_xact_lock(hashtext('key-' || p_code));
  select * into k from public.unit_keys where code = p_code order by id desc limit 1;
  if p_what = 'back' and k.what is distinct from 'take' then return jsonb_build_object('ok', true, 'same', true); end if;
  if p_what = 'take' and k.what = 'take' and k.person = me.id then return jsonb_build_object('ok', true, 'same', true); end if;
  insert into public.unit_keys (code, what, person, note) values (p_code, p_what, me.id, nullif(left(btrim(coalesce(p_note, '')), 200), ''));
  perform public.desk_note(p_token, 'key-' || p_what, 'unit', p_code::text, null);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_unit_agree(p_token uuid, p_code bigint, p_until date, p_only boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; u public.units;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into u from public.units where code = p_code;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, u.agent) then return jsonb_build_object('ok', false, 'why', 'no'); end if;
  insert into public.unit_private (code, agreed_until, agreed_only, updated_by) values (p_code, p_until, coalesce(p_only, false), me.id)
  on conflict (code) do update set agreed_until = excluded.agreed_until, agreed_only = excluded.agreed_only, updated_at = now(), updated_by = me.id;
  perform public.desk_note(p_token, 'unit-agree', 'unit', p_code::text, jsonb_build_object('until', p_until));
  return jsonb_build_object('ok', true);
end;
$$;

-- What must not be forgotten in the inventory: keys that are out, and
-- agreements that end soon or ended.
create or replace function public.desk_unit_watch(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  return jsonb_build_object('ok', true,
    'keys', coalesce((select jsonb_agg(jsonb_build_object('code', k.code, 'who', public.desk_name(k.person), 'at', k.at) order by k.at)
       from (select distinct on (code) * from public.unit_keys order by code, id desc) k where k.what = 'take'), '[]'::jsonb),
    'agreed', coalesce((select jsonb_agg(jsonb_build_object('code', v.code, 'until', v.agreed_until) order by v.agreed_until)
       from public.unit_private v join public.units u on u.code = v.code
      where v.agreed_until <= public.cairo_day() + 21 and u.status in ('draft', 'review', 'live', 'reserved') and public.unit_may_see_private(me, u.agent)), '[]'::jsonb));
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. THE REST OF THE OFFICE HEARS ABOUT IT
-- -----------------------------------------------------------------------------
-- The once-a-minute question also brings back a deal that waits for me.
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_pulse(uuid)'::regprocedure);
  if position('desk_deals' in v) = 0 then
    n := replace(v, '''calls'', public.desk_calls_now(me),', '''calls'', public.desk_calls_now(me),
    ''deals'', case when me.role = ''owner'' then (select count(*) from public.desk_deals d where d.state = ''open'')
                  else (select count(distinct p.deal) from public.desk_deal_parts p join public.desk_deals d on d.id = p.deal where d.state = ''open'' and p.person = me.id and p.said is null) end,');
    if n = v then raise exception 'desk_pulse was not changed'; end if;
    execute n;
  end if;
  -- a recording was made in a call: the page may say so
  v := pg_get_functiondef('public.desk_told(uuid,text,text,jsonb)'::regprocedure);
  if position('call-rec' in v) = 0 then
    n := replace(v, '''numbers-export''', '''numbers-export'', ''call-rec'', ''deals-export''');
    if n = v then raise exception 'desk_told was not changed'; end if;
    execute n;
  end if;
end $$;

create or replace function public.desk_counts(p_what text)
returns boolean language sql immutable as $$
  select p_what in ('lead-log', 'lead-new', 'lead-add', 'lead-visit', 'job-done', 'job-ok', 'event-done', 'deal-new',
                    'unit-new', 'unit-edit', 'unit-status', 'unit-channels', 'request-decide', 'request-reply');
$$;


-- -----------------------------------------------------------------------------
-- 7. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_deal_shares', 'desk_deal_ratio', 'desk_deal_of', 'desk_deal_json', 'desk_deals', 'desk_deal_hint', 'desk_deal_save',
              'desk_deal_say', 'desk_deal_claim', 'desk_deal_decide', 'desk_deal_cash', 'desk_deal_paper', 'desk_money_set', 'desk_lead_edit', 'desk_leads', 'desk_unit_more',
              'desk_unit_key', 'desk_unit_agree', 'desk_unit_watch', 'desk_pulse', 'desk_told', 'desk_counts') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_deals', 'desk_deal_hint', 'desk_deal_save', 'desk_deal_say', 'desk_deal_claim', 'desk_deal_decide', 'desk_deal_cash', 'desk_deal_paper',
              'desk_money_set', 'desk_lead_edit', 'desk_leads', 'desk_unit_more', 'desk_unit_key', 'desk_unit_agree', 'desk_unit_watch', 'desk_pulse', 'desk_told') loop
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

commit;
select 'ok: 0018 deals and commission' as done;
