-- ===========================================================================
-- DARAK -- A NAME ON EVERY LINE
-- دارك -- اسم على كل سطر
-- ===========================================================================
-- Paste into Supabase -> SQL Editor -> New query -> Run. Safe to run twice.
--
-- ---------------------------------------------------------------------------
-- WHAT AMMAR ASKED FOR, IN HIS WORDS
-- ---------------------------------------------------------------------------
--
--   "فين بقى اليوزر؟"
--   "احنا محتاجين الميل والباسورد ... كل ميل بيخش هيبقى فيه اللوج بتاعه،
--    ودخل عمل ايه، دخل امتى وخرج امتى، ودخل على ايه في الموقع، وعدل في ايه"
--   "مش محتاجين رمز الفريق"
--   "لازم يكون الباسورد موحد ... ده مش باسورد الايميل، ده باسورد الموقع"
--   "ممكن نخلي ده السلطه الاعلى ... ان هو ده المشرف بس هو اللي يبقى معاه
--    الباسورد دي، علشان يكون مشرف يشرف حرفيا على انت عملت ايه"
--   "ممكن نخلي في الشركة ليفلز معينة للصلاحيات ... المالك ده اعلى حاجة،
--    وبعدين المدير، وبعدين قائد الفريق مثلا، وبعد كده الناس الطبيعيين"
--   "فكره الصلاحيات دي بتبقى في شاشه لوحدها، وانت بتكريت اليوزرات بيبقى
--    فيهم صلاحيات ... بيقدر يعدل او يقدر يمسح او يقدر يضيف او يقدر يعمل
--    اكسبورت للداتا"
--
-- Six things. This file is all six.
--
-- ---------------------------------------------------------------------------
-- THE PROBLEM IT SOLVES
-- ---------------------------------------------------------------------------
-- 0004 built the attendance sheet and the log against auth.uid(). That is
-- the right foundation and it still is -- but it means a person with no
-- Supabase account writes nothing at all, and today nobody has one. So the
-- log is empty, the attendance sheet is empty, and the owner's page shows
-- two honest blank panels.
--
-- Signups are disabled on this project and email confirmation is on, so the
-- site cannot create those accounts for itself (checked: /auth/v1/settings
-- returns disable_signup true, mailer_autoconfirm false). Waiting for
-- fourteen accounts to exist before anything gets recorded means nothing
-- gets recorded.
--
-- So: the roster lives here, as rows, not as accounts. A person signs in by
-- picking their name and typing the one site password. Postgres checks the
-- password -- not the browser -- and hands back a token. Everything that
-- happens afterwards is written against that person.
--
-- ---------------------------------------------------------------------------
-- WHAT THIS IS HONESTLY WORTH
-- ---------------------------------------------------------------------------
-- One password shared by fourteen people means the log can be wrong: anyone
-- who knows it can pick any name. That is a real weakness and it is not
-- hidden anywhere in this file.
--
-- It is still a large improvement on today, for two reasons. First, today
-- the log records NOTHING, and a log that can be wrong beats a log that is
-- empty. Second -- and this is the part that actually matters -- the
-- password now lives in Postgres as a bcrypt hash that no grant can read,
-- instead of as a PBKDF2 verifier sitting in assets/js/config.js where
-- every visitor downloads it. The check moved off the visitor's machine.
--
-- The day each person has their own account, desk_people.auth_id links them
-- and the name stops being a choice in a dropdown.
-- ===========================================================================

-- Supabase installs extensions into the `extensions` schema, not public.
-- A function declared `set search_path = public` therefore cannot see
-- crypt() or gen_salt(), and fails with "function crypt(text, text) does
-- not exist" -- which reads like a missing extension and is not one. The
-- two functions that hash a password list both schemas.
create extension if not exists pgcrypto;

