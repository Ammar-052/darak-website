-- =============================================================================
-- 0013 · ONE JOB, ONE PERSON
-- =============================================================================
-- Ammar, 21 December 2026: when person one has done an assignment and person
-- two tries to do the same one, the system must not allow it, and must say
-- "this is not your job, you are not allowed to do this, your job is this".
--
--   desk_jobs      one row per piece of work: what, about which unit or
--                  client, how urgent, by when, and WHO HOLDS IT.
--   desk_job_log   everything that ever happened to a job. Never edited.
--   desk_rules     switches the owner can turn (what goes back to the pool).
--
-- Three things make it a rule and not a reminder:
--   1. Taking a job locks its row. If two people press "take" in the same
--      second, one gets it and the other is told who did.
--   2. Only the holder can finish it -- a manager included. A manager who
--      wants to finish it takes it over first, and the log says so.
--   3. The same job cannot be written down twice while the first is open.
--
-- The clients (0008, 0011) get the same lock: until now "take" read the row
-- and then wrote it, so of two people pressing together the SECOND won and
-- the first was never told.
--
-- Run once in the Supabase SQL editor. Safe to run again.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------
create table if not exists public.desk_jobs (
  id          bigserial   primary key,
  title       text        not null check (length(btrim(title)) between 3 and 160),
  detail      text,
  about_kind  text        check (about_kind in ('unit', 'client')),
  about_ref   text,
  priority    int         not null default 2 check (priority between 1 and 3),  -- 1 is urgent
  due_at      timestamptz,
  -- open: nobody has it   taken: somebody does   check: done, waiting for a
  -- second pair of eyes   done   dropped: no longer needed
  status      text        not null default 'open'
                          check (status in ('open', 'taken', 'check', 'done', 'dropped')),
  holder      text        references public.desk_people(id) on delete set null,
  taken_at    timestamptz,
  needs_check boolean     not null default false,
  result      text,
  done_at     timestamptz,
  done_by     text        references public.desk_people(id) on delete set null,
  checked_by  text        references public.desk_people(id) on delete set null,
  created_by  text        references public.desk_people(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint desk_jobs_held check ((status = 'open') = (holder is null) or status in ('done', 'dropped'))
);
-- The same job about the same thing, twice, is how two people do one job.
create unique index if not exists desk_jobs_once
  on public.desk_jobs (coalesce(about_kind, ''), coalesce(about_ref, ''), lower(btrim(title)))
  where status in ('open', 'taken', 'check');
create index if not exists desk_jobs_holder on public.desk_jobs (holder) where status in ('taken', 'check');

create table if not exists public.desk_job_log (
  id     bigserial   primary key,
  job    bigint      not null references public.desk_jobs(id) on delete cascade,
  person text        references public.desk_people(id) on delete set null,
  what   text        not null,   -- new take give back done ok redo drop
  note   text,
  other  text        references public.desk_people(id) on delete set null,
  at     timestamptz not null default now()
);
create index if not exists desk_job_log_job on public.desk_job_log (job, at);

create table if not exists public.desk_rules (
  only_row     boolean     primary key default true check (only_row),
  -- A client somebody took and never contacted goes back to everybody.
  return_on    boolean     not null default false,
  return_hours int         not null default 4 check (return_hours between 1 and 60),
  updated_by   text        references public.desk_people(id) on delete set null,
  updated_at   timestamptz not null default now()
);
insert into public.desk_rules (only_row) values (true) on conflict do nothing;

alter table public.desk_jobs    enable row level security;
alter table public.desk_job_log enable row level security;
alter table public.desk_rules   enable row level security;
-- No policies. Every read and write goes through a function below.
revoke all on public.desk_jobs, public.desk_job_log, public.desk_rules from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. HELPERS
-- -----------------------------------------------------------------------------
create or replace function public.desk_name(p_id text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('person', id, 'ar', name_ar, 'en', name_en)
    from public.desk_people where id = p_id;
$$;

create or replace function public.desk_job_json(j public.desk_jobs)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', j.id, 'title', j.title, 'detail', j.detail,
    'about_kind', j.about_kind, 'about_ref', j.about_ref,
    'priority', j.priority, 'due_at', j.due_at, 'status', j.status,
    'holder', public.desk_name(j.holder), 'taken_at', j.taken_at,
    'needs_check', j.needs_check, 'result', j.result,
    'done_at', j.done_at, 'done_by', public.desk_name(j.done_by),
    'checked_by', public.desk_name(j.checked_by),
    'created_by', public.desk_name(j.created_by), 'created_at', j.created_at);
$$;

-- "Your job is this." In order: the job I already hold, the client I promised
-- to call, and only then something free that I could take.
create or replace function public.desk_my_next(me public.desk_people)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j public.desk_jobs; e public.enquiries;
begin
  select * into j from public.desk_jobs
   where holder = me.id and status = 'taken'
   order by due_at nulls last, priority, taken_at limit 1;
  if found then
    return jsonb_build_object('kind', 'job', 'mine', true, 'id', j.id, 'title', j.title, 'due_at', j.due_at);
  end if;

  select * into e from public.enquiries
   where lower(btrim(assigned_to)) = lower(btrim(public.desk_label(me)))
     and status in ('new', 'working', 'viewing', 'offer')
   -- a client taken and never given a next step is due since they arrived
   order by coalesce(next_at, created_at) limit 1;
  if found then
    return jsonb_build_object('kind', 'client', 'mine', true, 'id', e.id,
      'title', e.name, 'step', e.next_step, 'due_at', e.next_at);
  end if;

  select * into j from public.desk_jobs
   where status = 'open' order by priority, due_at nulls last, created_at limit 1;
  if found then
    return jsonb_build_object('kind', 'job', 'mine', false, 'id', j.id, 'title', j.title, 'due_at', j.due_at);
  end if;

  -- Nothing written down is free: the client who has waited longest is.
  select * into e from public.enquiries
   where coalesce(btrim(assigned_to), '') = '' and status = 'new'
   order by created_at limit 1;
  if found then
    return jsonb_build_object('kind', 'client', 'mine', false, 'id', e.id, 'title', e.name, 'due_at', null);
  end if;
  return null;
end;
$$;

-- The refusal. Whose it is, since when, and what the asker should be doing.
create or replace function public.desk_job_no(me public.desk_people, j public.desk_jobs)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ok', false,
    'why', case j.status when 'done' then 'done' when 'check' then 'done'
                         when 'dropped' then 'dropped' when 'open' then 'free'
                         else 'nottheirs' end,
    'job', public.desk_job_json(j),
    'yours', public.desk_my_next(me));
