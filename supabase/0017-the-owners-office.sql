-- =============================================================================
-- 0017 -- THE OWNER'S OFFICE, APPOINTMENTS, AND A CALL
-- =============================================================================
-- Ammar, 23 December:
--   "I don't want each member of the team to have the owner page."
--   "لما ادوس على اليوم ... اكتب عنوان مقابلة عميل ... وبعدين تفاصيل ...
--    نتأكد ان الحاجات هتوصل له"
--   "عايز نسختين من الصفحه دي. نسخه ما اقدرش اغير حاجه ... ونسخه المالك:
--    حاضر من الساعه كذا للساعه كذا، اغير مسؤول عن ايه، احذفه، اضيف حد تاني"
--   "ما فيش حاجه اسمها ان هو يغير لنفسه هو يعمل ايه النهارده"
--   "نفتح فيديو كول على نسخة الفريق"
--
--   1. The owner's functions answer the owner only, whatever the page says.
--   2. People: the owner adds, changes and removes. Nobody else.
--   3. A person's own answer about their job is a proposal. The owner confirms.
--   4. Everybody may do only their own kind of work on an advertisement.
--   5. Appointments: written on a day, for a person, and seen to arrive.
--   6. Calls inside the team version, and a private link for a client.
-- Safe to run again.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. THE OWNER, AND ONLY THE OWNER
-- -----------------------------------------------------------------------------
create or replace function public.desk_is_owner(p_token uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public.desk_who(p_token)).role = 'owner', false);
$$;
revoke all on function public.desk_is_owner(uuid) from public, anon, authenticated;

-- Until now these asked "may you see everybody's work" or "may you manage
-- people", two switches that could be given to somebody else. The hours, the
-- log, the numbers, the rules and the people are the owner's, full stop. Only
-- the question at the top of each function changes, nothing else in it.
do $$
declare f regprocedure; v text; n text;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_live', 'desk_hours', 'desk_days', 'desk_log', 'desk_roster', 'desk_overview',
                              'desk_set_role', 'desk_set_right') loop
    v := pg_get_functiondef(f);
    n := replace(replace(v, 'public.desk_may(p_token, ''see_all'')', 'public.desk_is_owner(p_token)'),
                 'public.desk_may(p_token, ''manage_people'')', 'public.desk_is_owner(p_token)');
    if position('desk_is_owner' in n) = 0 then raise exception 'the question was not found in %', f; end if;
    if n <> v then execute n; end if;
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_day_code', 'desk_day_get', 'desk_day_in', 'desk_day_board', 'desk_day_line',
                              'desk_day_verdict', 'desk_day_rules', 'desk_rule_set', 'desk_jobs') loop
    v := pg_get_functiondef(f);
    n := replace(replace(replace(v, '(me.may_see_all or me.may_manage_people)', '(me.role = ''owner'')'),
                         'me.may_see_all or me.may_manage_people', '(me.role = ''owner'')'),
                 'me.may_manage_people', '(me.role = ''owner'')');
    if f::text ~ 'desk_day_(board|line)' then n := replace(n, 'me.may_see_all', '(me.role = ''owner'')'); end if;
    if position('me.role = ''owner''' in n) = 0 then raise exception 'the question was not found in %', f; end if;
    if n <> v then execute n; end if;
  end loop;
end $$;

-- A manager who can see everybody's clients needs a second password. It must
-- not be the owner's own, or every manager could sign in as the owner. So
-- there is a third one, 'lead', for them. Until it is set nothing changes.
alter table public.site_secret drop constraint if exists site_secret_kind_check;
alter table public.site_secret add constraint site_secret_kind_check check (kind in ('site', 'owner', 'lead'));
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_in(text,text,text)'::regprocedure);
  n := replace(v, 'public.secret_ok(''owner'', p_owner)',
    'public.secret_ok(case when v.role <> ''owner'' and exists (select 1 from public.site_secret where kind = ''lead'') then ''lead'' else ''owner'' end, p_owner)');
  if n = v and position('''lead''' in v) = 0 then raise exception 'desk_in was not changed'; end if;
  if n <> v then execute n; end if;
end $$;
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.set_site_secret(text,text)'::regprocedure);
  n := replace(v, '(''site'', ''owner'')', '(''site'', ''owner'', ''lead'')');
  if n <> v then execute n; end if;
end $$;


-- -----------------------------------------------------------------------------
-- 2. WHO IS HERE, FROM WHEN TO WHEN
-- -----------------------------------------------------------------------------
alter table public.desk_people add column if not exists seen_at timestamptz;
alter table public.desk_people add column if not exists left_on date;          -- the day they left the office for good
alter table public.desk_day    add column if not exists seen_at timestamptz;   -- the last time the team version was open that day

-- What the person said their job is, until the owner says yes.
alter table public.desk_people add column if not exists ask_job  text;
alter table public.desk_people add column if not exists ask_also text[] not null default '{}';
alter table public.desk_people add column if not exists ask_at   timestamptz;

-- The names on the sign-in page. They were already public (people.js); now a
-- person the owner adds appears by himself, and one who left disappears.
create or replace function public.desk_names()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'ar', name_ar, 'en', name_en, 'agent', agent_name,
           'role', role, 'boss', may_see_all or may_manage_people) order by name_ar), '[]'::jsonb)
    from public.desk_people where active;
$$;

