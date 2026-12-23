-- =============================================================================
-- 0015 -- A RECORD NOBODY CAN FAKE
-- =============================================================================
-- Ammar, 23 December 2026:
--
--   "I want the system to be absolute. No one can control the system, only the
--    owner. No one can change something that's fundamental. Like, you didn't do
--    your job today. You cannot say I did while you didn't."
--
--   "we cannot yet sign a code for attendance ... but you can build the basis"
--
-- What it does:
--   * PROOF. "Done" is not taken on somebody's word when the system can look:
--     a photo job closes only when the unit really has more photos, a details
--     job only when nothing is missing, a post or a video only with its link.
--     What the system cannot check goes to a second person.
--   * THE RECORD. Actions, job stories, unit histories and days can be added
--     to and never changed or removed -- by the team, by a customer, or
--     through the API at all.
--   * THE DAY. For each person: when they came, what they finished, what they
--     left open. Opened by itself on the first use, closed by itself.
--   * ATTENDANCE WITH A CODE is built and SWITCHED OFF (desk_rules.att_on).
--     The owner turns it on when the office knows who does what. Then: a
--     four-digit code from the owner's screen that changes every minute, and
--     no leaving with open work without writing why.
--   * The owner answers for each unfinished day: fine, or a problem. No page
--     mentions money.
--
-- What it does not do: watch screens, locations or phones. The page tells
-- everybody exactly what is recorded.
--
-- Run after 0014, once, in the Supabase SQL editor. Safe to run again.
-- =============================================================================

begin;

alter table public.desk_rules add column if not exists att_secret uuid not null default gen_random_uuid();
alter table public.desk_rules add column if not exists att_on     boolean not null default false;
alter table public.desk_rules add column if not exists day_start  time not null default '10:00';
alter table public.desk_rules add column if not exists day_grace  int  not null default 15;
alter table public.desk_rules add column if not exists day_target int  not null default 3;

create table if not exists public.desk_day (
  person       text        not null references public.desk_people(id) on delete cascade,
  day          date        not null,
  came_at      timestamptz not null default now(),
  -- code: typed the office code   outside: said they were out, with a note
  -- self: somebody who can see the code   silent: worked without signing in
  -- app: opened the team version while the code was switched off
  came_how     text        not null check (came_how in ('code', 'self', 'outside', 'silent', 'app')),
  came_note    text,
  late_min     int         not null default 0,
  outs         jsonb       not null default '[]'::jsonb,   -- left and came back
  left_at      timestamptz,
  left_how     text        check (left_how in ('clean', 'undone', 'auto')),
  undone       jsonb       not null default '[]'::jsonb,
  done         jsonb       not null default '{}'::jsonb,
  reason       text,
  verdict      text        check (verdict in ('ok', 'problem')),
  verdict_note text,
  verdict_by   text        references public.desk_people(id) on delete set null,
  verdict_at   timestamptz,
  primary key (person, day)
);
create index if not exists desk_day_day on public.desk_day (day desc);

create table if not exists public.desk_bad_codes (
  person text not null references public.desk_people(id) on delete cascade,
  at     timestamptz not null default now()
);
create index if not exists desk_bad_codes_when on public.desk_bad_codes (person, at desc);

create table if not exists public.desk_notices (
  id     bigserial   primary key,
  title  text        not null check (length(btrim(title)) between 3 and 140),
  body   text,
  pinned boolean     not null default false,
  by_id  text        references public.desk_people(id) on delete set null,
  at     timestamptz not null default now(),
  gone   boolean     not null default false
);
create table if not exists public.desk_notice_reads (
  notice bigint not null references public.desk_notices(id) on delete cascade,
  person text   not null references public.desk_people(id) on delete cascade,
  at     timestamptz not null default now(),
  primary key (notice, person)
);

alter table public.enquiries add column if not exists client_said      text;
alter table public.enquiries add column if not exists client_said_at   timestamptz;
alter table public.enquiries add column if not exists client_contacted boolean;   -- the customer's own answer

alter table public.desk_day          enable row level security;
alter table public.desk_bad_codes    enable row level security;
alter table public.desk_notices      enable row level security;
alter table public.desk_notice_reads enable row level security;
revoke all on public.desk_day, public.desk_bad_codes, public.desk_notices, public.desk_notice_reads from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 1. WHAT COUNTS
-- -----------------------------------------------------------------------------
create or replace function public.cairo_day(p_at timestamptz default now())
returns date language sql stable as $$ select (p_at at time zone 'Africa/Cairo')::date; $$;

-- Finished work. Moving a card or opening a page is not on this list.
create or replace function public.desk_counts(p_what text)
returns boolean language sql immutable as $$
  select p_what in ('lead-log', 'lead-new', 'lead-add', 'lead-visit', 'job-done', 'job-ok',
                    'unit-new', 'unit-edit', 'unit-status', 'unit-channels', 'request-decide', 'request-reply');