-- ===========================================================================
-- 1. THE FOUR LEVELS
-- ===========================================================================
-- 0004 argued against a fourth level, in writing: "a fourth level (team
-- leader) earns its own row only when there is something a leader may do
-- that an agent may not and a manager may. Add it the day it has a job."
--
-- That reasoning was about code. Ammar's is about the company -- he named
-- the ladder he actually runs: owner, manager, team leader, everybody else.
-- A permission model that cannot express the company's own shape is wrong
-- however tidy it is, so the level goes in.
--
-- What stops it from being decoration is section 2: the level only sets the
-- DEFAULTS. What a person may actually do is five flags on their own row,
-- and the owner ticks them one at a time.
-- ---------------------------------------------------------------------------
do $$
begin
  alter table public.staff drop constraint if exists staff_role_check;
  alter table public.staff add constraint staff_role_check
    check (role in ('owner', 'manager', 'lead', 'agent'));
exception when undefined_table then null;
end $$;

do $$
begin
  alter table public.staff_invites drop constraint if exists staff_invites_role_check;
  alter table public.staff_invites add constraint staff_invites_role_check
    check (role in ('owner', 'manager', 'lead', 'agent'));
exception when undefined_table then null;
end $$;

-- ===========================================================================
-- 2. THE PEOPLE, AND WHAT EACH MAY DO
-- ===========================================================================
-- This is the permissions screen, as a table. Ammar: "وانت بتكريت اليوزر
-- نفسه تدي له البرميشن انه يقدر يعدل او يضيف او يمسح او يعمل اكسبورت".
--
-- Five flags, not one role, because he listed five separate powers and a
-- role is a shorthand for a set of them -- useful as a starting point,
-- useless the first time somebody needs exactly one exception.
-- ---------------------------------------------------------------------------
create table if not exists public.desk_people (
  id          text        primary key,          -- matches assets/js/people.js
  name_ar     text        not null,
  name_en     text        not null,
  -- The exact string the importer wrote into each listing's agent field.
  -- Spelled differently from data.js, the join finds nothing and this
  -- person's numbers read as zero -- which looks like someone who sold
  -- nothing rather than a typo.
  agent_name  text,
  role        text        not null default 'agent'
                          check (role in ('owner', 'manager', 'lead', 'agent')),

  may_see_all       boolean not null default false,  -- everybody's work, not only mine
  may_edit_others   boolean not null default false,  -- change work that is not mine
  may_delete        boolean not null default false,  -- remove, not just close
  may_export        boolean not null default false,  -- take the data out
  may_manage_people boolean not null default false,  -- add a person, change a role

  -- Filled in the day this person gets a real Supabase account. Until then
  -- null, and the site password is what gets them in.
  auth_id     uuid        references auth.users(id) on delete set null,
  active      boolean     not null default true,
  added_at    timestamptz not null default now()
);

create index if not exists desk_people_agent_idx on public.desk_people (agent_name);
create index if not exists desk_people_auth_idx  on public.desk_people (auth_id);

-- The defaults a level implies. Called when a person is created and when
-- their level is changed; never called behind the owner's back afterwards,
-- so a hand-ticked exception survives everything except another level change.
create or replace function public.rights_for(p_role text)
returns table (see_all boolean, edit_others boolean, del boolean, exp boolean, people boolean)
language sql immutable as $$
  select
    p_role in ('owner', 'manager', 'lead'),   -- see everybody's work
    p_role in ('owner', 'manager', 'lead'),   -- edit somebody else's
    p_role in ('owner'),                      -- delete
    p_role in ('owner', 'manager'),           -- export the data
    p_role in ('owner');                      -- add people, change roles
$$;

-- ===========================================================================
-- 3. THE SITE PASSWORD, AND THE SUPERVISOR'S SECOND SECRET
-- ===========================================================================
-- Ammar: "ممكن نخلي ده السلطه الاعلى ... المشرف بس هو اللي يبقى معاه
--         الباسورد دي ... هضيف له مثلا ممكن بوكس خاص في الصفحه بباسورد
--         سري تاني"
--
-- Two secrets, two jobs. 'site' opens the desk for anybody on the roster.
-- 'owner' is the second box on the owner's page and opens the hours and the
-- log -- the supervisor's key, which is what the old team code becomes.
--
-- No policy, and no grant to anon or authenticated. Nothing can select from
-- this table through PostgREST at all; only the security-definer functions
-- below ever see it, and all they ever return is true or false.
-- ---------------------------------------------------------------------------
create table if not exists public.site_secret (
  kind       text primary key check (kind in ('site', 'owner')),
  hash       text not null,
  changed_at timestamptz not null default now()
);
alter table public.site_secret enable row level security;
revoke all on public.site_secret from anon, authenticated;

