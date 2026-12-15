-- ===========================================================================
-- DARAK -- THE PEOPLE, THEIR HOURS, AND WHAT THEY DID
-- ===========================================================================
-- Paste the whole of this into Supabase -> SQL Editor -> New query -> Run.
-- Safe to run twice.
--
-- WHAT THIS FIXES
-- Until now the site knew "somebody signed in". It did not know who, it did
-- not know when they arrived or left, and it did not keep any record of what
-- they changed. For a brokerage where people work set hours and where one
-- person's edit moves another person's commission, that is not a gap in a
-- feature -- it is the difference between a tool and a noticeboard.
--
-- THREE TABLES
--   staff            one row per person: their name, their role, and the
--                    name the listing importer wrote, so a person and their
--                    adverts are the same person.
--   staff_sessions   one row per arrival. Opened when they sign in, closed
--                    when they sign out. This is the attendance sheet.
--   activity         one row per thing done. Who, what, to which unit, when.
--
-- THREE ROLES, AND WHY NOT MORE
-- owner    everything, plus the hours and the log of everybody else.
-- manager  every listing and every request; cannot add or remove people.
-- agent    their own listings and the requests handed to them.
-- A fourth level (team leader) earns its own row only when there is
-- something a leader may do that an agent may not and a manager may. There
-- is no such thing in this site yet, so adding it now would mean four levels
-- to reason about and three that are used. Add it the day it has a job.
-- ===========================================================================

-- ===========================================================================
-- 1. THE PEOPLE
-- ===========================================================================
create table if not exists public.staff (
  id          uuid        primary key references auth.users(id) on delete cascade,
  email       text        not null unique,
  name_ar     text        not null,
  name_en     text        not null,
  role        text        not null default 'agent'
                          check (role in ('owner', 'manager', 'agent')),
  -- The exact string the importer wrote into each listing's `agent` field.
  -- This is the join between a person and their adverts; without it the
  -- team numbers belong to a name, not to an account.
  agent_name  text,
  phone       text,
  active      boolean     not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists staff_role_idx  on public.staff (role) where active;
create index if not exists staff_agent_idx on public.staff (agent_name);

-- ===========================================================================
-- 2. THE ATTENDANCE SHEET
-- ===========================================================================
-- One row per arrival, not one per day: somebody who comes in at nine, goes
-- out to a viewing at eleven and signs back in at two has three facts worth
-- keeping, and a single "hours today" number would lose two of them.
create table if not exists public.staff_sessions (
  id            bigserial   primary key,
  staff_id      uuid        not null references public.staff(id) on delete cascade,
  signed_in_at  timestamptz not null default now(),
  signed_out_at timestamptz,
  -- 'out' = they pressed sign out. 'gone' = the browser closed or the token
  -- expired and the next sign-in found this one still open. The difference
  -- matters: one is a person leaving, the other is a laptop lid.
  ended_how     text        check (ended_how in ('out', 'gone')),
  agent         text
);

create index if not exists sessions_staff_idx
  on public.staff_sessions (staff_id, signed_in_at desc);
create index if not exists sessions_open_idx
  on public.staff_sessions (staff_id) where signed_out_at is null;

-- ===========================================================================
-- 3. THE LOG
-- ===========================================================================
create table if not exists public.activity (
  id          bigserial   primary key,
  staff_id    uuid        references public.staff(id) on delete set null,
  at          timestamptz not null default now(),
  -- A short verb the page can translate: 'sign-in', 'sign-out', 'listing-edit',
  -- 'listing-add', 'request-decide', 'enquiry-handle', 'photo-add'.
  action      text        not null,
  -- What it was done to, so the line reads "edited unit 131612743" and not
  -- "updated a record", which tells a reader nothing they can act on.
  target_kind text,
  target_ref  text,
  detail      jsonb
);

create index if not exists activity_at_idx    on public.activity (at desc);
create index if not exists activity_staff_idx on public.activity (staff_id, at desc);

-- ===========================================================================
-- 4. WHO IS ASKING
-- ===========================================================================
-- Every policy below leans on this. It is security definer so that reading
-- your own role does not itself need a policy that reads your own role.
create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.staff where id = auth.uid() and active;
$$;

create or replace function public.is_boss()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.my_role() in ('owner', 'manager'), false);
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.my_role() = 'owner', false);
$$;

