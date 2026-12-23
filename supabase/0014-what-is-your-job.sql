-- =============================================================================
-- 0014 -- WHAT IS YOUR JOB, AND NEVER THE SAME ADVERTISEMENT TWICE
-- =============================================================================
-- Ammar, 23 December 2026:
--
--   "you have to ask them when they first sign in, what's their main job. So
--    when you gather all the information, you can build what each one of them
--    should do. ... another one can do the same assignment. It can be for a
--    different department or a different advertisement, but can't be the same
--    advertisement. So we don't do a double of each advertisement."
--
-- So:
--   * desk_people learns each person's main job, the others they help with,
--     and anything they add in their own words. Asked once, at first sign-in.
--   * A job about a unit has a KIND (photos, details, confirm, price, ...).
--     Two people may both be taking photos -- never of the same unit. The same
--     kind on the same unit is refused while somebody holds it, and for a
--     while after it was done, with who did it and when.
--   * desk_work() builds a person's list from their main job: the units that
--     need exactly what that person does, skipping any that somebody has.
--   * A unit that is already in the inventory cannot be added a second time.
--
-- What a person answers here never gives them a permission. Those are the
-- owner's switches (0007), and stay so.
--
-- Run after 0013, once, in the Supabase SQL editor. Safe to run again.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. WHO DOES WHAT
-- -----------------------------------------------------------------------------
alter table public.desk_people add column if not exists main_job  text;
alter table public.desk_people add column if not exists also_jobs text[] not null default '{}';
alter table public.desk_people add column if not exists job_note  text;
alter table public.desk_people add column if not exists job_at    timestamptz;

-- The jobs a brokerage this size has. The words are in assets/js/jobs.js.
create or replace function public.desk_main_jobs()
returns text[] language sql immutable as $$
  select array['sales', 'rent', 'owners', 'photos', 'ads', 'social', 'desk', 'contracts', 'manage'];
$$;

-- What each main job does TO AN ADVERTISEMENT, most important first. Clients
-- are not here: they already have one owner each (0011, 0013).
create or replace function public.desk_kinds_for(p_main text)
returns text[] language sql immutable as $$
  select case p_main
    when 'sales'     then array['confirm', 'price']
    when 'rent'      then array['confirm', 'price']
    when 'owners'    then array['confirm', 'price', 'details']
    when 'photos'    then array['photos', 'video']
    when 'ads'       then array['details', 'publish', 'confirm']
    when 'social'    then array['social', 'video']
    when 'desk'      then array['confirm']
    when 'contracts' then array['contract']
    when 'manage'    then array['confirm', 'details', 'photos']
    else array[]::text[] end;
$$;

-- How long a finished job on an advertisement stands before the same thing
-- may be done to it again.
create or replace function public.desk_repeat_days(p_kind text)
returns int language sql immutable as $$
  select case p_kind when 'confirm' then 14 when 'social' then 14 when 'price' then 30
                     when 'details' then 30 when 'publish' then 60 when 'contract' then 60
                     else 180 end;
$$;


-- -----------------------------------------------------------------------------
-- 2. A JOB HAS A KIND
-- -----------------------------------------------------------------------------
alter table public.desk_jobs add column if not exists kind text;
alter table public.desk_jobs drop constraint if exists desk_jobs_kind;
alter table public.desk_jobs add constraint desk_jobs_kind check (
  kind is null or (kind in ('confirm', 'price', 'details', 'photos', 'video', 'publish', 'social', 'contract')
                   and about_kind = 'unit'));
-- One live job of a kind per advertisement, whatever its title says.
create unique index if not exists desk_jobs_one_per_ad
  on public.desk_jobs (about_ref, kind)
  where kind is not null and status in ('open', 'taken', 'check');
create index if not exists desk_jobs_done_ad on public.desk_jobs (about_ref, kind, done_at)
  where kind is not null and status = 'done';

create or replace function public.desk_job_json(j public.desk_jobs)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', j.id, 'title', j.title, 'detail', j.detail, 'kind', j.kind,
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

-- The job that already covers this advertisement: live, or done recently.
create or replace function public.desk_job_on_ad(p_kind text, p_ref text)
returns public.desk_jobs
language sql stable security definer set search_path = public as $$
  select j.* from public.desk_jobs j
   where j.kind = p_kind and j.about_ref = p_ref
     and (j.status in ('open', 'taken', 'check')
          or (j.status = 'done' and j.done_at > now() - make_interval(days => public.desk_repeat_days(p_kind))))
   order by (j.status = 'done'), j.id desc limit 1;