-- Run by a person, in the SQL editor, with their own chosen password. It is
-- a function rather than an insert so the password is hashed on the way in
-- and the plain text never reaches a column.
create or replace function public.set_site_secret(p_kind text, p_password text)
returns text
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or length(btrim(p_password)) < 8 then
    return 'too short -- use at least 8 characters';
  end if;
  insert into public.site_secret (kind, hash, changed_at)
  values (p_kind, crypt(p_password, gen_salt('bf', 10)), now())
  on conflict (kind) do update
    set hash = excluded.hash, changed_at = now();
  return 'set';
end;
$$;
revoke all on function public.set_site_secret(text, text) from public, anon, authenticated;

create or replace function public.secret_ok(p_kind text, p_password text)
returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.site_secret
     where kind = p_kind and hash = crypt(coalesce(p_password, ''), hash)
  );
$$;
revoke all on function public.secret_ok(text, text) from public, anon, authenticated;

-- ===========================================================================
-- 4. THE ATTENDANCE SHEET AND THE LOG
-- ===========================================================================
-- One row per arrival, not one per day -- somebody who comes in at nine,
-- leaves for a viewing at eleven and signs back in at two has three facts
-- worth keeping, and "hours today" would lose two of them.
-- ---------------------------------------------------------------------------
create table if not exists public.desk_sessions (
  id            bigserial   primary key,
  person        text        not null references public.desk_people(id) on delete cascade,
  token         uuid        not null default gen_random_uuid(),
  signed_in_at  timestamptz not null default now(),
  signed_out_at timestamptz,
  -- 'out' = they pressed sign out. 'gone' = the browser closed or the token
  -- went stale and a later sign-in found this one still open. One is a
  -- person leaving; the other is a laptop lid, and they are not the same.
  ended_how     text        check (ended_how in ('out', 'gone'))
);
create unique index if not exists desk_sessions_token_idx on public.desk_sessions (token);
create index if not exists desk_sessions_open_idx on public.desk_sessions (person)
  where signed_out_at is null;
create index if not exists desk_sessions_when_idx on public.desk_sessions (signed_in_at desc);

create table if not exists public.desk_actions (
  id       bigserial   primary key,
  person   text        not null references public.desk_people(id) on delete cascade,
  at       timestamptz not null default now(),
  what     text        not null,     -- 'listing-add', 'request-decide', ...
  subject  text,                     -- 'listing', 'request', 'enquiry'
  ref      text,                     -- the code or id it happened to
  meta     jsonb
);
create index if not exists desk_actions_when_idx on public.desk_actions (at desc);
create index if not exists desk_actions_who_idx  on public.desk_actions (person, at desc);

alter table public.desk_people   enable row level security;
alter table public.desk_sessions enable row level security;
alter table public.desk_actions  enable row level security;

-- No policies on any of the three, deliberately. Every read and every write
-- goes through a function below that has already checked a token. A table
-- anon can query directly is a table whose contents are public, and "who
-- was in the office and when" is not public.
revoke all on public.desk_people, public.desk_sessions, public.desk_actions
  from anon, authenticated;