$$;

-- The same answer for a client, a unit or an owner's request that belongs to
-- somebody else. The page asks this after any refusal.
create or replace function public.desk_whose_job(p_token uuid, p_kind text, p_ref text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; v_label text; v_title text; v_since timestamptz; v_who jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_ref !~ '^\d{1,18}$' then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  if p_kind = 'client' then
    select assigned_to, null into v_label, v_title from public.enquiries where id = p_ref::bigint;
    select max(at) into v_since from public.desk_actions
     where subject = 'enquiry' and ref = p_ref and what in ('lead-take', 'lead-assign', 'lead-new');
  elsif p_kind = 'unit' then
    select agent, coalesce(data->>'title_ar', '') into v_label, v_title from public.units where code = p_ref::bigint;
  elsif p_kind = 'request' then
    select assigned_to, null into v_label, v_title from public.requests where id = p_ref::bigint;
  else
    return jsonb_build_object('ok', false, 'why', 'nosuch');
  end if;

  select public.desk_name(p.id) into v_who from public.desk_people p
   where lower(btrim(public.desk_label(p))) = lower(btrim(v_label)) limit 1;
  return jsonb_build_object('ok', true,
    'holder', coalesce(v_who, case when coalesce(btrim(v_label), '') <> ''
                                   then jsonb_build_object('person', null, 'ar', v_label, 'en', v_label) end),
    'since', v_since, 'title', v_title, 'yours', public.desk_my_next(me));
end;
$$;

-- Office hours between two moments: Saturday to Thursday, 10 to 9, Cairo.
-- A client who wrote on Thursday at 8pm has not been ignored all Friday.
create or replace function public.work_hours(a timestamptz, b timestamptz)
returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(greatest(0, extract(epoch from
           least(b at time zone 'Africa/Cairo', d + time '21:00')
         - greatest(a at time zone 'Africa/Cairo', d + time '10:00')) / 3600)), 0)
    from generate_series(greatest((a at time zone 'Africa/Cairo')::date, (b at time zone 'Africa/Cairo')::date - 60)::timestamp,
                         (b at time zone 'Africa/Cairo')::date::timestamp, interval '1 day') d
   where extract(dow from d) <> 5;
$$;