-- The team page. Everybody: who does what, and who is here now. The owner:
-- also from when to when, what they hold, and what they asked for.
create or replace function public.desk_team(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; own boolean;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  own := me.role = 'owner';
  return jsonb_build_object('ok', true, 'me', me.id, 'owner', own, 'now', now(), 'day', public.cairo_day(),
    'rows', coalesce((select jsonb_agg(
        public.desk_name(p.id) || jsonb_build_object(
          'role', p.role, 'main', p.main_job, 'also', to_jsonb(p.also_jobs),
          'here', coalesce(p.seen_at > now() - interval '15 minutes', false))
        || case when not own then '{}'::jsonb else jsonb_build_object(
          'agent', p.agent_name, 'note', p.job_note, 'ask', p.ask_job, 'ask_also', to_jsonb(p.ask_also), 'ask_at', p.ask_at,
          'seen', p.seen_at, 'from', d.came_at, 'to', coalesce(d.left_at, d.seen_at), 'left', d.left_at is not null,
          'done', (public.desk_done_on(p.id, public.cairo_day())->>'n')::int,
          'holds', (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken'),
          'late', (select count(*) from public.desk_jobs j where j.holder = p.id and j.status = 'taken' and j.due_at < now()),
          'clients', (select count(*) from public.enquiries e where lower(btrim(e.assigned_to)) = lower(btrim(public.desk_label(p)))
                        and e.status in ('new', 'working', 'viewing', 'offer')),
          'units', (select count(*) from public.units u where lower(btrim(u.agent)) = lower(btrim(p.agent_name))),
          'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'from', x.came_at, 'to', coalesce(x.left_at, x.seen_at),
                     'done', (x.done->>'n')::int) order by x.day desc)
                     from (select * from public.desk_day y where y.person = p.id order by y.day desc limit 14) x), '[]'::jsonb)) end
        order by case p.role when 'owner' then 0 when 'manager' then 1 when 'lead' then 2 else 3 end, p.name_ar)
      from public.desk_people p left join public.desk_day d on d.person = p.id and d.day = public.cairo_day()
     where p.active), '[]'::jsonb),
    'left', case when own then coalesce((select jsonb_agg(public.desk_name(p.id) || jsonb_build_object('on', p.left_on, 'main', p.main_job)
       order by p.left_on desc nulls last) from public.desk_people p where not p.active), '[]'::jsonb) end);
end;
$$;

-- Add somebody (p_person null) or change somebody. The owner only.
create or replace function public.desk_person_save(p_token uuid, p_person text, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; o public.desk_people; r record; v_id text; v_label text; n int := 1;
  v_ar text := nullif(left(regexp_replace(btrim(coalesce(p->>'ar', '')), '\s+', ' ', 'g'), 80), '');
  v_en text := nullif(left(regexp_replace(btrim(coalesce(p->>'en', '')), '\s+', ' ', 'g'), 80), '');
  v_main text := nullif(p->>'main', ''); v_role text := nullif(p->>'role', '');
  v_also text[] := coalesce((select array_agg(distinct x) from jsonb_array_elements_text(case when jsonb_typeof(p->'also') = 'array' then p->'also' else '[]'::jsonb end) x
                              where x = any(public.desk_main_jobs()) and x is distinct from nullif(p->>'main', '')), '{}');
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if v_main is not null and not (v_main = any(public.desk_main_jobs())) then return jsonb_build_object('ok', false, 'why', 'nomain'); end if;
  if v_role is not null and v_role not in ('owner', 'manager', 'lead', 'agent') then return jsonb_build_object('ok', false, 'why', 'badrole'); end if;

  if p_person is null then
    if length(coalesce(v_ar, v_en, '')) < 3 then return jsonb_build_object('ok', false, 'why', 'noname'); end if;
    v_ar := coalesce(v_ar, v_en); v_en := coalesce(v_en, v_ar);
    v_label := v_en;
    -- two people with one name would share one pile of clients
    if exists (select 1 from public.desk_people x where lower(btrim(x.name_ar)) = lower(v_ar) or lower(btrim(x.name_en)) = lower(v_en)
                or lower(btrim(public.desk_label(x))) = lower(v_label)) then
      return jsonb_build_object('ok', false, 'why', 'samename');
    end if;
    v_id := left(regexp_replace(lower(split_part(v_en, ' ', 1)), '[^a-z]', '', 'g'), 20);
    if length(v_id) < 2 then v_id := 'p'; n := 2 + (select count(*) from public.desk_people); v_id := v_id || n; end if;
    while exists (select 1 from public.desk_people where id = v_id) loop
      n := n + 1; v_id := regexp_replace(v_id, '\d+$', '') || n;
    end loop;
    select * into r from public.rights_for(coalesce(v_role, 'agent'));
    insert into public.desk_people (id, name_ar, name_en, agent_name, role, may_see_all, may_edit_others, may_delete, may_export,
                                    may_manage_people, main_job, also_jobs, job_at)
    values (v_id, v_ar, v_en, v_label, coalesce(v_role, 'agent'), r.see_all, r.edit_others, r.del, r.exp, r.people, v_main, v_also,
            case when v_main is not null then now() end);
    perform public.desk_note(p_token, 'person-add', 'person', v_id, jsonb_build_object('name', v_ar, 'main', v_main, 'role', coalesce(v_role, 'agent')));
    return jsonb_build_object('ok', true, 'person', v_id);
  end if;

  select * into o from public.desk_people where id = lower(btrim(p_person)) for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  if o.id = me.id and v_role is not null and v_role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'notyourself'); end if;
  if (v_ar is not null or v_en is not null) and exists (select 1 from public.desk_people x where x.id <> o.id
        and (lower(btrim(x.name_ar)) = lower(coalesce(v_ar, o.name_ar)) or lower(btrim(x.name_en)) = lower(coalesce(v_en, o.name_en)))) then
    return jsonb_build_object('ok', false, 'why', 'samename');
  end if;
  v_label := public.desk_label(o);
  update public.desk_people set
    name_ar = coalesce(v_ar, name_ar), name_en = coalesce(v_en, name_en),
    main_job = case when p ? 'main' then coalesce(v_main, main_job) else main_job end,
    also_jobs = case when p ? 'also' then v_also else also_jobs end,
    job_at = case when p ? 'main' and v_main is distinct from main_job then now() else job_at end,
    ask_job = case when p ? 'main' then null else ask_job end,
    ask_also = case when p ? 'main' then '{}' else ask_also end,
    ask_at = case when p ? 'main' then null else ask_at end
  where id = o.id returning * into o;
  -- their clients follow the name they are filed under
  if public.desk_label(o) is distinct from v_label then
    update public.enquiries set assigned_to = public.desk_label(o) where lower(btrim(assigned_to)) = lower(btrim(v_label));
  end if;
  if v_role is not null and v_role <> o.role then
    select * into r from public.rights_for(v_role);
    update public.desk_people set role = v_role, may_see_all = r.see_all, may_edit_others = r.edit_others, may_delete = r.del,
           may_export = r.exp, may_manage_people = r.people, may_publish = v_role in ('owner', 'manager', 'lead') where id = o.id;
    perform public.desk_note(p_token, 'role-change', 'person', o.id, jsonb_build_object('role', v_role));
  end if;
  perform public.desk_note(p_token, 'person-edit', 'person', o.id, p - 'token');
  return jsonb_build_object('ok', true, 'person', o.id);