-- ===========================================================================
-- 5. THE DOOR
-- ===========================================================================
-- desk_in is the only function anon may call that proves anything. It
-- returns a token; everything else takes that token and does not re-check
-- the password, because asking for the password on every click is how a
-- password ends up in a variable that outlives the click.
-- ---------------------------------------------------------------------------
-- Two passwords, not one, and only for the people who need the second.
--
-- One shared site password plus a dropdown of names has a hole in it that
-- a child could walk through: pick "Ammar", type the password everybody
-- knows, and you are the owner. The site password says you work here. It
-- cannot say you are the boss, because everybody has it.
--
-- So anybody whose rights go beyond their own work -- may_see_all or
-- may_manage_people -- must also give the second secret. That is exactly
-- the job Ammar gave the old team code: "ممكن نخلي ده السلطه الاعلى ...
-- المشرف بس هو اللي يبقى معاه الباسورد دي".
--
-- A consultant never sees that second box. It is the supervisor's key and
-- nothing else opens with it.
drop function if exists public.desk_in(text, text);

create or replace function public.desk_in(p_person text, p_password text,
                                          p_owner text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v public.desk_people%rowtype;
  v_token uuid;
  v_boss boolean;
begin
  -- No secret set yet: say so plainly. The site falls back to its old
  -- client-side check and records nothing, which is exactly today, rather
  -- than locking everybody out of a working desk over an unrun migration.
  if not exists (select 1 from public.site_secret where kind = 'site') then
    return jsonb_build_object('ok', false, 'why', 'notset');
  end if;

  if not public.secret_ok('site', p_password) then
    -- The same answer for a wrong password and an unknown name. Telling an
    -- outsider which half they got right is telling them half the answer.
    perform pg_sleep(0.3);
    return jsonb_build_object('ok', false, 'why', 'wrong');
  end if;

  select * into v from public.desk_people
   where id = lower(btrim(coalesce(p_person, ''))) and active;
  if not found then
    perform pg_sleep(0.3);
    return jsonb_build_object('ok', false, 'why', 'wrong');
  end if;

  v_boss := v.may_see_all or v.may_manage_people;
  if v_boss then
    if not exists (select 1 from public.site_secret where kind = 'owner') then
      -- Named separately from 'notset'. "There is no supervisor password"
      -- and "you typed the wrong one" send a person to two different
      -- places, and only one of them has the answer.
      return jsonb_build_object('ok', false, 'why', 'ownernotset');
    end if;
    if not public.secret_ok('owner', p_owner) then
      perform pg_sleep(0.3);
      return jsonb_build_object('ok', false, 'why', 'needowner');
    end if;
  end if;

  -- An arrival with a session still open from last time is a laptop that
  -- was shut, not a double shift. Close the old one as 'gone' so the hours
  -- do not run to the small hours of the morning.
  update public.desk_sessions
     set signed_out_at = now(), ended_how = 'gone'
   where person = v.id and signed_out_at is null;

  insert into public.desk_sessions (person) values (v.id)
  returning token into v_token;

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'person', v.id,
    'name_ar', v.name_ar,
    'name_en', v.name_en,
    'agent', v.agent_name,
    'role', v.role,
    'may', jsonb_build_object(
      'see_all',       v.may_see_all,
      'edit_others',   v.may_edit_others,
      'delete',        v.may_delete,
      'export',        v.may_export,
      'manage_people', v.may_manage_people
    )
  );
end;
$$;

-- Who a token belongs to, or null. Every other function starts here.
create or replace function public.desk_whose(p_token uuid)
returns text
language sql stable security definer set search_path = public as $$
  select person from public.desk_sessions
   where token = p_token and signed_out_at is null;
$$;
revoke all on function public.desk_whose(uuid) from public, anon, authenticated;

create or replace function public.desk_out(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_person text;
begin
  v_person := public.desk_whose(p_token);
  if v_person is null then
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  update public.desk_sessions
     set signed_out_at = now(), ended_how = 'out'
   where token = p_token and signed_out_at is null;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_note(
  p_token uuid, p_what text, p_subject text default null,
  p_ref text default null, p_meta jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_person text;
begin
  v_person := public.desk_whose(p_token);
  if v_person is null then
    -- Not an error worth showing anybody. The work itself already
    -- succeeded; this is the note about it, and a note that cannot be
    -- written must never undo the thing it was describing.
    return jsonb_build_object('ok', false, 'why', 'gone');
  end if;
  insert into public.desk_actions (person, what, subject, ref, meta)
  values (v_person, p_what, p_subject, p_ref, p_meta);
  return jsonb_build_object('ok', true);
end;
$$;

-- ===========================================================================
-- 6. THE SUPERVISOR'S VIEW
-- ===========================================================================
-- Gated on may_see_all, not on the word 'owner'. That is what makes the
-- five flags real: an owner who unticks their manager's may_see_all gets a
-- manager who cannot see, immediately, with no code change.
-- ---------------------------------------------------------------------------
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
             else false
           end
      from public.desk_sessions s
      join public.desk_people   p on p.id = s.person and p.active
     where s.token = p_token and s.signed_out_at is null
  ), false);
