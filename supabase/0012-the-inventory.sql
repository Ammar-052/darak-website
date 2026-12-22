-- =============================================================================
-- 0012 · THE INVENTORY
-- =============================================================================
-- Ammar and his father, 20 December 2026: the site was meant to be TWO
-- things -- the company's inventory, where the team searches, filters and
-- edits the units, and the public site that shows the verified ones. Until
-- now the units lived in a generated file (assets/js/data.js) that nobody
-- in the office could change. This file moves them into the database.
--
--   units          one row per unit. `data` is exactly the object the public
--                  site already reads, so nothing on the public side has to
--                  learn a new shape.
--   unit_private   what the public must never see: the owner, the owner's
--                  phone and price, the commission, the keys, the notes.
--   unit_history   who changed what, when, from what to what.
--   unit_channels  where else each unit should go: Facebook, Instagram,
--                  Property Finder, Bayut -- and whether it went.
--   channel_links  which of those is actually connected yet.
--   units_gone     codes deleted outright, so the public site drops them.
--
-- Run once in the Supabase SQL editor. Safe to run again.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. THE SIXTH SWITCH: who may put a unit in front of the public
-- -----------------------------------------------------------------------------
-- "Verified" is a decision somebody signs. The five switches in 0007 do not
-- cover it, so it gets its own, on the same permissions screen. The first
-- time this runs, owners, managers and team leaders get it; after that only
-- the permissions screen changes it.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'desk_people'
                    and column_name = 'may_publish') then
    alter table public.desk_people add column may_publish boolean not null default false;
    update public.desk_people set may_publish = role in ('owner', 'manager', 'lead');
  end if;
end $$;

-- A person added later gets the default their level implies, same as the
-- other five do through rights_for().
create or replace function public.desk_people_publish_default()
returns trigger language plpgsql as $$
begin
  new.may_publish := coalesce(new.may_publish, false) or new.role in ('owner', 'manager', 'lead');
  return new;
end;
$$;
drop trigger if exists desk_people_publish_default on public.desk_people;
create trigger desk_people_publish_default before insert on public.desk_people
  for each row execute function public.desk_people_publish_default();

create or replace function public.desk_may(p_token uuid, p_right text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p_right
             when 'see_all'       then p.may_see_all
             when 'edit_others'   then p.may_edit_others
             when 'delete'        then p.may_delete
             when 'export'        then p.may_export
             when 'manage_people' then p.may_manage_people
             when 'publish'       then p.may_publish
             else false
           end
      from public.desk_sessions s
      join public.desk_people   p on p.id = s.person and p.active
     where s.token = p_token and s.signed_out_at is null
  ), false);
$$;
revoke all on function public.desk_may(uuid, text) from public, anon, authenticated;