$$;


-- -----------------------------------------------------------------------------
-- 3. THE WORK EACH PERSON SHOULD DO
-- -----------------------------------------------------------------------------
-- The advertisements that need one kind of work and that nobody is covering.
-- My own units first, then the newest.
create or replace function public.desk_ads_for(me public.desk_people, p_kind text, p_limit int, p_skip text default null)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x.o order by x.mine desc, x.added desc, x.code desc), '[]'::jsonb) from (
    select u.code, coalesce(u.data->>'added', '') as added,
           lower(btrim(coalesce(u.agent, ''))) = lower(btrim(public.desk_label(me))) as mine,
           jsonb_build_object('kind', p_kind, 'code', u.code, 'agent', u.agent,
             'ar', u.data->>'title_ar', 'en', u.data->>'title_en',
             'pref', u.data->>'pref', 'img', u.data->'imgs'->>0,
             'nimg', jsonb_array_length(coalesce(u.data->'imgs', '[]'::jsonb)),
             'since', coalesce(u.data->>'check', u.data->>'added'),
             'left', count(*) over ()) as o
      from public.units u
     where u.code::text is distinct from p_skip
       and case p_kind
         when 'confirm'  then u.status = 'live' and u.data ? 'check'
         when 'price'    then u.status = 'live' and not (u.data ? 'check')
                              and coalesce(u.data->>'added', '9999') < to_char(now() - interval '90 days', 'YYYY-MM-DD')
         when 'details'  then u.status in ('draft', 'review', 'live') and public.unit_missing(u.data) <> '[]'::jsonb
         when 'photos'   then u.status in ('draft', 'review', 'live') and not (u.data ? 'check')
                              and jsonb_array_length(coalesce(u.data->'imgs', '[]'::jsonb)) < 8
         when 'video'    then u.status = 'live' and not (u.data ? 'check') and coalesce(u.data->>'tier', '') <> ''
         when 'publish'  then u.status = 'live' and coalesce(u.source, '') <> 'pf-import'
                              and not exists (select 1 from public.unit_channels c where c.code = u.code and c.state = 'live')
         when 'social'   then u.status = 'live' and not (u.data ? 'check')
                              and jsonb_array_length(coalesce(u.data->'imgs', '[]'::jsonb)) >= 5
                              and coalesce(u.data->>'added', '') > to_char(now() - interval '45 days', 'YYYY-MM-DD')
         when 'contract' then u.status = 'reserved'
         else false end
       -- a salesperson confirms and prices their own units, and nobody else's
       and (coalesce(me.main_job, '') not in ('sales', 'rent') or p_kind not in ('confirm', 'price')
            or lower(btrim(coalesce(u.agent, ''))) = lower(btrim(public.desk_label(me))))
       and not exists (
         select 1 from public.desk_jobs j where j.kind = p_kind and j.about_ref = u.code::text
            and (j.status in ('open', 'taken', 'check')
                 or (j.status = 'done' and j.done_at > now() - make_interval(days => public.desk_repeat_days(p_kind)))))
     order by 3 desc, 2 desc, 1 desc
     limit p_limit) x;
$$;