$$;
revoke all on function public.desk_may(uuid, text) from public, anon, authenticated;

create or replace function public.desk_live(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
             'person', p.id, 'name_ar', p.name_ar, 'name_en', p.name_en,
             'role', p.role, 'since', s.signed_in_at)
             order by s.signed_in_at)
      from public.desk_sessions s
      join public.desk_people p on p.id = s.person
     where s.signed_out_at is null
  ), '[]'::jsonb));
end;
$$;

create or replace function public.desk_hours(p_token uuid, p_days int default 30)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_days int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(r order by r->>'name_en')
      from (
        select jsonb_build_object(
                 'person', p.id, 'name_ar', p.name_ar, 'name_en', p.name_en,
                 'role', p.role,
                 'times', count(s.id),
                 -- Minutes, not hours: the page decides how to say it, and
                 -- a number rounded here cannot be unrounded there.
                 'minutes', coalesce(sum(
                   extract(epoch from (coalesce(s.signed_out_at, now()) - s.signed_in_at)) / 60
                 )::int, 0),
                 'last_in', max(s.signed_in_at)
               ) as r
          from public.desk_people p
          left join public.desk_sessions s
            on s.person = p.id and s.signed_in_at > now() - (v_days || ' days')::interval
         where p.active
         group by p.id, p.name_ar, p.name_en, p.role
      ) q
  ), '[]'::jsonb));
end;
$$;

-- Per person per day, which is what the owner's page actually draws.
-- desk_hours above answers "how much, in total, over the last month";
-- this answers "what happened on Tuesday", and the page asks the second
-- question far more often than the first.
create or replace function public.desk_days(p_token uuid, p_days int default 30)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_days int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
             'person', q.person, 'name_ar', q.name_ar, 'name_en', q.name_en,
             'role', q.role, 'day', q.day, 'times', q.times,
             'minutes', q.minutes, 'first_in', q.first_in,
             'last_out', q.last_out, 'still_in', q.still_in)
             order by q.day desc, q.name_en)
      from (
        select p.id as person, p.name_ar, p.name_en, p.role,
               -- Cairo, not UTC. A shift that starts at 11pm belongs to
               -- the day it felt like, not the day the server was on.
               to_char(s.signed_in_at at time zone 'Africa/Cairo', 'YYYY-MM-DD') as day,
               count(*) as times,
               sum(extract(epoch from
                 (coalesce(s.signed_out_at, now()) - s.signed_in_at)) / 60)::int as minutes,
               min(s.signed_in_at)  as first_in,
               max(s.signed_out_at) as last_out,
               bool_or(s.signed_out_at is null) as still_in
          from public.desk_sessions s
          join public.desk_people p on p.id = s.person
         where s.signed_in_at > now() - (v_days || ' days')::interval
         group by p.id, p.name_ar, p.name_en, p.role,
                  to_char(s.signed_in_at at time zone 'Africa/Cairo', 'YYYY-MM-DD')
      ) q
  ), '[]'::jsonb));
end;
$$;