create or replace function public.desk_set_right(p_token uuid, p_person text,
                                                 p_right text, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.desk_may(p_token, 'manage_people') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  if p_right = 'manage_people' and p_person = public.desk_whose(p_token)
     and p_on is not true then
    return jsonb_build_object('ok', false, 'why', 'notyourself');
  end if;

  update public.desk_people
     set may_see_all       = case when p_right = 'see_all'       then p_on else may_see_all end,
         may_edit_others   = case when p_right = 'edit_others'   then p_on else may_edit_others end,
         may_delete        = case when p_right = 'delete'        then p_on else may_delete end,
         may_export        = case when p_right = 'export'        then p_on else may_export end,
         may_manage_people = case when p_right = 'manage_people' then p_on else may_manage_people end,
         may_publish       = case when p_right = 'publish'       then p_on else may_publish end
   where id = p_person;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  insert into public.desk_actions (person, what, subject, ref, meta)
  values (public.desk_whose(p_token), 'right-change', 'person', p_person,
          jsonb_build_object('right', p_right, 'on', p_on));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_set_role(p_token uuid, p_person text, p_role text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.desk_may(p_token, 'manage_people') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  if p_role not in ('owner', 'manager', 'lead', 'agent') then
    return jsonb_build_object('ok', false, 'why', 'badrole');
  end if;
  if p_person = public.desk_whose(p_token) and p_role <> 'owner' then
    return jsonb_build_object('ok', false, 'why', 'notyourself');
  end if;

  select * into r from public.rights_for(p_role);
  update public.desk_people
     set role = p_role,
         may_see_all = r.see_all, may_edit_others = r.edit_others,
         may_delete = r.del, may_export = r.exp, may_manage_people = r.people,
         may_publish = p_role in ('owner', 'manager', 'lead')
   where id = p_person;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  insert into public.desk_actions (person, what, subject, ref, meta)
  values (public.desk_whose(p_token), 'role-change', 'person', p_person,
          jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_roster(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  return jsonb_build_object(
    'ok', true,
    'may_manage', public.desk_may(p_token, 'manage_people'),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'person', id, 'name_ar', name_ar, 'name_en', name_en,
               'role', role, 'agent', agent_name, 'active', active,
               'may', jsonb_build_object(
                 'see_all', may_see_all, 'edit_others', may_edit_others,
                 'delete', may_delete, 'export', may_export,
                 'manage_people', may_manage_people, 'publish', may_publish))
               order by name_en)
        from public.desk_people
    ), '[]'::jsonb));
end;
$$;


-- -----------------------------------------------------------------------------
-- 2. THE TABLES
-- -----------------------------------------------------------------------------
-- Units the office adds itself get short codes, 200001 upwards: six digits
-- somebody can read down a phone. The imported ones keep Property Finder's
-- eight and nine digit codes, so the two can never meet.
create sequence if not exists public.unit_code_seq start 200001;

create table if not exists public.units (
  code         bigint      primary key default nextval('public.unit_code_seq'),
  status       text        not null default 'draft'
                           check (status in ('draft', 'review', 'live', 'reserved',
                                             'sold', 'rented', 'withdrawn')),
  data         jsonb       not null default '{}'::jsonb,
  desc_ar      text,
  desc_en      text,
  agent        text,
  source       text        not null default 'darak' check (source in ('pf-import', 'darak')),
  created_at   timestamptz not null default now(),
  created_by   text        references public.desk_people(id) on delete set null,
  updated_at   timestamptz not null default now(),
  updated_by   text        references public.desk_people(id) on delete set null,
  published_at timestamptz,
  published_by text        references public.desk_people(id) on delete set null
);
create index if not exists units_status_idx  on public.units (status);
create index if not exists units_updated_idx on public.units (updated_at desc);
create index if not exists units_agent_idx   on public.units (lower(agent));

create table if not exists public.unit_private (
  code         bigint      primary key references public.units(code) on delete cascade,
  owner_name   text,
  owner_phone  text,
  owner_phone2 text,
  owner_price  numeric,
  commission   text,
  keys_with    text,
  notes        text,
  updated_at   timestamptz not null default now(),
  updated_by   text        references public.desk_people(id) on delete set null
);

-- No foreign key on purpose: when a unit is deleted its history stays, so
-- "who deleted 200014" still has an answer.
create table if not exists public.unit_history (
  id       bigserial   primary key,
  code     bigint      not null,
  at       timestamptz not null default now(),
  person   text        references public.desk_people(id) on delete set null,
  what     text        not null,       -- new, edit, status, channels, delete
  changes  jsonb
);
create index if not exists unit_history_code_idx on public.unit_history (code, at desc);

create table if not exists public.units_gone (
  code bigint      primary key,
  at   timestamptz not null default now()
);

create table if not exists public.channel_links (
  channel      text        primary key
                           check (channel in ('facebook', 'instagram', 'propertyfinder', 'bayut')),
  connected    boolean     not null default false,
  connected_at timestamptz,
  note         text
);
insert into public.channel_links (channel) values
  ('facebook'), ('instagram'), ('propertyfinder'), ('bayut')