end;
$$;

-- Somebody leaves the office. Nothing they did is erased: they are switched
-- off, their sessions close now, and what they were holding goes to somebody
-- else or back to everybody.
create or replace function public.desk_person_remove(p_token uuid, p_person text, p_to text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; o public.desk_people; t public.desk_people; v_from text; v_jobs int; v_leads int; v_units int; v_events int;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  select * into o from public.desk_people where id = lower(btrim(coalesce(p_person, ''))) and active for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  if o.id = me.id then return jsonb_build_object('ok', false, 'why', 'notyourself'); end if;
  if nullif(btrim(coalesce(p_to, '')), '') is not null then
    select * into t from public.desk_people where id = lower(btrim(p_to)) and active and id <> o.id;
    if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  end if;
  v_from := public.desk_label(o);

  update public.desk_people set active = false, left_on = public.cairo_day(), ask_job = null, ask_at = null where id = o.id;
  update public.desk_sessions set signed_out_at = now(), ended_how = 'out' where person = o.id and signed_out_at is null;

  insert into public.desk_job_log (job, person, what, note, other)
    select j.id, me.id, case when t.id is null then 'back' else 'give' end, o.name_ar || ' ساب المكتب', t.id
      from public.desk_jobs j where j.holder = o.id and j.status = 'taken';
  update public.desk_jobs set status = case when t.id is null then 'open' else 'taken' end, holder = t.id,
         taken_at = case when t.id is null then null else now() end
   where holder = o.id and status = 'taken';
  get diagnostics v_jobs = row_count;

  insert into public.desk_actions (person, what, subject, ref, meta)
    select me.id, 'lead-assign', 'enquiry', e.id::text, jsonb_strip_nulls(jsonb_build_object('from', v_from, 'to', t.id))
      from public.enquiries e where lower(btrim(e.assigned_to)) = lower(btrim(v_from)) and e.status in ('new', 'working', 'viewing', 'offer');
  update public.enquiries set assigned_to = case when t.id is null then null else public.desk_label(t) end
   where lower(btrim(assigned_to)) = lower(btrim(v_from)) and status in ('new', 'working', 'viewing', 'offer');
  get diagnostics v_leads = row_count;

  update public.desk_events set person = coalesce(t.id, me.id), seen_at = null where person = o.id and state = 'planned';
  get diagnostics v_events = row_count;

  -- The advertisements move only to a named person: somebody has to answer for them.
  v_units := 0;
  if t.id is not null and nullif(btrim(t.agent_name), '') is not null and nullif(btrim(o.agent_name), '') is not null then
    insert into public.unit_history (code, person, what, changes)
      select u.code, me.id, 'edit', jsonb_build_object('agent', jsonb_build_array(u.agent, t.agent_name))
        from public.units u where lower(btrim(u.agent)) = lower(btrim(o.agent_name));
    update public.units set agent = t.agent_name, updated_at = now(), updated_by = me.id
     where lower(btrim(agent)) = lower(btrim(o.agent_name));
    get diagnostics v_units = row_count;
  end if;
  perform public.desk_note(p_token, 'person-remove', 'person', o.id, jsonb_strip_nulls(jsonb_build_object(
    'name', o.name_ar, 'to', t.id, 'jobs', v_jobs, 'clients', v_leads, 'units', v_units, 'events', v_events)));
  return jsonb_build_object('ok', true, 'jobs', v_jobs, 'clients', v_leads, 'units', v_units, 'events', v_events);
end;
$$;

create or replace function public.desk_person_back(p_token uuid, p_person text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  update public.desk_people set active = true, left_on = null where id = lower(btrim(coalesce(p_person, ''))) and not active;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  perform public.desk_note(p_token, 'person-back', 'person', lower(btrim(p_person)), null);
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 3. "WHAT IS YOUR JOB" IS A QUESTION, NOT A SWITCH
-- -----------------------------------------------------------------------------
-- The person says what they do; it waits for the owner. Until the owner says
-- yes they have clients, appointments and the inventory, and no list of
-- advertisements. The owner may answer for anybody, first or later.
create or replace function public.desk_my_job_set(
  p_token uuid, p_main text, p_also text[] default '{}', p_note text default null, p_person text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_who text; v_also text[];
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  v_who := coalesce(nullif(lower(btrim(coalesce(p_person, ''))), ''), me.id);
  if me.role <> 'owner' and v_who <> me.id then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if me.role <> 'owner' and me.main_job is not null then return jsonb_build_object('ok', false, 'why', 'setalready'); end if;
  if p_main is null or not (p_main = any(public.desk_main_jobs())) then return jsonb_build_object('ok', false, 'why', 'nomain'); end if;
  v_also := coalesce((select array_agg(distinct x) from unnest(coalesce(p_also, '{}')) x
                       where x = any(public.desk_main_jobs()) and x <> p_main), '{}');
  if me.role <> 'owner' then
    update public.desk_people set ask_job = p_main, ask_also = v_also, ask_at = now(),
           job_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = me.id;
    perform public.desk_note(p_token, 'job-ask', 'person', me.id, jsonb_build_object('main', p_main, 'also', v_also));
    return jsonb_build_object('ok', true, 'asked', true);
  end if;
  update public.desk_people set main_job = p_main, also_jobs = v_also, job_at = now(), ask_job = null, ask_also = '{}', ask_at = null,
         job_note = case when v_who = me.id then nullif(left(btrim(coalesce(p_note, '')), 500), '') else job_note end
   where id = v_who and active;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  perform public.desk_note(p_token, 'my-job', 'person', v_who, jsonb_build_object('main', p_main, 'also', v_also));
  return jsonb_build_object('ok', true);
end;
$$;

-- desk_jobs also says what this person asked for, so the page can say "waiting".
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_jobs(uuid)'::regprocedure);
  n := replace(v, '''note'', me.job_note, ''at'', me.job_at)', '''note'', me.job_note, ''at'', me.job_at, ''ask'', me.ask_job, ''ask_also'', to_jsonb(me.ask_also))');
  if n = v and position('me.ask_job' in v) = 0 then raise exception 'desk_jobs was not changed'; end if;
  if n <> v then execute n; end if;
end $$;


-- -----------------------------------------------------------------------------
-- 4. ONLY YOUR OWN KIND OF WORK
-- -----------------------------------------------------------------------------
create or replace function public.desk_kind_mine(me public.desk_people, p_kind text)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_kind is null or me.may_edit_others
      or p_kind = any(public.desk_kinds_for(me.main_job))
      or exists (select 1 from unnest(me.also_jobs) a where p_kind = any(public.desk_kinds_for(a)));
$$;
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_job_take(uuid,bigint)'::regprocedure);
  n := replace(v, 'if j.status <> ''open'' then return public.desk_job_no(me, j); end if;',
    'if j.status <> ''open'' then return public.desk_job_no(me, j); end if;' || chr(10) ||
    '  if not public.desk_kind_mine(me, j.kind) then return jsonb_build_object(''ok'', false, ''why'', case when me.main_job is null then ''waitjob'' else ''notyourkind'' end); end if;');
  if n = v and position('desk_kind_mine' in v) = 0 then raise exception 'desk_job_take was not changed'; end if;
  if n <> v then execute n; end if;
  v := pg_get_functiondef('public.desk_job_claim(uuid,text,bigint,text)'::regprocedure);
  n := replace(v, 'perform pg_advisory_xact_lock',
    'if not public.desk_kind_mine(me, p_kind) then return jsonb_build_object(''ok'', false, ''why'', case when me.main_job is null then ''waitjob'' else ''notyourkind'' end); end if;' || chr(10) ||
    '  perform pg_advisory_xact_lock');
  if n = v and position('desk_kind_mine' in v) = 0 then raise exception 'desk_job_claim was not changed'; end if;
  if n <> v and position('desk_kind_mine' in v) = 0 then execute n; end if;
end $$;


-- -----------------------------------------------------------------------------
-- 5. APPOINTMENTS
-- -----------------------------------------------------------------------------
create table if not exists public.desk_events (
  id          bigserial   primary key,
  key         uuid        not null default gen_random_uuid(),   -- the client's private link
  kind        text        not null default 'meet' check (kind in ('meet', 'visit', 'call', 'video', 'owner', 'office', 'other')),
  title       text        not null check (length(btrim(title)) between 2 and 160),
  detail      text,
  at          timestamptz not null,
  timed       boolean     not null default true,                -- false: that day, no hour
  mins        int         not null default 60 check (mins between 5 and 720),
  place       text,
  person      text        not null references public.desk_people(id),
  client      bigint      references public.enquiries(id) on delete set null,
  who_name    text,
  who_phone   text,
  unit        text,
  state       text        not null default 'planned' check (state in ('planned', 'done', 'cancelled')),
  result      text,
  -- did it reach them? each of these is written by the thing happening
  seen_at     timestamptz,     -- the colleague it is for has opened it
  told_at     timestamptz,     -- the message to the client was opened in WhatsApp
  opened_at   timestamptz,     -- the client opened the link
  answer      text             check (answer in ('yes', 'move')),
  answer_note text,
  answer_at   timestamptz,
  created_by  text        references public.desk_people(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists desk_events_key on public.desk_events (key);
create index if not exists desk_events_when on public.desk_events (at);
create index if not exists desk_events_person on public.desk_events (person, at);
alter table public.desk_events enable row level security;
revoke all on public.desk_events from anon, authenticated;

create or replace function public.desk_event_json(e public.desk_events)
returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(e) - 'person' - 'created_by' || jsonb_build_object('who', public.desk_name(e.person), 'by', public.desk_name(e.created_by));
$$;

create or replace function public.desk_events(p_token uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  return jsonb_build_object('ok', true, 'me', me.id, 'others', me.may_edit_others,
    'people', (select jsonb_agg(public.desk_name(id) order by name_ar) from public.desk_people where active and (me.may_edit_others or id = me.id)),
    'rows', coalesce((select jsonb_agg(public.desk_event_json(e) order by e.at) from public.desk_events e
      where e.at >= p_from and e.at < p_to and e.state <> 'cancelled'
        and (me.may_see_all or e.person = me.id or e.created_by = me.id)), '[]'::jsonb));
end;
$$;

create or replace function public.desk_event_save(p_token uuid, p_id bigint, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me public.desk_people; e public.desk_events; o public.desk_events; q public.enquiries; c record; r jsonb;
  v_who text := nullif(lower(btrim(coalesce(p->>'person', ''))), '');
  v_title text := left(btrim(coalesce(p->>'title', '')), 160);
  v_kind text := coalesce(nullif(p->>'kind', ''), 'meet');
  v_at timestamptz; v_mins int; v_client bigint; v_force boolean := coalesce((p->>'force')::boolean, false);
  v_name text := nullif(left(btrim(coalesce(p->>'name', '')), 120), '');
  v_phone text := nullif(left(btrim(translate(coalesce(p->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789')), 30), '');
  v_unit text := nullif(regexp_replace(translate(coalesce(p->>'unit', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g'), '');
  v_mine text; v_step text;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if length(v_title) < 2 then return jsonb_build_object('ok', false, 'why', 'title'); end if;
  if v_kind not in ('meet', 'visit', 'call', 'video', 'owner', 'office', 'other') then return jsonb_build_object('ok', false, 'why', 'badkind'); end if;
  begin v_at := (p->>'at')::timestamptz; exception when others then v_at := null; end;
  if v_at is null then return jsonb_build_object('ok', false, 'why', 'noday'); end if;
  if v_at > now() + interval '2 years' then return jsonb_build_object('ok', false, 'why', 'noday'); end if;
  v_mins := least(720, greatest(5, coalesce(nullif(p->>'mins', '')::int, 60)));
  v_who := coalesce(v_who, me.id);
  if v_unit is not null and not exists (select 1 from public.units where code::text = v_unit) then return jsonb_build_object('ok', false, 'why', 'nounit'); end if;

  if p_id is not null then
    select * into o from public.desk_events where id = p_id for update;
    if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
    if not (o.person = me.id or o.created_by = me.id or me.may_edit_others) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
    if o.state <> 'planned' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  elsif v_at < now() - interval '1 day' then
    return jsonb_build_object('ok', false, 'why', 'past');
  end if;
  if v_who <> me.id and not me.may_edit_others and v_who is distinct from o.person then return jsonb_build_object('ok', false, 'why', 'nogive'); end if;
  if not exists (select 1 from public.desk_people where id = v_who and active) then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;

  -- one person in two places
  if not v_force and (p->>'timed') is distinct from 'false' then
    select x.* into c from public.desk_events x where x.person = v_who and x.state = 'planned' and x.timed and x.id is distinct from p_id
       and x.at < v_at + make_interval(mins => v_mins) and x.at + make_interval(mins => x.mins) > v_at limit 1;
    if found then return jsonb_build_object('ok', false, 'why', 'clash', 'with', c.title, 'at', c.at, 'who', public.desk_name(v_who)); end if;
  end if;

  -- The client: the one that was picked, or the one with this number, or a
  -- new card with this appointment as its next step. Never a second card.
  v_client := nullif(p->>'client', '')::bigint;
  if v_client is null and p_id is not null and v_phone is not distinct from o.who_phone then v_client := o.client; end if;
  v_mine := lower(btrim(public.desk_label(me)));
  if v_client is null and v_phone is not null and v_kind in ('meet', 'visit', 'call', 'video') then
    select * into q from public.enquiries where length(regexp_replace(v_phone, '\D', '', 'g')) >= 9
       and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = right(regexp_replace(v_phone, '\D', '', 'g'), 10)
     order by created_at desc limit 1;
    if q.id is not null then
      if not me.may_see_all and coalesce(btrim(q.assigned_to), '') <> '' and lower(btrim(q.assigned_to)) <> v_mine and not v_force then
        return jsonb_build_object('ok', false, 'why', 'theirs', 'name', q.name, 'with', q.assigned_to);
      end if;
      if me.may_see_all or coalesce(btrim(q.assigned_to), '') = '' or lower(btrim(q.assigned_to)) = v_mine then v_client := q.id; end if;
    elsif v_name is not null and length(regexp_replace(v_phone, '\D', '', 'g')) >= 9 and v_at > now() then
      r := public.desk_lead_new(p_token, v_name, v_phone, nullif(btrim(coalesce(p->>'detail', '')), ''), v_unit, null, null, null, null, null, v_at, v_title, true);
      if (r->>'ok')::boolean then v_client := (r->>'id')::bigint; end if;
    end if;
  end if;
  if v_client is not null then
    select * into q from public.enquiries where id = v_client;
    if q.id is null then v_client := null;
    elsif not (me.may_see_all or coalesce(btrim(q.assigned_to), '') = '' or lower(btrim(q.assigned_to)) = v_mine) then
      return jsonb_build_object('ok', false, 'why', 'nottheirs');
    end if;
  end if;

  if p_id is null then
    insert into public.desk_events (kind, title, detail, at, timed, mins, place, person, client, who_name, who_phone, unit, created_by, seen_at)
    values (v_kind, v_title, nullif(left(btrim(coalesce(p->>'detail', '')), 4000), ''), v_at, (p->>'timed') is distinct from 'false', v_mins,
            nullif(left(btrim(coalesce(p->>'place', '')), 200), ''), v_who, v_client,
            coalesce(v_name, q.name), coalesce(v_phone, q.phone), v_unit, me.id, case when v_who = me.id then now() end)
    returning * into e;
  else
    update public.desk_events set kind = v_kind, title = v_title, detail = nullif(left(btrim(coalesce(p->>'detail', '')), 4000), ''),
      at = v_at, timed = (p->>'timed') is distinct from 'false', mins = v_mins, place = nullif(left(btrim(coalesce(p->>'place', '')), 200), ''),
      person = v_who, client = v_client, who_name = coalesce(v_name, q.name), who_phone = coalesce(v_phone, q.phone), unit = v_unit,
      -- a new time or a new person: nobody has been told about it yet
      told_at   = case when at = v_at then told_at end, opened_at = case when at = v_at then opened_at end,
      answer    = case when at = v_at then answer end, answer_note = case when at = v_at then answer_note end, answer_at = case when at = v_at then answer_at end,
      seen_at   = case when v_who = me.id then now() when at = v_at and person = v_who then seen_at end,
      updated_at = now()
    where id = p_id returning * into e;
  end if;

  -- The client's card carries the same next step, so nobody asks twice.
  if e.client is not null then
    v_step := left(e.title, 200);
    update public.enquiries set
      next_at = case when next_at is null or next_at < now() or next_at = o.at or next_at > e.at or next_step = o.title then e.at else next_at end,
      next_step = case when next_at is null or next_at < now() or next_at = o.at or next_at > e.at or next_step = o.title then v_step else next_step end,
      assigned_to = case when coalesce(btrim(assigned_to), '') = '' then (select public.desk_label(x) from public.desk_people x where x.id = e.person) else assigned_to end,
      status = case when e.kind = 'visit' and status in ('new', 'working') then 'viewing' when status = 'new' then 'working' else status end
    where id = e.client and status in ('new', 'working', 'viewing', 'offer');
    perform public.desk_note(p_token, case when p_id is null then 'event-new' else 'event-edit' end, 'enquiry', e.client::text,
      jsonb_build_object('title', e.title, 'at', e.at, 'event', e.id));
  else
    perform public.desk_note(p_token, case when p_id is null then 'event-new' else 'event-edit' end, 'event', e.id::text,
      jsonb_build_object('title', e.title, 'at', e.at, 'for', e.person));
  end if;
  return jsonb_build_object('ok', true, 'event', public.desk_event_json(e));
end;
$$;

--   done    it happened: with what came of it
--   cancel  it will not happen
--   told    the message to the client was opened in WhatsApp
--   seen    the colleague it is for has read it
create or replace function public.desk_event_do(p_token uuid, p_id bigint, p_what text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; e public.desk_events; v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_what = 'seen' then
    update public.desk_events set seen_at = now() where person = me.id and seen_at is null and (p_id is null or id = p_id);
    return jsonb_build_object('ok', true);
  end if;
  select * into e from public.desk_events where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not (e.person = me.id or e.created_by = me.id or me.may_edit_others) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
  if p_what = 'told' then
    update public.desk_events set told_at = now() where id = p_id;
    return jsonb_build_object('ok', true);
  end if;
  if e.state <> 'planned' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if p_what = 'done' then
    if v_note is null then return jsonb_build_object('ok', false, 'why', 'noresult'); end if;
    if e.at > now() + interval '12 hours' then return jsonb_build_object('ok', false, 'why', 'notyet'); end if;
    update public.desk_events set state = 'done', result = v_note, updated_at = now() where id = p_id;
  elsif p_what = 'cancel' then
    update public.desk_events set state = 'cancelled', result = v_note, updated_at = now() where id = p_id;
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if e.client is not null then
    update public.enquiries set
      last_touch_at = case when p_what = 'done' then now() else last_touch_at end,
      first_reply_at = case when p_what = 'done' then coalesce(first_reply_at, now()) else first_reply_at end,
      touches = touches + case when p_what = 'done' then 1 else 0 end,
      next_step = case when next_at = e.at then case when p_what = 'done' then 'حدد الخطوة الجاية بعد: ' || left(e.title, 120) else 'المعاد اتلغى. كلّم العميل' end else next_step end,
      next_at = case when next_at = e.at then now() + interval '1 hour' else next_at end
    where id = e.client and status in ('new', 'working', 'viewing', 'offer');
  end if;
  perform public.desk_note(p_token, 'event-' || p_what, case when e.client is not null then 'enquiry' else 'event' end,
    coalesce(e.client, e.id)::text, jsonb_strip_nulls(jsonb_build_object('title', e.title, 'note', v_note, 'event', e.id)));
  return jsonb_build_object('ok', true);
end;
$$;

-- The client's side of the same appointment. The key is in the link the
-- consultant sends; with it they see that one appointment and nothing else.
create or replace function public.event_open(p_key uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.desk_events; p public.desk_people;
begin
  select * into e from public.desk_events where key = p_key;
  if not found or e.at < now() - interval '7 days' then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if e.opened_at is null then update public.desk_events set opened_at = now() where id = e.id; end if;
  select * into p from public.desk_people where id = e.person;
  return jsonb_build_object('ok', true, 'kind', e.kind, 'at', e.at, 'timed', e.timed, 'mins', e.mins, 'place', e.place, 'unit', e.unit,
    'state', e.state, 'answer', e.answer, 'name', split_part(btrim(coalesce(e.who_name, '')), ' ', 1),
    'who', jsonb_build_object('ar', p.name_ar, 'en', p.name_en),
    'call', (select c.id from public.desk_calls c where c.event = e.id and not c.ended order by c.at desc limit 1));
end;
$$;
create or replace function public.event_answer(p_key uuid, p_what text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.desk_events; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  if p_what not in ('yes', 'move') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  select * into e from public.desk_events where key = p_key for update;
  if not found or e.state <> 'planned' or e.at < now() - interval '3 hours' then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  if e.answer_at > now() - interval '5 seconds' then return jsonb_build_object('ok', false, 'why', 'wait'); end if;
  update public.desk_events set answer = p_what, answer_note = v_note, answer_at = now(), opened_at = coalesce(opened_at, now()) where id = e.id;
  if e.client is not null then
    update public.enquiries set client_said = case p_what when 'yes' then 'العميل أكّد المعاد' else 'العميل عايز معاد تاني' end || coalesce(': ' || v_note, ''),
      client_said_at = now(),
      next_at = case when p_what = 'move' then now() else next_at end,
      next_step = case when p_what = 'move' then left('العميل عايز معاد تاني' || coalesce(': ' || v_note, ''), 200) else next_step end
    where id = e.client and status in ('new', 'working', 'viewing', 'offer');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- An appointment whose time has gone and nobody said what happened is open
-- work, and finishing one is finished work.
create or replace function public.desk_counts(p_what text)
returns boolean language sql immutable as $$
  select p_what in ('lead-log', 'lead-new', 'lead-add', 'lead-visit', 'job-done', 'job-ok', 'event-done',
                    'unit-new', 'unit-edit', 'unit-status', 'unit-channels', 'request-decide', 'request-reply');
$$;
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_undone_on(public.desk_people,date)'::regprocedure);
  if position('desk_events' in v) = 0 then
    n := regexp_replace(v, '(\n\s*union all\s*\n\s*select 4, null)',
      E'\n    union all\n    select 1, ev.at, jsonb_build_object(''what'', ''event'', ''id'', ev.id, ''title'', ev.title, ''due'', ev.at)' ||
      E'\n      from public.desk_events ev, e where ev.person = p.id and ev.state = ''planned'' and ev.at < e.day_end\\1');
    if n = v then raise exception 'desk_undone_on was not changed'; end if;
    execute n;
  end if;
end $$;


-- -----------------------------------------------------------------------------
-- 6. CALLS
-- -----------------------------------------------------------------------------
-- The picture and the sound go straight between the people in the call. The
-- database only keeps the name of the room, which nobody can guess, and who is
-- in it, so the others see "a call is on" and can join.
create table if not exists public.desk_calls (
  id     uuid        primary key default gen_random_uuid(),
  title  text,
  by_id  text        references public.desk_people(id) on delete set null,
  at     timestamptz not null default now(),
  guest  boolean     not null default false,          -- may a client with the link come in
  event  bigint      references public.desk_events(id) on delete set null,
  until  timestamptz not null default now() + interval '12 hours',
  ended  boolean     not null default false
);
create table if not exists public.desk_call_in (
  call    uuid        not null references public.desk_calls(id) on delete cascade,
  person  text        not null references public.desk_people(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (call, person)
);
alter table public.desk_calls   enable row level security;
alter table public.desk_call_in enable row level security;
revoke all on public.desk_calls, public.desk_call_in from anon, authenticated;

create or replace function public.desk_calls_now(me public.desk_people)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'guest', c.guest, 'at', c.at, 'by', public.desk_name(c.by_id),
           'in', (select jsonb_agg(public.desk_name(i.person)) from public.desk_call_in i where i.call = c.id and i.seen_at > now() - interval '75 seconds'))
         order by c.at desc), '[]'::jsonb)
    from public.desk_calls c
   where not c.ended and c.until > now() and (not c.guest or c.by_id = me.id or me.role = 'owner')
     and exists (select 1 from public.desk_call_in i where i.call = c.id and i.seen_at > now() - interval '75 seconds');
$$;

create or replace function public.desk_call_open(p_token uuid, p_guest boolean default false, p_title text default null, p_event bigint default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; c public.desk_calls; e public.desk_events;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_event is not null then
    select * into e from public.desk_events where id = p_event;
    if not found or not (e.person = me.id or e.created_by = me.id or me.may_edit_others) then return jsonb_build_object('ok', false, 'why', 'nottheirs'); end if;
    select * into c from public.desk_calls where event = p_event and not ended and until > now() order by at desc limit 1;
  elsif not p_guest then
    -- the office has one room at a time: whoever presses second joins the first
    perform pg_advisory_xact_lock(hashtext('desk-call'));
    select * into c from public.desk_calls x where not x.guest and not x.ended and x.until > now()
       and (x.at > now() - interval '60 seconds'
            or exists (select 1 from public.desk_call_in i where i.call = x.id and i.seen_at > now() - interval '75 seconds')) order by x.at desc limit 1;
  end if;
  if c.id is null then
    insert into public.desk_calls (title, by_id, guest, event, until)
    values (coalesce(nullif(left(btrim(coalesce(p_title, '')), 120), ''), e.title), me.id, p_guest or p_event is not null, p_event,
            case when p_event is not null then greatest(now(), e.at) + interval '6 hours' else now() + interval '12 hours' end)
    returning * into c;
    perform public.desk_note(p_token, 'call-open', 'call', left(c.id::text, 8), jsonb_build_object('guest', c.guest));
  end if;
  return jsonb_build_object('ok', true, 'id', c.id, 'title', c.title, 'guest', c.guest);
end;
$$;

create or replace function public.desk_call_here(p_token uuid, p_call uuid, p_in boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; c public.desk_calls;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into c from public.desk_calls where id = p_call and not ended and until > now();
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if p_in then
    insert into public.desk_call_in (call, person) values (p_call, me.id) on conflict (call, person) do update set seen_at = now();
  else
    delete from public.desk_call_in where call = p_call and person = me.id;
  end if;
  return jsonb_build_object('ok', true, 'title', c.title, 'guest', c.guest, 'me', public.desk_name(me.id));
end;
$$;

create or replace function public.call_guest(p_call uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('ok', true, 'by', public.desk_name(c.by_id),
             'on', exists (select 1 from public.desk_call_in i where i.call = c.id and i.seen_at > now() - interval '75 seconds'))
           from public.desk_calls c where c.id = p_call and c.guest and not c.ended and c.until > now()),
         jsonb_build_object('ok', false, 'why', 'nosuch'));
$$;


-- -----------------------------------------------------------------------------
-- 7. ONE QUESTION A MINUTE
-- -----------------------------------------------------------------------------
-- Every team page asks this while it is open. It is what makes "here now"
-- true, and it brings back what somebody must not miss.
create or replace function public.desk_pulse(p_token uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  update public.desk_people set seen_at = now() where id = me.id;
  if me.role <> 'owner' and not (select att_on from public.desk_rules limit 1) then
    insert into public.desk_day (person, day, came_how) values (me.id, public.cairo_day(), 'app') on conflict do nothing;
  end if;
  update public.desk_day set seen_at = now() where person = me.id and day = public.cairo_day();
  return jsonb_build_object('ok', true, 'now', now(),
    'asks', case when me.role = 'owner' then (select count(*) from public.desk_people where active and ask_job is not null) else 0 end,
    'calls', public.desk_calls_now(me),
    'events', coalesce((select jsonb_agg(public.desk_event_json(e) order by e.at) from public.desk_events e
       where e.person = me.id and e.state = 'planned' and (e.seen_at is null or e.at between now() - interval '1 day' and now() + interval '26 hours')), '[]'::jsonb),
    -- what clients answered about appointments I made or hold
    'said', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'name', e.who_name, 'at', e.at, 'answer', e.answer, 'note', e.answer_note, 'said_at', e.answer_at) order by e.answer_at desc)
       from public.desk_events e where (e.person = me.id or e.created_by = me.id) and e.state = 'planned' and e.answer_at > now() - interval '2 days'), '[]'::jsonb));
end;
$$;


-- -----------------------------------------------------------------------------
-- 8. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_names', 'desk_team', 'desk_person_save', 'desk_person_remove', 'desk_person_back', 'desk_kind_mine',
              'desk_my_job_set', 'desk_event_json', 'desk_events', 'desk_event_save', 'desk_event_do', 'event_open', 'event_answer',
              'desk_counts', 'desk_calls_now', 'desk_call_open', 'desk_call_here', 'call_guest', 'desk_pulse', 'desk_is_owner') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_names', 'desk_team', 'desk_person_save', 'desk_person_remove', 'desk_person_back',
              'desk_my_job_set', 'desk_events', 'desk_event_save', 'desk_event_do', 'event_open', 'event_answer',
              'desk_call_open', 'desk_call_here', 'call_guest', 'desk_pulse') loop
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

commit;
select 'ok: 0017 the owner''s office' as done;