create or replace function public.desk_log(p_token uuid, p_days int default 30,
                                           p_person text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_days int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
             'at', a.at, 'person', a.person,
             'name_ar', p.name_ar, 'name_en', p.name_en,
             'what', a.what, 'subject', a.subject, 'ref', a.ref, 'meta', a.meta)
             order by a.at desc)
      from (
        select * from public.desk_actions
         where at > now() - (v_days || ' days')::interval
           and (p_person is null or person = p_person)
         order by at desc limit 500
      ) a
      join public.desk_people p on p.id = a.person
  ), '[]'::jsonb));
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
    -- Whether the viewer may actually CHANGE any of this, so the page can
    -- show the switches as read-only rather than offering a control that
    -- will be refused the moment it is used.
    'may_manage', public.desk_may(p_token, 'manage_people'),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'person', id, 'name_ar', name_ar, 'name_en', name_en,
               'role', role, 'agent', agent_name, 'active', active,
               'may', jsonb_build_object(
                 'see_all', may_see_all, 'edit_others', may_edit_others,
                 'delete', may_delete, 'export', may_export,
                 'manage_people', may_manage_people))
               order by name_en)
        from public.desk_people
    ), '[]'::jsonb));
end;
$$;

-- ===========================================================================
-- 7. THE PERMISSIONS SCREEN, FROM THE OTHER SIDE
-- ===========================================================================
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
  -- Nobody may demote themselves out of being able to promote anybody. One
  -- careless select on your own row and the company has no owner, and there
  -- is no screen left anywhere that can put one back.
  if p_person = public.desk_whose(p_token) and p_role <> 'owner' then
    return jsonb_build_object('ok', false, 'why', 'notyourself');
  end if;

  select * into r from public.rights_for(p_role);
  update public.desk_people
     set role = p_role,
         may_see_all = r.see_all, may_edit_others = r.edit_others,
         may_delete = r.del, may_export = r.exp, may_manage_people = r.people
   where id = p_person;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  insert into public.desk_actions (person, what, subject, ref, meta)
  values (public.desk_whose(p_token), 'role-change', 'person', p_person,
          jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end;
$$;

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
         may_manage_people = case when p_right = 'manage_people' then p_on else may_manage_people end
   where id = p_person;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  insert into public.desk_actions (person, what, subject, ref, meta)
  values (public.desk_whose(p_token), 'right-change', 'person', p_person,
          jsonb_build_object('right', p_right, 'on', p_on));
  return jsonb_build_object('ok', true);
end;
$$;

-- ===========================================================================
-- 8. GRANTS
-- ===========================================================================
-- Only the functions, never the tables. Each one checks a token first.
--
-- The four that check nothing -- set_site_secret, secret_ok, desk_whose,
-- desk_may -- are revoked where they are defined, and those revokes name
-- `public` as well as anon and authenticated. That word is not decoration.
-- Postgres grants EXECUTE on every new function to PUBLIC by default, and
-- anon inherits it; `revoke ... from anon` removes a grant anon never had
-- and leaves the real one untouched. Written the obvious way first, this
-- file left set_site_secret callable by anybody holding the publishable
-- key -- that is, by every visitor -- which would have let a stranger
-- overwrite the password the whole team signs in with. Caught by asking
-- the live endpoint rather than by reading the file: curl returned 200.
-- ---------------------------------------------------------------------------
grant execute on function public.desk_in(text, text, text)                 to anon, authenticated;
grant execute on function public.desk_out(uuid)                            to anon, authenticated;
grant execute on function public.desk_note(uuid, text, text, text, jsonb)  to anon, authenticated;
grant execute on function public.desk_live(uuid)                           to anon, authenticated;
grant execute on function public.desk_hours(uuid, int)                     to anon, authenticated;
grant execute on function public.desk_log(uuid, int, text)                 to anon, authenticated;
grant execute on function public.desk_days(uuid, int)                      to anon, authenticated;
grant execute on function public.desk_roster(uuid)                         to anon, authenticated;
grant execute on function public.desk_set_role(uuid, text, text)           to anon, authenticated;
grant execute on function public.desk_set_right(uuid, text, text, boolean) to anon, authenticated;

-- ===========================================================================
-- 9. THE ROSTER
-- ===========================================================================
-- The same fourteen people as supabase/0005-invites.sql and
-- assets/js/people.js. The ids must match people.js exactly -- that is the
-- join between the dropdown and these rows.
--
-- Everybody starts as an agent except Ammar. Guessing who manages whom from
-- a list of names would be a guess, and the owner's page changes a level
-- with one select.
--
-- Roles are NOT overwritten on a re-run: once somebody has been promoted
-- from the page, running this file again must not quietly demote them back
-- to what was typed here weeks earlier.
-- ---------------------------------------------------------------------------
insert into public.desk_people (id, name_ar, name_en, agent_name, role) values
  ('ammar',   'عمار وليد يونس',  'Ammar Walid Younis', null,                 'owner'),
  ('hisham',  'هشام سليم',       'Hisham Salim',       'Hisham Salim',       'agent'),
  ('osama',   'أسامة دارك',      'Osama Darak',        'Osama Darak',        'agent'),
  ('mohamed', 'محمد صلاح',       'Mohamed Salah',      'mohamed salah',      'agent'),
  ('rana',    'رنا دارك',        'Rana Darak',         'Rana Darak',         'agent'),
  ('mostafa', 'مصطفى عز',        'Mostafaa Eazz',      'Mostafaa Eazz',      'agent'),
  ('eltory',  'محمد الطوري',     'Mohamed El-Tory',    'محمد   الطوري',      'agent'),
  ('yasser',  'ياسر عبد الحميد', 'Yasser Abdelhameed', 'Yasser Abdelhameed', 'agent'),
  ('mansour', 'أحمد منصور',      'Ahmed Mansor',       'Ahmed Mansor',       'agent'),
  ('eslam',   'إسلام سلام',      'Eslam Sallam',       'Eslam Sallam',       'agent'),
  ('basmala', 'بسملة دارك',      'Basmala Darak',      'Basmala Darak',      'agent'),
  ('rima',    'ريما دارك',       'Rima Darak',         'Rima Darak',         'agent'),
  ('nasr',    'أحمد نصر',        'Ahmed Nasr',         'Ahmed Nasr',         'agent'),
  ('dalia',   'داليا دارك',      'Dalia Darak',        'Dalia Darak',        'agent')
on conflict (id) do update
  set name_ar = excluded.name_ar,
      name_en = excluded.name_en,
      agent_name = excluded.agent_name;

-- Apply each level's defaults to anybody who has not been hand-adjusted.
-- Runs once, on rows created by the insert above; a later re-run finds the
-- flags already matching and changes nothing.
-- Correlated subqueries, not UPDATE ... FROM rights_for(p.role). The
-- FROM list of an UPDATE cannot see the row being updated, so that form
-- fails with "invalid reference to FROM-clause entry for table p" --
-- which reads like a typo in the alias and is a scoping rule.
update public.desk_people p
   set may_see_all       = (select see_all     from public.rights_for(p.role)),
       may_edit_others   = (select edit_others from public.rights_for(p.role)),
       may_delete        = (select del         from public.rights_for(p.role)),
       may_export        = (select exp         from public.rights_for(p.role)),
       may_manage_people = (select people      from public.rights_for(p.role))
 where p.added_at > now() - interval '1 minute';

-- ===========================================================================
-- 10. THE ONE THING LEFT FOR A PERSON TO DO
-- ===========================================================================
-- Two lines, run once, by somebody typing their own chosen passwords. They
-- are commented out on purpose: a password committed to a repository is not
-- a password, and this file is in the repository.
--
-- Uncomment, replace the text in quotes, run, then re-comment. Postgres
-- stores a bcrypt hash; the words themselves are never written to a column
-- and never leave the SQL editor.
--
--   select public.set_site_secret('site',  'the password the whole team types');
--   select public.set_site_secret('owner', 'a different one, only Ammar knows');
--
-- Until the first line is run, desk_in answers 'notset' and the site falls
-- back to the passcode check it uses today -- so nothing breaks, and
-- nothing is recorded, which is exactly where things already stand.
--
-- Check afterwards, without revealing anything:
--   select kind, changed_at from public.site_secret;
-- ===========================================================================