-- ===========================================================================
-- 5. WHO MAY READ WHAT
-- ===========================================================================
alter table public.staff          enable row level security;
alter table public.staff_sessions enable row level security;
alter table public.activity       enable row level security;

drop policy if exists staff_read_self     on public.staff;
drop policy if exists staff_read_all      on public.staff;
drop policy if exists staff_owner_write   on public.staff;
drop policy if exists sessions_read_self  on public.staff_sessions;
drop policy if exists sessions_read_boss  on public.staff_sessions;
drop policy if exists activity_read_self  on public.activity;
drop policy if exists activity_read_boss  on public.activity;

-- Everybody signed in can see the team list: names and roles are not
-- secrets, and the page needs them to say who a request is assigned to.
create policy staff_read_all on public.staff
  for select to authenticated using (true);

-- Only the owner adds, edits or deactivates a person. A manager who could
-- promote themselves is not a manager, and the role column is the whole
-- access-control system in one field.
create policy staff_owner_write on public.staff
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- Your own hours are yours to see. Everybody's hours are the owner's and the
-- manager's to see. Nobody else's are anybody else's business.
create policy sessions_read_self on public.staff_sessions
  for select to authenticated using (staff_id = auth.uid());
create policy sessions_read_boss on public.staff_sessions
  for select to authenticated using (public.is_boss());

create policy activity_read_self on public.activity
  for select to authenticated using (staff_id = auth.uid());
create policy activity_read_boss on public.activity
  for select to authenticated using (public.is_boss());

-- Note there is no insert policy on either sessions or activity. Writing to
-- them goes through the functions below, which run as the function owner.
-- That is deliberate: a person must not be able to edit their own arrival
-- time, and an attendance sheet its subject can rewrite is not a record.