on conflict (channel) do nothing;

create table if not exists public.unit_channels (
  code       bigint      not null references public.units(code) on delete cascade,
  channel    text        not null references public.channel_links(channel),
  wanted     boolean     not null default true,
  featured   boolean     not null default false,
  -- waiting: wanted, but that channel is not connected yet
  -- queued:  connected, will go on the next run
  -- sent / failed: what happened;  removed: no longer wanted
  state      text        not null default 'waiting'
                         check (state in ('waiting', 'queued', 'sent', 'failed', 'removed')),
  note       text,
  remote_id  text,
  updated_at timestamptz not null default now(),
  updated_by text        references public.desk_people(id) on delete set null,
  primary key (code, channel)
);

alter table public.units         enable row level security;
alter table public.unit_private  enable row level security;
alter table public.unit_history  enable row level security;
alter table public.units_gone    enable row level security;
alter table public.channel_links enable row level security;
alter table public.unit_channels enable row level security;
-- No policies. Every read and write goes through a function below.
revoke all on public.units, public.unit_private, public.unit_history,
              public.units_gone, public.channel_links, public.unit_channels
  from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 3. HELPERS
-- -----------------------------------------------------------------------------
-- What may go into `data`. Anything private, anything starting with an
-- underscore, and the three fields the columns own are taken out, so a
-- careless client cannot publish an owner's phone by putting it in the
-- wrong object.
create or replace function public.unit_clean(p jsonb)
returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
    from jsonb_each(coalesce(p, '{}'::jsonb)) as e(k, v)
   where k !~ '^_'
     and k not in ('code', 'status', 'agent', 'desc_ar', 'desc_en',
                   'owner_name', 'owner_phone', 'owner_phone2', 'owner_price',
                   'commission', 'keys_with', 'notes')
     and v <> 'null'::jsonb;
$$;

-- Field by field, old against new: {"price": [9000000, 8500000]}. Photos are
-- recorded as a count, not as two lists of ids nobody can read.
create or replace function public.unit_diff(a jsonb, b jsonb)
returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k,
           case when k = 'imgs'
                then jsonb_build_array(jsonb_array_length(coalesce(a->'imgs', '[]')),
                                       jsonb_array_length(coalesce(b->'imgs', '[]')))
                else jsonb_build_array(a->k, b->k) end), '{}'::jsonb)
    from (select jsonb_object_keys(coalesce(a, '{}'::jsonb) || coalesce(b, '{}'::jsonb)) as k) x
   where (a->k) is distinct from (b->k);
$$;

-- May this person see the owner's details of a unit? Their own units and
-- the unassigned ones, or everything with "see everybody's work".
create or replace function public.unit_may_see_private(p_me public.desk_people, p_agent text)
returns boolean
language sql immutable as $$
  -- p_me.id, not p_me: a row with any null field is not "not null" in SQL.
  select p_me.id is not null and (p_me.may_see_all or public.desk_touch(p_me, p_agent));
$$;

-- Statuses the public may see. Draft and review are the office's own.
create or replace function public.unit_is_public(p_status text)
returns boolean
language sql immutable as $$
  select p_status in ('live', 'reserved', 'sold', 'rented', 'withdrawn');
$$;

-- A number out of text, or null. A cast that throws would take the whole
-- inventory page down over one odd value in one advert.
create or replace function public.unit_num(t text)
returns numeric
language sql immutable as $$
  select case when t ~ '^\s*[0-9]+(\.[0-9]+)?\s*$' then t::numeric end;
$$;