-- "Your job is this." In order: the job I already hold, the client I promised
-- to call, an open job of my own kind, a client nobody has (for those who
-- talk to clients), the next advertisement that needs what I do, and last any
-- open job at all.
create or replace function public.desk_my_next(me public.desk_people)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j public.desk_jobs; e public.enquiries; k text; a jsonb;
begin
  select * into j from public.desk_jobs
   where holder = me.id and status = 'taken'
   order by due_at nulls last, priority, taken_at limit 1;
  if found then
    return jsonb_build_object('kind', 'job', 'mine', true, 'id', j.id, 'title', j.title, 'due_at', j.due_at,
                              'work', j.kind, 'ref', j.about_ref);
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
   where status = 'open' and kind = any(public.desk_kinds_for(me.main_job))
   order by priority, due_at nulls last, created_at limit 1;
  if found then
    return jsonb_build_object('kind', 'job', 'mine', false, 'id', j.id, 'title', j.title, 'due_at', j.due_at,
                              'work', j.kind, 'ref', j.about_ref);
  end if;

  if coalesce(me.main_job, 'sales') in ('sales', 'rent', 'desk', 'manage') then
    select * into e from public.enquiries
     where coalesce(btrim(assigned_to), '') = '' and status = 'new'
     order by created_at limit 1;
    if found then
      return jsonb_build_object('kind', 'client', 'mine', false, 'id', e.id, 'title', e.name, 'due_at', null);
    end if;
  end if;

  foreach k in array public.desk_kinds_for(me.main_job) loop
    a := public.desk_ads_for(me, k, 1);
    if jsonb_array_length(a) > 0 then
      return jsonb_build_object('kind', 'ad', 'mine', false, 'id', a->0->>'code', 'work', k,
                                'ref', a->0->>'code', 'title', coalesce(a->0->>'ar', a->0->>'en'));
    end if;
  end loop;

  select * into j from public.desk_jobs
   where status = 'open' order by priority, due_at nulls last, created_at limit 1;
  if found then
    return jsonb_build_object('kind', 'job', 'mine', false, 'id', j.id, 'title', j.title, 'due_at', j.due_at,
                              'work', j.kind, 'ref', j.about_ref);
  end if;
  return null;
end;
$$;

-- A refusal about an advertisement also carries another advertisement that
-- needs the same thing: the same work is welcome, just not on this one.
create or replace function public.desk_job_no(me public.desk_people, j public.desk_jobs)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ok', false,
    'why', case j.status when 'done' then 'done' when 'check' then 'done'
                         when 'dropped' then 'dropped' when 'open' then 'free'
                         else 'nottheirs' end,
    'job', public.desk_job_json(j),
    'other', case when j.kind is not null then public.desk_ads_for(me, j.kind, 1, j.about_ref)->0 end,
    'yours', public.desk_my_next(me));
$$;

-- The answer to "what is your main job". A person answers for themselves;
-- whoever manages people may answer for anybody.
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