$$;

-- What one person finished on one day. The same thing done to the same client
-- or unit ten times is one piece of work, not ten.
create or replace function public.desk_done_on(p_person text, p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
  with a as (
    select at, what, coalesce(ref, id::text) as ref from public.desk_actions
     where person = p_person and public.desk_counts(what)
       and at >= (p_day::timestamp at time zone 'Africa/Cairo')
       and at <  ((p_day + 1)::timestamp at time zone 'Africa/Cairo')),
  g as (select at - lag(at) over (order by at) as gap from a),
  k as (select what, count(distinct ref) as n from a group by what)
  select jsonb_build_object(
    'n', coalesce((select sum(n) from k), 0),
    'by', coalesce((select jsonb_object_agg(what, n) from k), '{}'::jsonb),
    'first', (select min(at) from a), 'last', (select max(at) from a),
    'quiet', coalesce((select round(extract(epoch from max(gap)) / 60) from g), 0));
$$;

-- What is still open for this person on this day.
create or replace function public.desk_undone_on(p public.desk_people, p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
  with e as (select ((p_day + 1)::timestamp at time zone 'Africa/Cairo') as day_end),
  x as (
    select 1 as ord, j.due_at as at, jsonb_build_object('what', 'job', 'id', j.id, 'title', j.title, 'kind', j.kind,
             'ref', j.about_ref, 'due', j.due_at) as o
      from public.desk_jobs j, e
     where j.holder = p.id and j.status = 'taken' and j.due_at < e.day_end
    union all
    select 2, q.next_at, jsonb_build_object('what', 'client', 'id', q.id, 'title', q.name, 'step', q.next_step, 'due', q.next_at)
      from public.enquiries q, e
     where lower(btrim(q.assigned_to)) = lower(btrim(public.desk_label(p)))
       and q.status in ('new', 'working', 'viewing', 'offer') and q.next_at < e.day_end
    union all
    select 3, q.created_at, jsonb_build_object('what', 'newclient', 'id', q.id, 'title', q.name, 'due', q.created_at)
      from public.enquiries q, e
     where lower(btrim(q.assigned_to)) = lower(btrim(public.desk_label(p)))
       and q.status in ('new', 'working') and q.first_reply_at is null and q.touches = 0 and q.next_at is null
       and q.created_at < e.day_end
    union all
    select 4, null, jsonb_build_object('what', 'target', 'have', d.n, 'need', r.day_target)
      from public.desk_rules r, lateral (select (public.desk_done_on(p.id, p_day)->>'n')::int as n) d
     where r.day_target > 0 and d.n < r.day_target
  )
  select coalesce(jsonb_agg(o order by ord, at), '[]'::jsonb) from (select * from x order by ord, at limit 40) y;
$$;


-- -----------------------------------------------------------------------------
-- 2. NOBODY SLIPS THROUGH
-- -----------------------------------------------------------------------------
-- Work without signing in opens the day itself.
create or replace function public.desk_day_silent()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.desk_counts(new.what)
     and not exists (select 1 from public.desk_people where id = new.person and role = 'owner') then
    insert into public.desk_day (person, day, came_how) values (new.person, public.cairo_day(new.at), 'silent')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists desk_day_silent on public.desk_actions;
create trigger desk_day_silent after insert on public.desk_actions
  for each row execute function public.desk_day_silent();

-- A day nobody signed out of closes by itself, with its unfinished list.
create or replace function public.desk_day_close_old()
returns void
language plpgsql security definer set search_path = public as $$
declare r record; p public.desk_people; v_un jsonb;
begin
  for r in select * from public.desk_day where left_at is null and left_how is null
            and day < public.cairo_day() for update skip locked loop
    select * into p from public.desk_people where id = r.person;
    v_un := public.desk_undone_on(p, r.day);
    update public.desk_day set left_how = 'auto', undone = v_un, done = public.desk_done_on(r.person, r.day)
     where person = r.person and day = r.day;
  end loop;
end;
$$;

-- The code on the wall. A new one each minute; the one before still works, so
-- a slow typist is not locked out.
create or replace function public.desk_code_at(p_at timestamptz)
returns text
language sql stable security definer set search_path = public as $$
  select lpad((('x' || substr(md5(att_secret::text || floor(extract(epoch from p_at) / 60)::bigint::text), 1, 7))::bit(28)::int % 10000)::text, 4, '0')
    from public.desk_rules limit 1;
$$;

create or replace function public.desk_day_code(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not (me.may_see_all or me.may_manage_people) then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  return jsonb_build_object('ok', true, 'code', public.desk_code_at(now()),
    'left', 60 - (floor(extract(epoch from now()))::bigint % 60));
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. IN, OUT, AND WHY
-- -----------------------------------------------------------------------------
create or replace function public.desk_day_row(d public.desk_day)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(d) - 'verdict_by' || jsonb_build_object('verdict_by', public.desk_name(d.verdict_by));
$$;

create or replace function public.desk_day_get(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; d public.desk_day; r public.desk_rules;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform public.desk_day_close_old();
  select * into r from public.desk_rules limit 1;
  if not r.att_on and me.role <> 'owner' then
    insert into public.desk_day (person, day, came_how) values (me.id, public.cairo_day(), 'app') on conflict do nothing;
  end if;
  select * into d from public.desk_day where person = me.id and day = public.cairo_day();
  return jsonb_build_object(
    'ok', true, 'now', now(), 'day', public.cairo_day(),
    'need', r.att_on and me.role <> 'owner', 'on', r.att_on,
    'may', jsonb_build_object('code', me.may_see_all or me.may_manage_people, 'judge', me.may_manage_people, 'rules', me.may_manage_people),
    'today', case when d.person is not null then public.desk_day_row(d) end,
    'done', public.desk_done_on(me.id, public.cairo_day()),
    'undone', public.desk_undone_on(me, public.cairo_day()),
    'explain', case when not r.att_on then '[]'::jsonb else coalesce((select jsonb_agg(public.desk_day_row(x) order by x.day) from public.desk_day x
                          where x.person = me.id and x.left_how = 'auto' and x.reason is null
                            and x.day > public.cairo_day() - 14), '[]'::jsonb) end,
    'month', coalesce((select jsonb_agg(public.desk_day_row(x) order by x.day desc) from public.desk_day x
                        where x.person = me.id and x.day > public.cairo_day() - 31), '[]'::jsonb),
    'rules', jsonb_build_object('start', to_char(r.day_start, 'HH24:MI'), 'grace', r.day_grace, 'target', r.day_target));
end;
$$;

create or replace function public.desk_day_in(p_token uuid, p_code text default null, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; d public.desk_day; r public.desk_rules; v_how text;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
  v_code text := regexp_replace(translate(coalesce(p_code, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g');
  v_local timestamp := now() at time zone 'Africa/Cairo'; v_late int;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into r from public.desk_rules limit 1;
  select * into d from public.desk_day where person = me.id and day = public.cairo_day() for update;
  if d.person is not null and d.left_at is null and d.came_how <> 'silent' then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  if me.may_see_all or me.may_manage_people then v_how := 'self';
  elsif v_code <> '' then
    if (select count(*) from public.desk_bad_codes where person = me.id and at > now() - interval '10 minutes') >= 6 then
      return jsonb_build_object('ok', false, 'why', 'wait');
    end if;
    if v_code not in (public.desk_code_at(now()), public.desk_code_at(now() - interval '1 minute')) then
      insert into public.desk_bad_codes (person) values (me.id);
      return jsonb_build_object('ok', false, 'why', 'badcode');
    end if;
    v_how := 'code';
  elsif length(coalesce(v_note, '')) >= 5 then v_how := 'outside';
  else return jsonb_build_object('ok', false, 'why', 'needcode'); end if;

  if d.person is not null and d.left_at is not null then      -- back again
    update public.desk_day set outs = outs || jsonb_build_array(jsonb_build_object('out', left_at, 'back', now(), 'reason', reason)),
           left_at = null, left_how = null, undone = '[]'::jsonb, reason = null, verdict = null, verdict_note = null
     where person = me.id and day = d.day;
  elsif d.person is not null then                             -- had been working unsigned
    update public.desk_day set came_how = v_how, came_note = coalesce(v_note, 'اشتغل قبل ما يسجّل حضور') where person = me.id and day = d.day;
  else
    v_late := case when extract(dow from v_local) = 5 then 0   -- Friday
                   else greatest(0, floor(extract(epoch from (v_local::time - r.day_start)) / 60)::int) end;
    insert into public.desk_day (person, day, came_how, came_note, late_min)
    values (me.id, public.cairo_day(), v_how, v_note, case when v_late > r.day_grace then v_late else 0 end);
  end if;
  perform public.desk_note(p_token, 'day-in', 'day', public.cairo_day()::text, jsonb_build_object('how', v_how));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_day_out(p_token uuid, p_reason text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; d public.desk_day; v_un jsonb; v_done jsonb;
  v_why text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into d from public.desk_day where person = me.id and day = public.cairo_day() for update;
  if d.person is null then return jsonb_build_object('ok', false, 'why', 'notin'); end if;
  if d.left_at is not null then return jsonb_build_object('ok', true, 'already', true); end if;
  v_un := public.desk_undone_on(me, d.day);
  v_done := public.desk_done_on(me.id, d.day);
  if jsonb_array_length(v_un) > 0 and length(coalesce(v_why, '')) < 10
     and exists (select 1 from public.desk_rules where att_on) then
    return jsonb_build_object('ok', false, 'why', 'undone', 'undone', v_un, 'done', v_done);
  end if;
  update public.desk_day set left_at = now(), left_how = case when jsonb_array_length(v_un) = 0 then 'clean' else 'undone' end,
         undone = v_un, done = v_done, reason = case when jsonb_array_length(v_un) > 0 then v_why end
   where person = me.id and day = d.day;
  perform public.desk_note(p_token, 'day-out', 'day', d.day::text,
    jsonb_build_object('undone', jsonb_array_length(v_un), 'done', v_done->'n'));
  return jsonb_build_object('ok', true, 'clean', jsonb_array_length(v_un) = 0, 'done', v_done);
end;
$$;

-- "I forgot to sign out": the next day does not open until it is explained.
create or replace function public.desk_day_explain(p_token uuid, p_day date, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if length(btrim(coalesce(p_reason, ''))) < 10 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  update public.desk_day set reason = left(btrim(p_reason), 1000)
   where person = me.id and day = p_day and left_how = 'auto' and reason is null;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. THE OWNER'S VIEW
-- -----------------------------------------------------------------------------
create or replace function public.desk_day_board(p_token uuid, p_days int default 30)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; r public.desk_rules; v_from date; v_began date;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_see_all then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  perform public.desk_day_close_old();
  select * into r from public.desk_rules limit 1;
  v_from := public.cairo_day() - least(92, greatest(1, coalesce(p_days, 30)));
  -- absence is only counted from the day attendance began
  select min(day) into v_began from public.desk_day where came_how in ('code', 'self', 'outside');
  return jsonb_build_object(
    'ok', true, 'now', now(), 'day', public.cairo_day(),
    'may', jsonb_build_object('judge', me.may_manage_people, 'rules', me.may_manage_people), 'on', r.att_on,
    'rules', jsonb_build_object('start', to_char(r.day_start, 'HH24:MI'), 'grace', r.day_grace, 'target', r.day_target),
    'today', coalesce((select jsonb_agg(public.desk_name(p.id) || jsonb_build_object(
        'main', p.main_job, 'row', case when d.person is not null then public.desk_day_row(d) end,
        'done', public.desk_done_on(p.id, public.cairo_day()),
        'undone', case when d.left_at is null then public.desk_undone_on(p, public.cairo_day()) else d.undone end) order by d.came_at nulls last, p.name_ar)
      from public.desk_people p left join public.desk_day d on d.person = p.id and d.day = public.cairo_day()
     where p.active and p.role <> 'owner'), '[]'::jsonb),
    'ask', coalesce((select jsonb_agg(public.desk_day_row(d) || jsonb_build_object('who', public.desk_name(d.person)) order by d.day desc)
      from public.desk_day d where d.verdict is null and d.left_how in ('undone', 'auto') and d.day >= v_from and d.day < public.cairo_day() + 1), '[]'::jsonb),
    'denied', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'who', e.assigned_to, 'said_at', e.client_said_at,
        'claimed', e.first_reply_at) order by e.client_said_at desc)
      from public.enquiries e where e.client_contacted = false and e.client_said_at > now() - interval '30 days'), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(public.desk_name(p.id) || jsonb_build_object(
        'days', s.days, 'late', s.late, 'undone', s.undone, 'forgot', s.forgot, 'outside', s.outside, 'problem', s.problem,
        'hours', s.hours, 'work', s.work,
        'absent', case when v_began is null then 0 else (
          select count(*) from generate_series(greatest(v_from, v_began, public.cairo_day(p.added_at)), public.cairo_day() - 1, interval '1 day') g(x)
           where extract(dow from g.x) <> 5
             and not exists (select 1 from public.desk_day dd where dd.person = p.id and dd.day = g.x::date)) end) order by p.name_ar)
      from public.desk_people p cross join lateral (
        select count(*) as days, count(*) filter (where late_min > 0) as late,
               count(*) filter (where left_how = 'undone' or (left_how = 'auto' and undone <> '[]'::jsonb)) as undone,
               count(*) filter (where left_how = 'auto') as forgot, count(*) filter (where came_how = 'outside') as outside,
               count(*) filter (where verdict = 'problem') as problem,
               round(coalesce(avg(extract(epoch from left_at - came_at) / 3600), 0)::numeric, 1) as hours,
               coalesce(sum((done->>'n')::int), 0) as work
          from public.desk_day where person = p.id and day >= v_from) s
     where p.active and p.role <> 'owner'), '[]'::jsonb));
end;
$$;

-- One person's day, minute by minute. Anybody may read their own.
create or replace function public.desk_day_line(p_token uuid, p_person text, p_day date)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; v_who text := coalesce(nullif(p_person, ''), '');
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if v_who = '' then v_who := me.id; end if;
  if v_who <> me.id and not me.may_see_all then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  return jsonb_build_object('ok', true, 'who', public.desk_name(v_who),
    'row', (select public.desk_day_row(d) from public.desk_day d where d.person = v_who and d.day = p_day),
    'done', public.desk_done_on(v_who, p_day),
    'line', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'what', a.what, 'subject', a.subject, 'ref', a.ref, 'meta', a.meta) order by a.at)
      from (select * from public.desk_actions where person = v_who
              and at >= (p_day::timestamp at time zone 'Africa/Cairo') and at < ((p_day + 1)::timestamp at time zone 'Africa/Cairo')
             order by at limit 400) a), '[]'::jsonb));
end;
$$;

create or replace function public.desk_day_verdict(p_token uuid, p_person text, p_day date, p_verdict text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_manage_people then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if p_person = me.id then return jsonb_build_object('ok', false, 'why', 'ownwork'); end if;
  if p_verdict not in ('ok', 'problem') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if p_verdict = 'problem' and v_note is null then return jsonb_build_object('ok', false, 'why', 'noreason'); end if;
  update public.desk_day set verdict = p_verdict, verdict_note = v_note, verdict_by = me.id, verdict_at = now()
   where person = p_person and day = p_day;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  perform public.desk_note(p_token, 'day-verdict', 'day', p_person || ' ' || p_day::text, jsonb_build_object('verdict', p_verdict, 'note', v_note));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.desk_day_rules(p_token uuid, p_start text, p_grace int, p_target int, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_manage_people then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if coalesce(p_start, '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or p_grace not between 0 and 180 or p_target not between 0 and 50 then
    return jsonb_build_object('ok', false, 'why', 'hours');
  end if;
  update public.desk_rules set day_start = p_start::time, day_grace = p_grace, day_target = p_target, att_on = coalesce(p_on, false),
         updated_by = me.id, updated_at = now() where only_row;
  perform public.desk_note(p_token, 'rule-set', 'rule', 'day', jsonb_build_object('start', p_start, 'grace', p_grace, 'target', p_target, 'code', p_on));
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 5. OFFICE NOTICES
-- -----------------------------------------------------------------------------
create or replace function public.desk_notice_list(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  return jsonb_build_object('ok', true, 'may', me.may_edit_others,
    'team', (select count(*) from public.desk_people where active),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'pinned', n.pinned, 'at', n.at,
        'by', public.desk_name(n.by_id), 'read', n.by_id = me.id or exists (select 1 from public.desk_notice_reads r where r.notice = n.id and r.person = me.id),
        'readers', (select count(*) from public.desk_notice_reads r where r.notice = n.id),
        'missing', case when me.may_edit_others then (select jsonb_agg(public.desk_name(p.id)) from public.desk_people p
           where p.active and p.id is distinct from n.by_id and not exists (select 1 from public.desk_notice_reads r where r.notice = n.id and r.person = p.id)) end)
        order by n.pinned desc, n.at desc)
      from (select * from public.desk_notices where not gone order by pinned desc, at desc limit 40) n), '[]'::jsonb));
end;
$$;

create or replace function public.desk_notice_do(p_token uuid, p_what text, p_id bigint default null, p_title text default null,
                                                 p_body text default null, p_pinned boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_what = 'read' then
    insert into public.desk_notice_reads (notice, person) select id, me.id from public.desk_notices where id = p_id on conflict do nothing;
    return jsonb_build_object('ok', true);
  end if;
  if not me.may_edit_others then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if p_what = 'add' then
    if length(btrim(coalesce(p_title, ''))) not between 3 and 140 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
    insert into public.desk_notices (title, body, pinned, by_id)
    values (btrim(p_title), nullif(left(btrim(coalesce(p_body, '')), 4000), ''), coalesce(p_pinned, false), me.id);
  elsif p_what = 'drop' then
    update public.desk_notices set gone = true where id = p_id;
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  perform public.desk_note(p_token, 'notice-' || p_what, 'notice', p_id::text, null);
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. "DONE" HAS TO BE TRUE
-- -----------------------------------------------------------------------------
alter table public.desk_jobs add column if not exists had   jsonb;   -- the unit as it was when the job was taken
alter table public.desk_jobs add column if not exists proof text;    -- system | link | check | checked | said

create or replace function public.desk_ad_state(p_ref text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('photos', jsonb_array_length(coalesce(u.data->'imgs', '[]'::jsonb)),
    'price', coalesce(u.data->>'price', u.data->'installment'->>'total', u.data->'rent'->>'monthly'),
    'missing', public.unit_missing(u.data), 'status', u.status)
    from public.units u where u.code = p_ref::bigint;
$$;

create or replace function public.desk_job_remember()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.about_kind = 'unit' and new.status = 'taken'
     and (tg_op = 'INSERT' or old.status = 'open' or new.had is null) then
    new.had := public.desk_ad_state(new.about_ref);
  end if;
  return new;
end;
$$;
drop trigger if exists desk_job_remember on public.desk_jobs;
create trigger desk_job_remember before insert or update on public.desk_jobs
  for each row execute function public.desk_job_remember();

-- ok + how we know, or no + what is missing.
create or replace function public.desk_job_proof(j public.desk_jobs, p_note text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n jsonb;
begin
  if j.about_kind = 'unit' then n := public.desk_ad_state(j.about_ref); end if;
  case coalesce(j.kind, '')
    when 'photos' then
      if (n->>'photos')::int > coalesce((j.had->>'photos')::int, 0) and (n->>'photos')::int >= 5 then
        return jsonb_build_object('ok', true, 'by', 'system');
      end if;
      return jsonb_build_object('ok', false, 'why', 'noproof', 'need', 'photos', 'had', j.had->'photos', 'now', n->'photos');
    when 'details' then
      if coalesce(n->'missing', '[]'::jsonb) = '[]'::jsonb then return jsonb_build_object('ok', true, 'by', 'system'); end if;
      return jsonb_build_object('ok', false, 'why', 'noproof', 'need', 'details', 'missing', n->'missing');
    when 'confirm' then
      if current_setting('darak.answer', true) = j.id::text then return jsonb_build_object('ok', true, 'by', 'system'); end if;
      return jsonb_build_object('ok', false, 'why', 'noproof', 'need', 'answer');
    when 'price' then
      return jsonb_build_object('ok', true, 'by', case when n->>'price' is distinct from j.had->>'price' then 'system' else 'check' end);
    when 'contract' then
      return jsonb_build_object('ok', true, 'by', 'check');
    when '' then
      -- written for yourself: your word, and marked as your word
      return jsonb_build_object('ok', true, 'by', case when j.created_by = j.holder then 'said' else 'check' end);
    else
      if p_note ~* 'https?://[^ ]{4,}' then return jsonb_build_object('ok', true, 'by', 'link'); end if;
      return jsonb_build_object('ok', false, 'why', 'nolink', 'need', 'link');
  end case;
end;
$$;

create or replace function public.desk_job_do(
  p_token uuid, p_id bigint, p_what text, p_note text default null, p_person text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; j public.desk_jobs;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_to text := nullif(lower(btrim(coalesce(p_person, ''))), '');
  v_mine boolean; v_proof jsonb; v_kindof text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_what not in ('done', 'back', 'give', 'ok', 'redo', 'drop') then
    return jsonb_build_object('ok', false, 'why', 'badwhat');
  end if;
  select * into j from public.desk_jobs where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  v_mine := j.holder = me.id;

  if p_what = 'done' then
    if j.status <> 'taken' or not coalesce(v_mine, false) then return public.desk_job_no(me, j); end if;
  elsif p_what in ('back', 'give') then
    if j.status = 'open' and p_what = 'give' and me.may_edit_others then null;
    elsif j.status <> 'taken' or not (coalesce(v_mine, false) or me.may_edit_others) then
      return public.desk_job_no(me, j);
    end if;
  elsif p_what in ('ok', 'redo') then
    if j.status <> 'check' then return public.desk_job_no(me, j); end if;
    if coalesce(j.done_by, '') = me.id then return jsonb_build_object('ok', false, 'why', 'ownwork'); end if;
    -- whoever asked for it may say whether it was done
    if not (me.may_edit_others or j.created_by = me.id) then return jsonb_build_object('ok', false, 'why', 'nocheck'); end if;
  else
    if j.status not in ('open', 'taken') then return public.desk_job_no(me, j); end if;
    if not (me.may_edit_others or (j.status = 'open' and j.created_by = me.id)) then
      return public.desk_job_no(me, j) || jsonb_build_object('why', case when j.status = 'open' then 'nodrop' else 'nottheirs' end);
    end if;
  end if;

  if v_note is null and (p_what in ('done', 'back', 'redo', 'drop') or (p_what = 'give' and j.status = 'taken')) then
    return jsonb_build_object('ok', false, 'why', case when p_what = 'done' then 'noresult' else 'noreason' end);
  end if;
  if p_what = 'done' then
    v_proof := public.desk_job_proof(j, v_note);
    if not (v_proof->>'ok')::boolean then
      return jsonb_build_object('ok', false, 'why', v_proof->>'why', 'proof', v_proof);
    end if;
    v_kindof := v_proof->>'by';
  end if;
  if p_what = 'give' then
    if v_to is null or not exists (select 1 from public.desk_people where id = v_to and active) then
      return jsonb_build_object('ok', false, 'why', 'nobody');
    end if;
    if v_to = j.holder then return jsonb_build_object('ok', false, 'why', 'same'); end if;
  end if;

  update public.desk_jobs set
    status     = case p_what when 'done' then case when needs_check or v_kindof = 'check' then 'check' else 'done' end
                             when 'back' then 'open' when 'give' then 'taken'
                             when 'ok' then 'done' when 'redo' then 'taken' else 'dropped' end,
    holder     = case p_what when 'back' then null when 'give' then v_to else holder end,
    taken_at   = case p_what when 'back' then null when 'give' then now() else taken_at end,
    result     = case p_what when 'done' then v_note when 'drop' then v_note else result end,
    done_at    = case when p_what in ('done', 'drop') then now() when p_what = 'redo' then null else done_at end,
    done_by    = case when p_what in ('done', 'drop') then me.id when p_what = 'redo' then null else done_by end,
    proof      = case p_what when 'done' then v_kindof when 'ok' then 'checked' when 'redo' then null else proof end,
    checked_by = case when p_what = 'ok' then me.id else checked_by end
  where id = p_id returning * into j;

  insert into public.desk_job_log (job, person, what, note, other)
  values (p_id, me.id, p_what, v_note, case when p_what = 'give' then v_to end);
  -- a job somebody wrote for themselves and closed on their own word is
  -- kept, but it is not counted as finished work
  perform public.desk_note(p_token, case when p_what = 'done' and v_kindof = 'said' then 'job-self' else 'job-' || p_what end, 'job', p_id::text,
    jsonb_strip_nulls(jsonb_build_object('title', j.title, 'note', v_note, 'to', case when p_what = 'give' then v_to end)));
  return jsonb_build_object('ok', true, 'job', public.desk_job_json(j));
end;
$$;

create or replace function public.desk_job_answer(p_token uuid, p_id bigint, p_yes boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; j public.desk_jobs; u public.units; r jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into j from public.desk_jobs where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if j.kind is distinct from 'confirm' or p_yes is null then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if j.status <> 'taken' or j.holder is distinct from me.id then return public.desk_job_no(me, j); end if;

  perform set_config('darak.answer', p_id::text, true);   -- this IS the proof
  r := public.desk_job_do(p_token, p_id, 'done',
         case when p_yes then 'المالك أكّد: لسه متاحة' else 'المالك قال: مش متاحة' end ||
         case when nullif(btrim(coalesce(p_note, '')), '') is not null then '. ' || left(btrim(p_note), 500) else '' end);
  if not coalesce((r->>'ok')::boolean, false) then return r; end if;

  select * into u from public.units where code = j.about_ref::bigint for update;
  if found and p_yes and u.data ? 'check' then
    update public.units set data = data - 'check', updated_at = now(), updated_by = me.id where code = u.code;
    insert into public.unit_history (code, person, what, changes)
    values (u.code, me.id, 'edit', jsonb_build_object('check', jsonb_build_array(u.data->'check', null)));
  elsif found and not p_yes and u.status = 'live' then
    update public.units set status = 'withdrawn', updated_at = now(), updated_by = me.id where code = u.code;
    insert into public.unit_history (code, person, what, changes)
    values (u.code, me.id, 'status', jsonb_build_object('status', jsonb_build_array(u.status, 'withdrawn')));
  end if;
  return r;
end;
$$;

create or replace function public.desk_job_json(j public.desk_jobs)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', j.id, 'title', j.title, 'detail', j.detail, 'kind', j.kind, 'proof', j.proof,
    'about_kind', j.about_kind, 'about_ref', j.about_ref,
    'unit', case when j.about_kind = 'unit' then (
       select jsonb_build_object('ar', u.data->>'title_ar', 'en', u.data->>'title_en')
         from public.units u where u.code = j.about_ref::bigint) end,
    'priority', j.priority, 'due_at', j.due_at, 'status', j.status,
    'holder', public.desk_name(j.holder), 'taken_at', j.taken_at,
    'needs_check', j.needs_check, 'result', j.result,
    'done_at', j.done_at, 'done_by', public.desk_name(j.done_by),
    'checked_by', public.desk_name(j.checked_by),
    'created_by', public.desk_name(j.created_by), 'created_at', j.created_at);
$$;

create or replace function public.desk_my_job_set(
  p_token uuid, p_main text, p_also text[] default '{}', p_note text default null, p_person text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_who text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  v_who := coalesce(nullif(lower(btrim(coalesce(p_person, ''))), ''), me.id);
  if v_who <> me.id and not me.may_manage_people then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  -- Answered once by the person. After that it is the office's to change.
  if v_who = me.id and me.main_job is not null and not me.may_manage_people then
    return jsonb_build_object('ok', false, 'why', 'setalready');
  end if;
  if p_main is null or not (p_main = any(public.desk_main_jobs())) then
    return jsonb_build_object('ok', false, 'why', 'nomain');
  end if;
  update public.desk_people set
    main_job = p_main,
    also_jobs = coalesce((select array_agg(distinct x) from unnest(coalesce(p_also, '{}')) x
                           where x = any(public.desk_main_jobs()) and x <> p_main), '{}'),
    job_note = case when v_who = me.id then nullif(left(btrim(coalesce(p_note, '')), 500), '') else job_note end,
    job_at = now()
  where id = v_who and active;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  perform public.desk_note(p_token, 'my-job', 'person', v_who, jsonb_build_object('main', p_main, 'also', p_also));
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 7. THE RECORD IS WRITTEN IN INK
-- -----------------------------------------------------------------------------
-- Adding is allowed; changing or removing is not, for anybody, through any
-- page or key. A person who leaves the company is switched off (active), not
-- erased. Only somebody typing in this SQL editor, on purpose, can lift it:
--   set local darak.ink = 'off';
create or replace function public.ink()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('darak.ink', true), '') = 'off' and session_user = 'postgres' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  raise exception 'this record cannot be changed or removed' using errcode = '42501';
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['desk_actions', 'desk_job_log', 'unit_history'] loop
    execute format('drop trigger if exists ink on public.%I', t);
    execute format('create trigger ink before update or delete on public.%I for each row execute function public.ink()', t);
  end loop;
  foreach t in array array['desk_day', 'desk_jobs'] loop
    execute format('drop trigger if exists ink on public.%I', t);
    execute format('create trigger ink before delete on public.%I for each row execute function public.ink()', t);
  end loop;
end $$;
-- What was written about a finished day stays as it was written.
create or replace function public.desk_day_ink()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('darak.ink', true), '') = 'off' and session_user = 'postgres' then return new; end if;
  if new.came_at is distinct from old.came_at or new.late_min is distinct from old.late_min
     or (old.reason is not null and new.reason is distinct from old.reason and new.left_at is not null)
     or (old.day < public.cairo_day() and old.left_how is not null
         and (new.undone is distinct from old.undone or new.done is distinct from old.done or new.left_at is distinct from old.left_at)) then
    raise exception 'this day cannot be rewritten' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists desk_day_ink on public.desk_day;
create trigger desk_day_ink before update on public.desk_day for each row execute function public.desk_day_ink();


-- Nobody writes their own line in the log. desk_note() used to be open to the
-- browser, so a signed-in person could post "job-done" without doing it. Only
-- the functions that do the work may write now; a page may report the two
-- things that happen in the page itself, and neither counts as work.
revoke all on function public.desk_note(uuid, text, text, text, jsonb) from public, anon, authenticated;
create or replace function public.desk_told(p_token uuid, p_what text, p_ref text default null, p_meta jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_what not in ('units-export', 'numbers-export') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  return public.desk_note(p_token, p_what, 'page', left(p_ref, 80), p_meta);
end;
$$;
revoke all on function public.desk_told(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.desk_told(uuid, text, text, jsonb) to anon;

-- Rights Supabase hands out by default and this site never uses.
revoke truncate, trigger, references on public.activity, public.enquiries, public.listing_views, public.messages,
  public.requests, public.staff, public.staff_invites, public.staff_sessions from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 8. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('cairo_day', 'desk_counts', 'desk_done_on', 'desk_undone_on', 'desk_day_silent', 'desk_day_close_old',
              'desk_code_at', 'desk_day_code', 'desk_day_row', 'desk_day_get', 'desk_day_in', 'desk_day_out', 'desk_day_explain',
              'desk_day_board', 'desk_day_line', 'desk_day_verdict', 'desk_day_rules', 'desk_notice_list', 'desk_notice_do', 'desk_ad_state', 'desk_job_remember',
              'desk_job_proof', 'ink', 'desk_day_ink') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.desk_day_code(uuid) to anon;
grant execute on function public.desk_day_get(uuid) to anon;
grant execute on function public.desk_day_in(uuid, text, text) to anon;
grant execute on function public.desk_day_out(uuid, text) to anon;
grant execute on function public.desk_day_explain(uuid, date, text) to anon;
grant execute on function public.desk_day_board(uuid, int) to anon;
grant execute on function public.desk_day_line(uuid, text, date) to anon;
grant execute on function public.desk_day_verdict(uuid, text, date, text, text) to anon;
grant execute on function public.desk_day_rules(uuid, text, int, int, boolean) to anon;
grant execute on function public.desk_notice_list(uuid) to anon;
grant execute on function public.desk_notice_do(uuid, text, bigint, text, text, boolean) to anon;

commit;