-- What a unit still lacks before it can go live. Empty means ready.
-- Rent is {"monthly": n} and an instalment unit is {"installment": {...}},
-- so each kind of price is looked for where it actually lives.
create or replace function public.unit_missing(d jsonb)
returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(m), '[]'::jsonb) from (
    select 'purpose' as m where coalesce(d->>'purpose', '') = ''
    union all select 'type'  where coalesce(d->>'type', '') = ''
    union all select 'city'  where coalesce(d->>'city', '') = ''
    union all select 'area'  where coalesce(public.unit_num(d->>'area'), 0) <= 0
    union all select 'price' where coalesce(public.unit_num(d->>'price'), 0) <= 0
                               and coalesce(public.unit_num(d->'installment'->>'total'), 0) <= 0
                               and coalesce(public.unit_num(d->'installment'->>'down'), 0) <= 0
                               and coalesce(public.unit_num(d->'rent'->>'monthly'), 0) <= 0
                               and coalesce(d->>'ask', '') <> 'true'
    union all select 'title' where coalesce(d->>'title_ar', '') = '' and coalesce(d->>'title_en', '') = ''
    union all select 'photos' where jsonb_array_length(coalesce(d->'imgs', '[]'::jsonb)) = 0
  ) x;
$$;

revoke all on function public.unit_clean(jsonb) from public, anon, authenticated;
revoke all on function public.unit_diff(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.unit_may_see_private(public.desk_people, text) from public, anon, authenticated;
revoke all on function public.unit_missing(jsonb) from public, anon, authenticated;
revoke all on function public.unit_num(text) from public, anon, authenticated;


-- -----------------------------------------------------------------------------
-- 4. THE INVENTORY, FOR THE TEAM
-- -----------------------------------------------------------------------------
-- Everybody at the desk sees every unit: matching a client to stock is the
-- whole job, and a consultant who can only search their own listings
-- cannot do it. What they cannot all see is the owner.
--
-- The list carries the first two photos only; the drawer asks for the rest.
create or replace function public.desk_units(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  return jsonb_build_object(
    'ok', true,
    'now', now(),
    'me', jsonb_build_object(
      'person', me.id, 'label', public.desk_label(me), 'role', me.role,
      'name_ar', me.name_ar, 'name_en', me.name_en,
      'may', jsonb_build_object(
        'see_all', me.may_see_all, 'edit_others', me.may_edit_others,
        'delete', me.may_delete, 'export', me.may_export,
        'publish', me.may_publish)),
    'mates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'person', p.id, 'name_ar', p.name_ar, 'name_en', p.name_en,
               'label', public.desk_label(p)) order by p.name_ar)
        from public.desk_people p where p.active), '[]'::jsonb),
    'links', coalesce((select jsonb_object_agg(channel, connected) from public.channel_links), '{}'::jsonb),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', u.code, 'status', u.status, 'agent', u.agent, 'source', u.source,
               'created_at', u.created_at, 'updated_at', u.updated_at,
               'updated_by', u.updated_by, 'published_at', u.published_at,
               'mine', public.desk_touch(me, u.agent),
               'd', jsonb_set(u.data, '{imgs}',
                      coalesce(jsonb_path_query_array(u.data->'imgs', '$[0 to 1]'), '[]'::jsonb)),
               'n', jsonb_array_length(coalesce(u.data->'imgs', '[]'::jsonb)),
               'priv', case when public.unit_may_see_private(me, u.agent) and v.code is not null
                            then jsonb_build_object('owner_name', v.owner_name,
                                   'owner_phone', v.owner_phone, 'owner_phone2', v.owner_phone2,
                                   'owner_price', v.owner_price)
                            else null end,
               'ch', (select jsonb_object_agg(c.channel, jsonb_build_object(
                               'wanted', c.wanted, 'featured', c.featured, 'state', c.state))
                        from public.unit_channels c where c.code = u.code))
             order by u.updated_at desc)
        from public.units u
        left join public.unit_private v on v.code = u.code
    ), '[]'::jsonb));
end;
$$;