-- ===========================================================================
-- 6. ARRIVING AND LEAVING
-- ===========================================================================
-- Called the moment a sign-in succeeds. Closes any session left open by a
-- closed laptop, marks it 'gone' so the owner can tell the difference, then
-- opens a fresh one and writes the log line.
create or replace function public.session_start(p_agent text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  update public.staff_sessions
     set signed_out_at = now(), ended_how = 'gone'
   where staff_id = auth.uid() and signed_out_at is null;

  insert into public.staff_sessions (staff_id, agent)
  values (auth.uid(), p_agent)
  returning id into v_id;

  insert into public.activity (staff_id, action)
  values (auth.uid(), 'sign-in');

  return v_id;
end;
$$;

create or replace function public.session_end()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  update public.staff_sessions
     set signed_out_at = now(), ended_how = 'out'
   where staff_id = auth.uid() and signed_out_at is null;

  insert into public.activity (staff_id, action)
  values (auth.uid(), 'sign-out');
end;
$$;

-- Anything worth a line in the log. The caller cannot choose whose name goes
-- on it -- that comes from the token, not from the argument list.
create or replace function public.log_action(
  p_action text,
  p_kind   text default null,
  p_ref    text default null,
  p_detail jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_action is null then
    return;
  end if;
  insert into public.activity (staff_id, action, target_kind, target_ref, detail)
  values (auth.uid(), p_action, p_kind, p_ref, p_detail);
end;
$$;

-- ===========================================================================
-- 7. THE OWNER'S THREE QUESTIONS
-- ===========================================================================
-- "Who is in right now?"
create or replace function public.who_is_in()
returns table (
  staff_id uuid, name_ar text, name_en text, role text,
  signed_in_at timestamptz, minutes integer
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.name_ar, s.name_en, s.role,
         ss.signed_in_at,
         (extract(epoch from (now() - ss.signed_in_at)) / 60)::int
    from public.staff_sessions ss
    join public.staff s on s.id = ss.staff_id
   where ss.signed_out_at is null
     and public.is_boss()
   order by ss.signed_in_at;
$$;

-- "When did each person arrive and leave, every day?"
-- Times come back in Cairo time, already converted, because a page that
-- prints 07:00 for a nine o'clock arrival is worse than no page.
create or replace function public.attendance(p_days integer default 30)
returns table (
  staff_id uuid, name_ar text, name_en text,
  day date, first_in timestamptz, last_out timestamptz,
  sessions integer, minutes integer, still_in boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.name_ar, s.name_en,
         (ss.signed_in_at at time zone 'Africa/Cairo')::date as day,
         min(ss.signed_in_at)  as first_in,
         max(ss.signed_out_at) as last_out,
         count(*)::int         as sessions,
         coalesce(sum(
           extract(epoch from (coalesce(ss.signed_out_at, now()) - ss.signed_in_at))
         ) / 60, 0)::int        as minutes,
         bool_or(ss.signed_out_at is null) as still_in
    from public.staff_sessions ss
    join public.staff s on s.id = ss.staff_id
   where public.is_boss()
     and ss.signed_in_at >= now() - (greatest(p_days, 1) || ' days')::interval
   group by s.id, s.name_ar, s.name_en,
            (ss.signed_in_at at time zone 'Africa/Cairo')::date
   order by day desc, first_in;
$$;

-- "What has everybody been doing?"
create or replace function public.activity_feed(p_limit integer default 100,
                                                p_staff uuid default null)
returns table (
  id bigint, at timestamptz, staff_id uuid, name_ar text, name_en text,
  action text, target_kind text, target_ref text, detail jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.at, a.staff_id, s.name_ar, s.name_en,
         a.action, a.target_kind, a.target_ref, a.detail
    from public.activity a
    left join public.staff s on s.id = a.staff_id
   where public.is_boss()
     and (p_staff is null or a.staff_id = p_staff)
   order by a.at desc
   limit least(greatest(p_limit, 1), 500);
$$;

-- Your own profile, for the page to know which face to show you.
create or replace function public.me()
returns table (
  id uuid, email text, name_ar text, name_en text, role text,
  agent_name text, since timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.email, s.name_ar, s.name_en, s.role, s.agent_name, s.created_at
    from public.staff s
   where s.id = auth.uid() and s.active;
$$;

-- ===========================================================================
-- 8. GRANTS
-- ===========================================================================
-- Nothing here is for the public key. Every one of these needs a real
-- account behind it, and the functions check auth.uid() themselves.
revoke all on function public.session_start(text)                  from public, anon;
revoke all on function public.session_end()                        from public, anon;
revoke all on function public.log_action(text, text, text, jsonb)  from public, anon;
revoke all on function public.who_is_in()                          from public, anon;
revoke all on function public.attendance(integer)                  from public, anon;
revoke all on function public.activity_feed(integer, uuid)         from public, anon;
revoke all on function public.me()                                 from public, anon;
revoke all on function public.my_role()                            from public, anon;
revoke all on function public.is_boss()                            from public, anon;
revoke all on function public.is_owner()                           from public, anon;

grant execute on function public.session_start(text)                 to authenticated;
grant execute on function public.session_end()                       to authenticated;
grant execute on function public.log_action(text, text, text, jsonb) to authenticated;
grant execute on function public.who_is_in()                         to authenticated;
grant execute on function public.attendance(integer)                 to authenticated;
grant execute on function public.activity_feed(integer, uuid)        to authenticated;
grant execute on function public.me()                                to authenticated;
grant execute on function public.my_role()                           to authenticated;
grant execute on function public.is_boss()                           to authenticated;
grant execute on function public.is_owner()                          to authenticated;

grant select on public.staff          to authenticated;
grant select on public.staff_sessions to authenticated;
grant select on public.activity       to authenticated;
grant insert, update, delete on public.staff to authenticated;  -- RLS limits this to the owner

-- ===========================================================================
-- 9. AFTER THIS FILE
-- ===========================================================================
-- Create one account per person in Authentication -> Users, then put a row
-- in public.staff for each, with their role and the exact agent name the
-- importer wrote. Without that row a signed-in person has no role, so
-- my_role() returns null and every boss check says no -- which is the safe
-- direction to fail in.
-- ===========================================================================