-- Clients taken and never contacted, handed back. Only when the owner has
-- turned the rule on. Runs when somebody opens the jobs, so it needs no timer.
create or replace function public.desk_sweep()
returns void
language plpgsql security definer set search_path = public as $$
declare r public.desk_rules; e record; v_who text;
begin
  select * into r from public.desk_rules limit 1;
  if not coalesce(r.return_on, false) then return; end if;
  for e in
    select id, assigned_to from public.enquiries
     where coalesce(btrim(assigned_to), '') <> '' and status in ('new', 'working')
       and first_reply_at is null and touches = 0
       and (next_at is null or next_at < now())
       and public.work_hours(coalesce(handled_at, created_at), now()) >= r.return_hours
     for update skip locked
  loop
    update public.enquiries set assigned_to = null, status = 'new', handled_at = now() where id = e.id;
    select p.id into v_who from public.desk_people p
     where lower(btrim(public.desk_label(p))) = lower(btrim(e.assigned_to)) limit 1;
    if v_who is not null then
      insert into public.desk_actions (person, what, subject, ref, meta)
      values (v_who, 'auto-return', 'enquiry', e.id::text, jsonb_build_object('hours', r.return_hours));
    end if;
  end loop;
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. THE JOBS
-- -----------------------------------------------------------------------------
-- Everybody sees every open job and who holds it. That is the point: nobody
-- can say they did not know it was taken.
create or replace function public.desk_jobs(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; r public.desk_rules;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform public.desk_sweep();
  select * into r from public.desk_rules limit 1;
  return jsonb_build_object(
    'ok', true, 'me', me.id,
    'may', jsonb_build_object('give', me.may_edit_others, 'rules', me.may_manage_people),
    'yours', public.desk_my_next(me),
    'rules', jsonb_build_object('return_on', r.return_on, 'return_hours', r.return_hours),
    'jobs', coalesce((
      select jsonb_agg(public.desk_job_json(j) order by j.priority, j.due_at nulls last, j.created_at)
        from public.desk_jobs j
       where j.status in ('open', 'taken', 'check')
          or (j.status in ('done', 'dropped') and coalesce(j.done_at, j.created_at) > now() - interval '14 days')), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(public.desk_name(p.id) || jsonb_build_object(
               'holds', (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken'),
               'late',  (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken' and j.due_at < now()),
               'clients', (select count(*) from public.enquiries e
                            where lower(btrim(e.assigned_to)) = lower(btrim(public.desk_label(p)))
                              and e.status in ('new', 'working', 'viewing', 'offer')))
             order by p.name_ar)
        from public.desk_people p where p.active), '[]'::jsonb),
    'now', now());
end;
$$;

create or replace function public.desk_job_add(
  p_token uuid, p_title text, p_detail text default null,
  p_about_kind text default null, p_about_ref text default null,
  p_priority int default 2, p_due timestamptz default null,
  p_person text default null, p_check boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; j public.desk_jobs; v_to text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if length(btrim(coalesce(p_title, ''))) < 3 or length(btrim(p_title)) > 160 then
    return jsonb_build_object('ok', false, 'why', 'title');
  end if;
  if p_about_kind is not null and (p_about_kind not in ('unit', 'client') or coalesce(p_about_ref, '') !~ '^\d{1,18}$') then
    return jsonb_build_object('ok', false, 'why', 'about');
  end if;
  if p_about_kind = 'unit' and not exists (select 1 from public.units where code = p_about_ref::bigint) then
    return jsonb_build_object('ok', false, 'why', 'nounit');
  end if;
  v_to := nullif(lower(btrim(coalesce(p_person, ''))), '');
  if v_to is not null then
    if v_to <> me.id and not me.may_edit_others then
      return jsonb_build_object('ok', false, 'why', 'nogive');
    end if;
    if not exists (select 1 from public.desk_people where id = v_to and active) then
      return jsonb_build_object('ok', false, 'why', 'nobody');
    end if;
  end if;

  begin
    insert into public.desk_jobs (title, detail, about_kind, about_ref, priority, due_at,
                                  status, holder, taken_at, needs_check, created_by)
    values (btrim(p_title), nullif(left(btrim(coalesce(p_detail, '')), 2000), ''), p_about_kind,
            case when p_about_kind is not null then p_about_ref end,
            least(3, greatest(1, coalesce(p_priority, 2))), p_due,
            case when v_to is null then 'open' else 'taken' end, v_to,
            case when v_to is not null then now() end, coalesce(p_check, false), me.id)
    returning * into j;
  exception when unique_violation then
    select * into j from public.desk_jobs
     where coalesce(about_kind, '') = coalesce(p_about_kind, '')
       and coalesce(about_ref, '') = case when p_about_kind is null then '' else p_about_ref end
       and lower(btrim(title)) = lower(btrim(p_title)) and status in ('open', 'taken', 'check') limit 1;
    return public.desk_job_no(me, j) || jsonb_build_object('why', 'exists');
  end;
  insert into public.desk_job_log (job, person, what, other) values (j.id, me.id, 'new', v_to);
  perform public.desk_note(p_token, 'job-new', 'job', j.id::text, jsonb_build_object('title', j.title));
  return jsonb_build_object('ok', true, 'job', public.desk_job_json(j));
end;
$$;

create or replace function public.desk_job_take(p_token uuid, p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; j public.desk_jobs;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  -- The lock. Whoever is second waits here, then reads what the first wrote.
  select * into j from public.desk_jobs where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if j.status = 'taken' and j.holder = me.id then
    return jsonb_build_object('ok', true, 'job', public.desk_job_json(j));   -- pressed twice
  end if;
  if j.status <> 'open' then return public.desk_job_no(me, j); end if;

  update public.desk_jobs set status = 'taken', holder = me.id, taken_at = now()
   where id = p_id returning * into j;
  insert into public.desk_job_log (job, person, what) values (p_id, me.id, 'take');
  perform public.desk_note(p_token, 'job-take', 'job', p_id::text, jsonb_build_object('title', j.title));
  return jsonb_build_object('ok', true, 'job', public.desk_job_json(j));
end;
$$;

-- Everything else that can happen to a job, in one place, so the question
-- "is this person allowed" is asked once and the same way every time.
--   done  the holder only, and with what happened
--   back  the holder, or a supervisor; with a reason
--   give  the holder, or a supervisor; to a person, with a reason
--   ok / redo   a second person who may edit others' work
--   drop  whoever wrote it while nobody holds it, or a supervisor; a reason
create or replace function public.desk_job_do(
  p_token uuid, p_id bigint, p_what text, p_note text default null, p_person text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; j public.desk_jobs;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
  v_to text := nullif(lower(btrim(coalesce(p_person, ''))), '');
  v_mine boolean;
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
    if not me.may_edit_others then return jsonb_build_object('ok', false, 'why', 'nocheck'); end if;
  else
    if j.status not in ('open', 'taken') then return public.desk_job_no(me, j); end if;
    if not (me.may_edit_others or (j.status = 'open' and j.created_by = me.id)) then
      return public.desk_job_no(me, j) || jsonb_build_object('why', case when j.status = 'open' then 'nodrop' else 'nottheirs' end);
    end if;
  end if;

  if v_note is null and (p_what in ('done', 'back', 'redo', 'drop') or (p_what = 'give' and j.status = 'taken')) then
    return jsonb_build_object('ok', false, 'why', case when p_what = 'done' then 'noresult' else 'noreason' end);
  end if;
  if p_what = 'give' then
    if v_to is null or not exists (select 1 from public.desk_people where id = v_to and active) then
      return jsonb_build_object('ok', false, 'why', 'nobody');
    end if;
    if v_to = j.holder then return jsonb_build_object('ok', false, 'why', 'same'); end if;
  end if;

  update public.desk_jobs set
    status     = case p_what when 'done' then case when needs_check then 'check' else 'done' end
                             when 'back' then 'open' when 'give' then 'taken'
                             when 'ok' then 'done' when 'redo' then 'taken' else 'dropped' end,
    holder     = case p_what when 'back' then null when 'give' then v_to else holder end,
    taken_at   = case p_what when 'back' then null when 'give' then now() else taken_at end,
    result     = case p_what when 'done' then v_note when 'drop' then v_note else result end,
    done_at    = case when p_what in ('done', 'drop') then now() when p_what = 'redo' then null else done_at end,
    done_by    = case when p_what in ('done', 'drop') then me.id when p_what = 'redo' then null else done_by end,
    checked_by = case when p_what = 'ok' then me.id else checked_by end
  where id = p_id returning * into j;

  insert into public.desk_job_log (job, person, what, note, other)
  values (p_id, me.id, p_what, v_note, case when p_what = 'give' then v_to end);
  perform public.desk_note(p_token, 'job-' || p_what, 'job', p_id::text,
    jsonb_strip_nulls(jsonb_build_object('title', j.title, 'note', v_note, 'to', case when p_what = 'give' then v_to end)));
  return jsonb_build_object('ok', true, 'job', public.desk_job_json(j));
end;
$$;

create or replace function public.desk_job_story(p_token uuid, p_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  return jsonb_build_object('ok', true, 'log', coalesce((
    select jsonb_agg(jsonb_build_object('what', l.what, 'note', l.note, 'at', l.at,
                       'who', public.desk_name(l.person), 'to', public.desk_name(l.other)) order by l.at desc, l.id desc)
      from public.desk_job_log l where l.job = p_id), '[]'::jsonb));
end;
$$;

create or replace function public.desk_rule_set(p_token uuid, p_on boolean, p_hours int)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_manage_people then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if p_hours is null or p_hours not between 1 and 60 then return jsonb_build_object('ok', false, 'why', 'hours'); end if;
  update public.desk_rules set return_on = coalesce(p_on, false), return_hours = p_hours,
                               updated_by = me.id, updated_at = now()
   where only_row;   -- Supabase's API refuses an UPDATE without a WHERE
  perform public.desk_note(p_token, 'rule-set', 'rule', 'return', jsonb_build_object('on', p_on, 'hours', p_hours));
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. THE SAME LOCK FOR CLIENTS AND OWNERS' REQUESTS
-- -----------------------------------------------------------------------------
-- Taking is only ever taking something FREE. Moving a colleague's client is a
-- different act with its own function (desk_lead_assign), and that is logged.
create or replace function public.desk_lead_take(p_token uuid, p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_now text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select assigned_to into v_now from public.enquiries where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if coalesce(btrim(v_now), '') <> '' then
    if lower(btrim(v_now)) = lower(btrim(public.desk_label(me))) then
      return jsonb_build_object('ok', true);
    end if;
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;
  update public.enquiries
     set assigned_to = public.desk_label(me),
         status      = case when status = 'new' then 'working' else status end,
         handled_at  = now()
   where id = p_id;
  perform public.desk_note(p_token, 'lead-take', 'enquiry', p_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end;
$$;

-- The other writers read the row and then update it. Their rules are right;
-- only the lock was missing, so that is all this adds to each of them.
do $$
declare f regprocedure; d text; n text;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('desk_lead_log', 'desk_lead_next', 'desk_lead_assign',
                         'desk_lead_move', 'desk_lead_visit', 'desk_request_decide')
  loop
    d := pg_get_functiondef(f);
    n := regexp_replace(d, '(from public\.(?:enquiries|requests) where id = p_id);', '\1 for update;', 'g');
    if n <> d then execute n; end if;
  end loop;

  -- "Add as new anyway" let a consultant write a colleague's client down a
  -- second time, under their own name. It now works only for a client that is
  -- theirs or nobody's, and for whoever may edit other people's work.
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname = 'desk_lead_new' loop
    d := pg_get_functiondef(f);
    n := replace(replace(d,
           'if not coalesce(p_force, false) and length(v_tail) >= 9 then', 'if length(v_tail) >= 9 then'),
           E'if found then\n      return jsonb_build_object(''ok'', false, ''why'', ''exists''',
           E'if found and (not coalesce(p_force, false) or not public.desk_touch(me, v_dup.assigned_to)) then\n      return jsonb_build_object(''ok'', false, ''why'', ''exists''');
    if n <> d then execute n; end if;
  end loop;
end $$;


-- -----------------------------------------------------------------------------
-- 5. GRANTS
-- -----------------------------------------------------------------------------
revoke all on function public.desk_name(text) from public, anon, authenticated;
revoke all on function public.desk_job_json(public.desk_jobs) from public, anon, authenticated;
revoke all on function public.desk_my_next(public.desk_people) from public, anon, authenticated;
revoke all on function public.desk_job_no(public.desk_people, public.desk_jobs) from public, anon, authenticated;
revoke all on function public.work_hours(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.desk_sweep() from public, anon, authenticated;

revoke all on function public.desk_jobs(uuid) from public, anon, authenticated;
revoke all on function public.desk_job_add(uuid, text, text, text, text, int, timestamptz, text, boolean) from public, anon, authenticated;
revoke all on function public.desk_job_take(uuid, bigint) from public, anon, authenticated;
revoke all on function public.desk_job_do(uuid, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.desk_job_story(uuid, bigint) from public, anon, authenticated;
revoke all on function public.desk_rule_set(uuid, boolean, int) from public, anon, authenticated;
revoke all on function public.desk_whose_job(uuid, text, text) from public, anon, authenticated;
revoke all on function public.desk_lead_take(uuid, bigint) from public, anon, authenticated;

grant execute on function public.desk_jobs(uuid) to anon;
grant execute on function public.desk_job_add(uuid, text, text, text, text, int, timestamptz, text, boolean) to anon;
grant execute on function public.desk_job_take(uuid, bigint) to anon;
grant execute on function public.desk_job_do(uuid, bigint, text, text, text) to anon;
grant execute on function public.desk_job_story(uuid, bigint) to anon;
grant execute on function public.desk_rule_set(uuid, boolean, int) to anon;
grant execute on function public.desk_whose_job(uuid, text, text) to anon;
grant execute on function public.desk_lead_take(uuid, bigint) to anon, authenticated;

commit;