-- One unit, everything: all photos, the long text, the owner (if allowed),
-- the channels, and the last fifty changes.
create or replace function public.desk_unit(p_token uuid, p_code bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me   public.desk_people;
  u    public.units;
  v    public.unit_private;
  priv boolean;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into u from public.units where code = p_code;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  select * into v from public.unit_private where code = p_code;
  priv := public.unit_may_see_private(me, u.agent);

  return jsonb_build_object(
    'ok', true,
    'code', u.code, 'status', u.status, 'agent', u.agent, 'source', u.source,
    'data', u.data, 'desc_ar', u.desc_ar, 'desc_en', u.desc_en,
    'created_at', u.created_at, 'created_by', u.created_by,
    'updated_at', u.updated_at, 'updated_by', u.updated_by,
    'published_at', u.published_at, 'published_by', u.published_by,
    'mine', public.desk_touch(me, u.agent),
    'may_private', priv,
    'missing', public.unit_missing(u.data),
    'priv', case when priv then jsonb_build_object(
              'owner_name', v.owner_name, 'owner_phone', v.owner_phone,
              'owner_phone2', v.owner_phone2, 'owner_price', v.owner_price,
              'commission', v.commission, 'keys_with', v.keys_with, 'notes', v.notes)
            else null end,
    'ch', coalesce((select jsonb_object_agg(c.channel, jsonb_build_object(
                     'wanted', c.wanted, 'featured', c.featured, 'state', c.state,
                     'note', c.note, 'updated_at', c.updated_at))
                      from public.unit_channels c where c.code = u.code), '{}'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', h.at, 'person', h.person,
               'name_ar', p.name_ar, 'name_en', p.name_en, 'what', h.what,
               -- the owner's details changed: say so, but only show the
               -- values to somebody allowed to see them
               'changes', case when priv then h.changes
                               else h.changes - 'priv' end)
             order by h.at desc)
        from (select * from public.unit_history where code = p_code
               order by at desc limit 50) h
        left join public.desk_people p on p.id = h.person
    ), '[]'::jsonb));
end;
$$;