create or replace function public.desk_jobs(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; r public.desk_rules; v_kinds text[]; k text; a text; v_work jsonb := '[]'::jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform public.desk_sweep();
  select * into r from public.desk_rules limit 1;

  -- my main job first, then what I said I also help with
  v_kinds := public.desk_kinds_for(me.main_job);
  foreach a in array me.also_jobs loop
    foreach k in array public.desk_kinds_for(a) loop
      if not (k = any(v_kinds)) then v_kinds := v_kinds || k; end if;
    end loop;
  end loop;
  foreach k in array v_kinds loop
    v_work := v_work || jsonb_build_array(jsonb_build_object('kind', k, 'ads', public.desk_ads_for(me, k, 12)));
  end loop;

  return jsonb_build_object(
    'ok', true, 'me', me.id, 'role', me.role,
    'my_job', jsonb_build_object('main', me.main_job, 'also', to_jsonb(me.also_jobs), 'note', me.job_note, 'at', me.job_at),
    'may', jsonb_build_object('give', me.may_edit_others, 'rules', me.may_manage_people),
    'yours', public.desk_my_next(me),
    'work', v_work,
    'rules', jsonb_build_object('return_on', r.return_on, 'return_hours', r.return_hours),
    'jobs', coalesce((
      select jsonb_agg(public.desk_job_json(j) order by j.priority, j.due_at nulls last, j.created_at)
        from public.desk_jobs j
       where j.status in ('open', 'taken', 'check')
          or (j.status in ('done', 'dropped') and coalesce(j.done_at, j.created_at) > now() - interval '14 days')), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(public.desk_name(p.id) || jsonb_build_object(
               'main', p.main_job, 'also', to_jsonb(p.also_jobs),
               'note', case when me.may_manage_people then p.job_note end,
               'holds', (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken'),
               'late',  (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken' and j.due_at < now()),
               'week',  (select count(*) from public.desk_jobs j where j.done_by = p.id and j.status in ('done', 'check')
                                                                   and j.done_at > now() - interval '7 days'),
               'clients', (select count(*) from public.enquiries e
                            where lower(btrim(e.assigned_to)) = lower(btrim(public.desk_label(p)))
                              and e.status in ('new', 'working', 'viewing', 'offer')))
             order by p.name_ar)
        from public.desk_people p where p.active), '[]'::jsonb),
    'now', now());
end;
$$;


-- -----------------------------------------------------------------------------
-- 4. ADDING, CLAIMING, FINISHING
-- -----------------------------------------------------------------------------
drop function if exists public.desk_job_add(uuid, text, text, text, text, int, timestamptz, text, boolean);
create or replace function public.desk_job_add(
  p_token uuid, p_title text, p_detail text default null,
  p_about_kind text default null, p_about_ref text default null,
  p_priority int default 2, p_due timestamptz default null,
  p_person text default null, p_check boolean default false, p_kind text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; j public.desk_jobs; v_to text; v_kind text := nullif(btrim(coalesce(p_kind, '')), '');
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if length(btrim(coalesce(p_title, ''))) < 3 or length(btrim(p_title)) > 160 then
    return jsonb_build_object('ok', false, 'why', 'title');
  end if;
  if p_about_kind is not null and (p_about_kind not in ('unit', 'client') or coalesce(p_about_ref, '') !~ '^\d{1,18}$') then
    return jsonb_build_object('ok', false, 'why', 'about');
  end if;
  if v_kind is not null and (p_about_kind is distinct from 'unit' or
     v_kind not in ('confirm', 'price', 'details', 'photos', 'video', 'publish', 'social', 'contract')) then
    return jsonb_build_object('ok', false, 'why', 'needunit');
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

  if v_kind is not null then
    -- Two people asking for the same work on the same advertisement queue up
    -- here, and the second one reads what the first one wrote.
    perform pg_advisory_xact_lock(hashtext('desk-ad'), hashtext(v_kind || ':' || p_about_ref));
    j := public.desk_job_on_ad(v_kind, p_about_ref);
    if j.id is not null then
      return public.desk_job_no(me, j) || case when j.status = 'open' then jsonb_build_object('why', 'exists') else '{}'::jsonb end;
    end if;
  end if;

  begin
    insert into public.desk_jobs (title, detail, about_kind, about_ref, kind, priority, due_at,
                                  status, holder, taken_at, needs_check, created_by)
    values (btrim(p_title), nullif(left(btrim(coalesce(p_detail, '')), 2000), ''), p_about_kind,
            case when p_about_kind is not null then p_about_ref end, v_kind,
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

-- "I will take the photos of this one." One press: if the job is written and
-- free, it is taken; if it is not written, it is written and taken; if
-- anybody has it or has just done it, no.
create or replace function public.desk_job_claim(p_token uuid, p_kind text, p_code bigint, p_title text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; j public.desk_jobs;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_kind is null or p_code is null then return jsonb_build_object('ok', false, 'why', 'needunit'); end if;
  perform pg_advisory_xact_lock(hashtext('desk-ad'), hashtext(p_kind || ':' || p_code::text));
  j := public.desk_job_on_ad(p_kind, p_code::text);
  if j.id is not null then return public.desk_job_take(p_token, j.id); end if;
  return public.desk_job_add(p_token, p_title, null, 'unit', p_code::text, 2, null, me.id, false, p_kind);
end;
$$;

-- "Is it still available?" is the one job whose answer changes the advert
-- itself. Whoever holds the job has just spoken to the owner, so the answer
-- is written straight onto the unit -- and into its history, with the name.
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


-- -----------------------------------------------------------------------------
-- 5. NOT THE SAME ADVERTISEMENT TWICE IN THE INVENTORY
-- -----------------------------------------------------------------------------
-- Is this unit already here? Yes, if a unit still on the market has
--   * the same owner's phone, purpose, type and area, or
--   * the same purpose, type, group, building, area, rooms, floor and price
--     -- with a building or a floor to go by, because Madinaty is full of
--     flats that agree on everything else and are different flats.
create or replace function public.desk_unit_twin(p_data jsonb, p_priv jsonb)
returns jsonb
language sql stable security definer set search_path = public as $$
  with n as (select
      right(regexp_replace(coalesce(p_priv->>'owner_phone', ''), '\D', '', 'g'), 9) as tel,
      coalesce(public.unit_num(p_data->>'price'), public.unit_num(p_data->'installment'->>'total'),
               public.unit_num(p_data->'installment'->>'down'), public.unit_num(p_data->'rent'->>'monthly'), 0) as pr)
  select jsonb_build_object('code', u.code, 'ar', u.data->>'title_ar', 'en', u.data->>'title_en', 'agent', u.agent,
                            'by', case when length(n.tel) = 9 and right(regexp_replace(coalesce(v.owner_phone, ''), '\D', '', 'g'), 9) = n.tel
                                       then 'owner' else 'same' end)
    from n, public.units u left join public.unit_private v on v.code = u.code
   where u.status in ('draft', 'review', 'live', 'reserved')
     and coalesce(u.data->>'purpose', '') = coalesce(p_data->>'purpose', '')
     and coalesce(u.data->>'type', '') = coalesce(p_data->>'type', '')
     and public.unit_num(u.data->>'area') = public.unit_num(p_data->>'area')
     and ((length(n.tel) = 9 and n.tel in (right(regexp_replace(coalesce(v.owner_phone, ''), '\D', '', 'g'), 9),
                                           right(regexp_replace(coalesce(v.owner_phone2, ''), '\D', '', 'g'), 9)))
       or (coalesce(nullif(btrim(p_data->>'sub'), ''), nullif(btrim(p_data->>'floor'), '')) is not null
           and n.pr > 0
           and coalesce(u.data->>'phase', '') = coalesce(p_data->>'phase', '')
           and lower(btrim(coalesce(u.data->>'sub', ''))) = lower(btrim(coalesce(p_data->>'sub', '')))
           and coalesce(u.data->>'floor', '') = coalesce(p_data->>'floor', '')
           and coalesce(u.data->>'beds', '') = coalesce(p_data->>'beds', '')
           and n.pr = coalesce(public.unit_num(u.data->>'price'), public.unit_num(u.data->'installment'->>'total'),
                               public.unit_num(u.data->'installment'->>'down'), public.unit_num(u.data->'rent'->>'monthly'), 0)))
   order by u.code limit 1;
$$;

-- Asked by the page before saving, and by the database whatever the page did.
do $$
declare f regprocedure; d text; n text;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname = 'desk_unit_save' loop
    d := replace(pg_get_functiondef(f), E'\r', '');   -- pasted from Windows
    if position('desk_unit_twin' in d) = 0 then
      n := replace(d, E'  if p_code is null then\n    ag := coalesce(',
        E'  if p_code is null then\n    pch := public.desk_unit_twin(d, p_priv);\n    if pch is not null then\n      return jsonb_build_object(''ok'', false, ''why'', ''twin'', ''twin'', pch);\n    end if;\n    ag := coalesce(');
      if n = d then raise exception 'desk_unit_save did not take the patch'; end if;
      execute n;
    end if;
  end loop;
end $$;


-- -----------------------------------------------------------------------------
-- 6. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
revoke all on function public.desk_main_jobs() from public, anon, authenticated;
revoke all on function public.desk_kinds_for(text) from public, anon, authenticated;
revoke all on function public.desk_repeat_days(text) from public, anon, authenticated;
revoke all on function public.desk_job_on_ad(text, text) from public, anon, authenticated;
revoke all on function public.desk_ads_for(public.desk_people, text, int, text) from public, anon, authenticated;
revoke all on function public.desk_unit_twin(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.desk_job_json(public.desk_jobs) from public, anon, authenticated;
revoke all on function public.desk_my_next(public.desk_people) from public, anon, authenticated;
revoke all on function public.desk_job_no(public.desk_people, public.desk_jobs) from public, anon, authenticated;
revoke all on function public.desk_my_job_set(uuid, text, text[], text, text) from public, anon, authenticated;
revoke all on function public.desk_jobs(uuid) from public, anon, authenticated;
revoke all on function public.desk_job_add(uuid, text, text, text, text, int, timestamptz, text, boolean, text) from public, anon, authenticated;
revoke all on function public.desk_job_claim(uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.desk_job_answer(uuid, bigint, boolean, text) from public, anon, authenticated;

grant execute on function public.desk_my_job_set(uuid, text, text[], text, text) to anon;
grant execute on function public.desk_jobs(uuid) to anon;
grant execute on function public.desk_job_add(uuid, text, text, text, text, int, timestamptz, text, boolean, text) to anon;
grant execute on function public.desk_job_claim(uuid, text, bigint, text) to anon;
grant execute on function public.desk_job_answer(uuid, bigint, boolean, text) to anon;

commit;