-- Add a unit (p_code null) or change one. New units start as a draft under
-- whoever made them. The status is never changed here: that is its own
-- decision, in desk_unit_status, with its own rules.
create or replace function public.desk_unit_save(
  p_token   uuid,
  p_code    bigint,
  p_data    jsonb,
  p_desc_ar text,
  p_desc_en text,
  p_priv    jsonb,
  p_agent   text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me      public.desk_people;
  u       public.units;
  v       public.unit_private;
  d       jsonb;
  ag      text;
  ch      jsonb;
  pch     jsonb := '{}'::jsonb;
  newpriv jsonb;
  oldpriv jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  d := public.unit_clean(p_data);
  if length(d::text) > 200000 then
    return jsonb_build_object('ok', false, 'why', 'toobig');
  end if;
  d := jsonb_set(d, '{nimg}', to_jsonb(jsonb_array_length(coalesce(d->'imgs', '[]'::jsonb))));

  if p_code is null then
    ag := coalesce(nullif(btrim(p_agent), ''), public.desk_label(me));
    if lower(ag) <> lower(public.desk_label(me)) and not me.may_edit_others then
      ag := public.desk_label(me);
    end if;
    if coalesce(d->>'added', '') = '' then
      d := jsonb_set(d, '{added}', to_jsonb(to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD')));
    end if;
    d := jsonb_set(d, '{agent}', to_jsonb(ag));
    insert into public.units (status, data, desc_ar, desc_en, agent, source, created_by, updated_by)
    values ('draft', d, nullif(btrim(p_desc_ar), ''), nullif(btrim(p_desc_en), ''), ag, 'darak', me.id, me.id)
    returning * into u;

    if p_priv is not null then
      insert into public.unit_private (code, owner_name, owner_phone, owner_phone2, owner_price,
                                       commission, keys_with, notes, updated_by)
      values (u.code, nullif(btrim(p_priv->>'owner_name'), ''), nullif(btrim(p_priv->>'owner_phone'), ''),
              nullif(btrim(p_priv->>'owner_phone2'), ''), nullif(regexp_replace(coalesce(p_priv->>'owner_price', ''), '[^0-9.]', '', 'g'), '')::numeric,
              nullif(btrim(p_priv->>'commission'), ''), nullif(btrim(p_priv->>'keys_with'), ''),
              nullif(btrim(p_priv->>'notes'), ''), me.id);
    end if;

    insert into public.unit_history (code, person, what, changes)
    values (u.code, me.id, 'new', null);
    insert into public.desk_actions (person, what, subject, ref)
    values (me.id, 'unit-new', 'unit', u.code::text);
    return jsonb_build_object('ok', true, 'code', u.code);
  end if;

  select * into u from public.units where code = p_code for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, u.agent) then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;

  -- Handing a unit to somebody else is the same power as editing theirs.
  ag := u.agent;
  if p_agent is not null and btrim(p_agent) <> '' and lower(btrim(p_agent)) <> lower(coalesce(u.agent, '')) then
    if not me.may_edit_others then
      return jsonb_build_object('ok', false, 'why', 'noassign');
    end if;
    ag := btrim(p_agent);
  end if;
  d := jsonb_set(d, '{agent}', to_jsonb(coalesce(ag, '')));

  ch := public.unit_diff(u.data, d);
  if coalesce(u.desc_ar, '') <> coalesce(btrim(p_desc_ar), '') then
    ch := ch || jsonb_build_object('desc_ar', jsonb_build_array(length(coalesce(u.desc_ar, '')), length(coalesce(btrim(p_desc_ar), ''))));
  end if;
  if coalesce(u.desc_en, '') <> coalesce(btrim(p_desc_en), '') then
    ch := ch || jsonb_build_object('desc_en', jsonb_build_array(length(coalesce(u.desc_en, '')), length(coalesce(btrim(p_desc_en), ''))));
  end if;

  -- The owner's details: only somebody allowed to see them may change them.
  if p_priv is not null and public.unit_may_see_private(me, u.agent) then
    select * into v from public.unit_private where code = p_code;
    oldpriv := case when v.code is null then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
      'owner_name', v.owner_name, 'owner_phone', v.owner_phone, 'owner_phone2', v.owner_phone2,
      'owner_price', v.owner_price, 'commission', v.commission, 'keys_with', v.keys_with,
      'notes', v.notes)) end;
    newpriv := jsonb_strip_nulls(jsonb_build_object(
      'owner_name', nullif(btrim(p_priv->>'owner_name'), ''),
      'owner_phone', nullif(btrim(p_priv->>'owner_phone'), ''),
      'owner_phone2', nullif(btrim(p_priv->>'owner_phone2'), ''),
      'owner_price', nullif(regexp_replace(coalesce(p_priv->>'owner_price', ''), '[^0-9.]', '', 'g'), '')::numeric,
      'commission', nullif(btrim(p_priv->>'commission'), ''),
      'keys_with', nullif(btrim(p_priv->>'keys_with'), ''),
      'notes', nullif(btrim(p_priv->>'notes'), '')));
    pch := public.unit_diff(oldpriv, newpriv);
    if pch <> '{}'::jsonb then
      insert into public.unit_private (code, owner_name, owner_phone, owner_phone2, owner_price,
                                       commission, keys_with, notes, updated_at, updated_by)
      values (p_code, newpriv->>'owner_name', newpriv->>'owner_phone', newpriv->>'owner_phone2',
              (newpriv->>'owner_price')::numeric, newpriv->>'commission', newpriv->>'keys_with',
              newpriv->>'notes', now(), me.id)
      on conflict (code) do update set
        owner_name = excluded.owner_name, owner_phone = excluded.owner_phone,
        owner_phone2 = excluded.owner_phone2, owner_price = excluded.owner_price,
        commission = excluded.commission, keys_with = excluded.keys_with,
        notes = excluded.notes, updated_at = now(), updated_by = me.id;
      ch := ch || jsonb_build_object('priv', pch);
    end if;
  end if;

  if ch = '{}'::jsonb then
    return jsonb_build_object('ok', true, 'code', p_code, 'same', true);
  end if;

  update public.units
     set data = d, desc_ar = nullif(btrim(p_desc_ar), ''), desc_en = nullif(btrim(p_desc_en), ''),
         agent = ag, updated_at = now(), updated_by = me.id
   where code = p_code;

  insert into public.unit_history (code, person, what, changes)
  values (p_code, me.id, 'edit', ch);
  insert into public.desk_actions (person, what, subject, ref, meta)
  values (me.id, 'unit-edit', 'unit', p_code::text,
          jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(ch) k)));
  return jsonb_build_object('ok', true, 'code', p_code);
end;
$$;

-- Move a unit along: draft -> review -> live, and off the market again.
--   live          needs the publish switch, and a unit with nothing missing
--   everything else  the unit's own consultant, or somebody who may edit others'
create or replace function public.desk_unit_status(p_token uuid, p_code bigint, p_status text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me   public.desk_people;
  u    public.units;
  miss jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_status not in ('draft', 'review', 'live', 'reserved', 'sold', 'rented', 'withdrawn') then
    return jsonb_build_object('ok', false, 'why', 'badstatus');
  end if;
  select * into u from public.units where code = p_code for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if u.status = p_status then return jsonb_build_object('ok', true, 'same', true); end if;

  if p_status = 'live' then
    if not me.may_publish then return jsonb_build_object('ok', false, 'why', 'nopublish'); end if;
    miss := public.unit_missing(u.data);
    if jsonb_array_length(miss) > 0 then
      return jsonb_build_object('ok', false, 'why', 'missing', 'missing', miss);
    end if;
  elsif not public.desk_touch(me, u.agent) then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;

  update public.units
     set status = p_status, updated_at = now(), updated_by = me.id,
         published_at = case when p_status = 'live' and published_at is null then now() else published_at end,
         published_by = case when p_status = 'live' then me.id else published_by end
   where code = p_code;

  insert into public.unit_history (code, person, what, changes)
  values (p_code, me.id, 'status', jsonb_build_object('status', jsonb_build_array(u.status, p_status)));
  insert into public.desk_actions (person, what, subject, ref, meta)
  values (me.id, 'unit-status', 'unit', p_code::text,
          jsonb_build_object('from', u.status, 'to', p_status));
  return jsonb_build_object('ok', true);
end;
$$;

-- Where else this unit should go. p_channels looks like
--   {"facebook": {"wanted": true, "featured": false}, "bayut": {"wanted": false}}
-- Only somebody who may publish decides what leaves the building.
create or replace function public.desk_unit_channels(p_token uuid, p_code bigint, p_channels jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people;
  k  text;
  v  jsonb;
  on_ boolean;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_publish then return jsonb_build_object('ok', false, 'why', 'nopublish'); end if;
  if not exists (select 1 from public.units where code = p_code) then
    return jsonb_build_object('ok', false, 'why', 'nosuch');
  end if;

  for k, v in select * from jsonb_each(coalesce(p_channels, '{}'::jsonb)) loop
    if k not in ('facebook', 'instagram', 'propertyfinder', 'bayut') then continue; end if;
    on_ := coalesce((v->>'wanted')::boolean, false);
    insert into public.unit_channels (code, channel, wanted, featured, state, updated_at, updated_by)
    values (p_code, k, on_, coalesce((v->>'featured')::boolean, false),
            case when not on_ then 'removed'
                 when (select connected from public.channel_links where channel = k) then 'queued'
                 else 'waiting' end,
            now(), me.id)
    on conflict (code, channel) do update set
      wanted = excluded.wanted, featured = excluded.featured,
      state = case when excluded.wanted = public.unit_channels.wanted
                    and public.unit_channels.state in ('sent', 'failed') then public.unit_channels.state
                   else excluded.state end,
      updated_at = now(), updated_by = me.id;
  end loop;

  insert into public.unit_history (code, person, what, changes)
  values (p_code, me.id, 'channels', p_channels);
  insert into public.desk_actions (person, what, subject, ref, meta)
  values (me.id, 'unit-channels', 'unit', p_code::text, p_channels);
  return jsonb_build_object('ok', true);
end;
$$;

-- Gone for good. Only with the delete switch; the history stays, with a
-- copy of what was deleted in it, and the public site is told.
create or replace function public.desk_unit_delete(p_token uuid, p_code bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people;
  u  public.units;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_delete then return jsonb_build_object('ok', false, 'why', 'no'); end if;
  select * into u from public.units where code = p_code for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  insert into public.unit_history (code, person, what, changes)
  values (p_code, me.id, 'delete', jsonb_build_object('status', u.status, 'data', u.data));
  insert into public.units_gone (code) values (p_code)
  on conflict (code) do update set at = now();
  delete from public.units where code = p_code;
  insert into public.desk_actions (person, what, subject, ref)
  values (me.id, 'unit-delete', 'unit', p_code::text);
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 5. THE PUBLIC SIDE
-- -----------------------------------------------------------------------------
-- The public pages still load assets/js/data.js first: it is fast, cached,
-- and what search engines read. They then ask this for anything changed in
-- the database since that file was built, and lay it on top. A unit that is
-- no longer public comes back as {code, _gone} and drops off the site.
create or replace function public.public_units_changed(p_since timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'now', now(),
    'rows', coalesce((
      select jsonb_agg(case
               when public.unit_is_public(u.status)
                 then u.data || jsonb_build_object('code', u.code, 'status', u.status,
                                                   'agent', coalesce(u.agent, ''), '_db', true)
               else jsonb_build_object('code', u.code, '_gone', true) end)
        from public.units u
       where u.updated_at > p_since), '[]'::jsonb),
    'gone', coalesce((select jsonb_agg(g.code) from public.units_gone g where g.at > p_since), '[]'::jsonb));
$$;

-- The long text and every photo of one public unit, in the same shape as
-- assets/data/desc/<code>.json. Null text means "ask the file".
create or replace function public.public_unit(p_code bigint)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ar', u.desc_ar, 'en', u.desc_en,
                            'imgs', coalesce(u.data->'imgs', '[]'::jsonb), 'pref', u.data->>'pref')
    from public.units u
   where u.code = p_code and public.unit_is_public(u.status);
$$;


-- -----------------------------------------------------------------------------
-- 6. GRANTS
-- -----------------------------------------------------------------------------
revoke all on function public.desk_units(uuid) from public, anon, authenticated;
revoke all on function public.desk_unit(uuid, bigint) from public, anon, authenticated;
revoke all on function public.desk_unit_save(uuid, bigint, jsonb, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.desk_unit_status(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.desk_unit_channels(uuid, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.desk_unit_delete(uuid, bigint) from public, anon, authenticated;
revoke all on function public.public_units_changed(timestamptz) from public, anon, authenticated;
revoke all on function public.public_unit(bigint) from public, anon, authenticated;

grant execute on function public.desk_units(uuid) to anon;
grant execute on function public.desk_unit(uuid, bigint) to anon;
grant execute on function public.desk_unit_save(uuid, bigint, jsonb, text, text, jsonb, text) to anon;
grant execute on function public.desk_unit_status(uuid, bigint, text) to anon;
grant execute on function public.desk_unit_channels(uuid, bigint, jsonb) to anon;
grant execute on function public.desk_unit_delete(uuid, bigint) to anon;
grant execute on function public.public_units_changed(timestamptz) to anon;
grant execute on function public.public_unit(bigint) to anon;

commit;
