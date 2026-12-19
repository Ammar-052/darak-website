-- =============================================================================
-- 0011 -- EVERY CLIENT HAS A NEXT STEP
-- =============================================================================
-- Run once in the Supabase SQL editor, after 0010. Safe to run twice.
--
-- What the best CRMs agree on (RESEARCH.md, sites 1-13):
--
--   * an open client without a next step is a client being lost slowly
--     (Pipedrive "rotting", Odoo's red/orange/green activities, Zoho's
--     Blueprint asking for what a stage needs before it lets you move);
--   * the first reply is the one that counts -- five minutes against thirty
--     is the difference between a viewing and a stranger (Property Finder,
--     Intercom's SLA badge, Follow Up Boss);
--   * an owner reads the business as: who wrote in, how fast we answered,
--     how many saw a flat, how many bought, and who on the team did it
--     (Plecto, HubSpot, Stripe, Salla).
--
-- Until now the enquiries table could not say any of that. It knew a
-- status and a viewing date. It did not know when somebody first answered,
-- what was promised next, or how warm the client was -- so the team page
-- could not show a day's work and the owner page could not show the
-- business. These columns and functions are that memory.
--
-- Everything is still reached through a desk token (0007/0008): nobody on
-- the team has a Supabase account, and nothing here is granted to a
-- signed-in Supabase user that was not already.
-- =============================================================================


-- ---------------------------------------------------------------------------
-- 1. THE MEMORY
-- ---------------------------------------------------------------------------
alter table public.enquiries
  add column if not exists next_at        timestamptz,  -- when somebody promised to act next
  add column if not exists next_step      text,         -- what they promised: "call to confirm the viewing"
  add column if not exists temperature    text,         -- hot | warm | cold
  add column if not exists first_reply_at timestamptz,  -- the first call / WhatsApp, ever
  add column if not exists last_touch_at  timestamptz,  -- the latest real contact (not a note)
  add column if not exists touches        int not null default 0,
  add column if not exists lost_reason    text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'enquiries_temperature_chk') then
    alter table public.enquiries
      add constraint enquiries_temperature_chk
      check (temperature is null or temperature in ('hot', 'warm', 'cold'));
  end if;
end $$;

create index if not exists enquiries_next_idx on public.enquiries (next_at)
  where status in ('new', 'working', 'viewing', 'offer');


-- ---------------------------------------------------------------------------
-- 2. WHO AM I, AND WHO ELSE IS HERE
-- ---------------------------------------------------------------------------
-- The page opens on this: my name, my rights, how much I have already done
-- today, and the list of colleagues a client can be handed to. The list is
-- names only -- no permissions, no hours -- so any signed-in person may have
-- it; handing a client over is checked separately in desk_lead_assign.

create or replace function public.desk_me(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me      public.desk_people;
  v_start timestamptz;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  -- Midnight in Cairo, as a moment in time.
  v_start := ((now() at time zone 'Africa/Cairo')::date)::timestamp at time zone 'Africa/Cairo';

  return jsonb_build_object(
    'ok', true,
    'person', me.id,
    'name_ar', me.name_ar,
    'name_en', me.name_en,
    'role', me.role,
    'label', public.desk_label(me),
    'may', jsonb_build_object(
      'see_all',       me.may_see_all,
      'edit_others',   me.may_edit_others,
      'delete',        me.may_delete,
      'export',        me.may_export,
      'manage_people', me.may_manage_people),
    'done_today', (
      select count(*) from public.desk_actions a
       where a.person = me.id and a.at >= v_start and a.what like 'lead-%'
         -- putting something off is not doing it
         and a.what not in ('lead-next', 'lead-take', 'lead-assign')),
    'contacts_today', (
      select count(*) from public.desk_actions a
       where a.person = me.id and a.at >= v_start
         and a.what in ('lead-log', 'lead-new')
         and coalesce(a.meta->>'how', 'call') <> 'note'),
    'mates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'person', p.id, 'name_ar', p.name_ar, 'name_en', p.name_en,
               'label', public.desk_label(p), 'role', p.role)
               order by p.name_ar)
        from public.desk_people p
       where p.active), '[]'::jsonb),
    'now', now()
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- 3. THE LIST, NOW WITH WHAT WAS PROMISED
-- ---------------------------------------------------------------------------
-- Same signature and same visibility rule as 0008: everybody sees their own
-- clients and the unclaimed ones; may_see_all sees everybody's.

create or replace function public.desk_leads(
  p_token uuid,
  p_which text default 'open',      -- open | new | mine | free | visits | won | lost | all
  p_limit int  default 100)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me   public.desk_people;
  mine text;
  out  jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  mine := lower(btrim(public.desk_label(me)));

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
    into out
    from (
      select e.id, e.created_at, e.name, e.phone, e.email, e.property_code,
             e.purpose, e.type, e.city, e.budget, e.beds, e.message, e.form,
             e.page, e.lang,
             e.visit_date, e.visit_time, e.visit_state, e.visit_note,
             e.status, e.assigned_to, e.handled_at,
             e.next_at, e.next_step, e.temperature, e.first_reply_at,
             e.last_touch_at, e.touches, e.lost_reason,
             public.desk_touch(me, e.assigned_to) as may_edit
        from public.enquiries e
       where (me.may_see_all
              or e.assigned_to is null
              or btrim(e.assigned_to) = ''
              or lower(btrim(e.assigned_to)) = mine)
         and case p_which
               when 'new'    then e.status = 'new'
               when 'mine'   then lower(btrim(coalesce(e.assigned_to,''))) = mine
               when 'free'   then e.assigned_to is null or btrim(e.assigned_to) = ''
               when 'visits' then e.visit_state in ('asked','confirmed','moved')
               when 'won'    then e.status = 'won'
               when 'lost'   then e.status = 'lost'
               when 'all'    then true
               else e.status in ('new','working','viewing','offer')
             end
       order by e.created_at desc
       limit greatest(1, least(coalesce(p_limit, 100), 500))) x;

  return jsonb_build_object('ok', true, 'rows', out);
end;
$$;


-- ---------------------------------------------------------------------------
-- 4. SOMEBODY RANG -- WRITE THEM DOWN, WITH THE NEXT STEP
-- ---------------------------------------------------------------------------
-- Replaces the job of desk_lead_add for the new page (that function stays,
-- for anything still calling it). Two differences that matter:
--
--   * The phone call IS the first reply, so first_reply_at is now. Without
--     this every phoned-in client would look like one nobody answered.
--   * The same phone number already on file is refused with 'exists' and the
--     id of the client it belongs to (Kommo's "link to existing"): two cards
--     for one person is how two consultants end up calling the same buyer.
--     p_force writes it anyway, for the rare second enquiry that really is
--     separate.

create or replace function public.desk_lead_new(
  p_token     uuid,
  p_name      text,
  p_phone     text,
  p_message   text        default null,
  p_code      text        default null,
  p_purpose   text        default null,
  p_type      text        default null,
  p_budget    numeric     default null,
  p_beds      int         default null,
  p_temp      text        default null,
  p_next_at   timestamptz default null,
  p_next_step text        default null,
  p_force     boolean     default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me     public.desk_people;
  v_id   bigint;
  v_tail text;
  v_dup  record;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if coalesce(btrim(p_name), '') = '' and coalesce(btrim(p_phone), '') = '' then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;
  if p_temp is not null and p_temp not in ('hot', 'warm', 'cold') then
    return jsonb_build_object('ok', false, 'why', 'badtemp');
  end if;
  if p_next_at is null then
    return jsonb_build_object('ok', false, 'why', 'nonext');
  end if;
  if p_next_at < now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'why', 'pastnext');
  end if;

  -- The last ten digits: 01001234567, +201001234567 and 00201001234567 are
  -- the same person.
  v_tail := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  if not coalesce(p_force, false) and length(v_tail) >= 9 then
    select id, name, assigned_to, status into v_dup
      from public.enquiries
     where right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = v_tail
     order by created_at desc
     limit 1;
    if found then
      return jsonb_build_object('ok', false, 'why', 'exists',
        'id', v_dup.id, 'name', v_dup.name,
        'assigned_to', v_dup.assigned_to, 'status', v_dup.status);
    end if;
  end if;

  insert into public.enquiries
    (form, name, phone, message, property_code, purpose, type, budget, beds,
     status, assigned_to, handled_at, lang, visit_state,
     temperature, next_at, next_step, first_reply_at, last_touch_at, touches)
  values
    ('desk', nullif(btrim(p_name), ''), nullif(btrim(p_phone), ''),
     nullif(btrim(p_message), ''), nullif(btrim(p_code), ''),
     nullif(btrim(p_purpose), ''), nullif(btrim(p_type), ''),
     p_budget, p_beds,
     'working', public.desk_label(me), now(), 'ar', 'none',
     p_temp, p_next_at, nullif(btrim(p_next_step), ''), now(), now(), 1)
  returning id into v_id;

  perform public.desk_note(p_token, 'lead-new', 'enquiry', v_id::text,
    jsonb_strip_nulls(jsonb_build_object(
      'how', 'call', 'temp', p_temp,
      'next_at', p_next_at, 'next_step', nullif(btrim(p_next_step), ''))));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;


-- ---------------------------------------------------------------------------
-- 5. LOG WHAT HAPPENED, AND SAY WHAT HAPPENS NEXT -- ONE SAVE
-- ---------------------------------------------------------------------------
-- Odoo calls it "Done & schedule next". A contact that ends without a next
-- step is refused ('nonext') while the client is still open; a client moved
-- to lost is refused without a reason ('noreason'). Those two refusals are
-- the whole discipline, and they live here rather than in the page so that
-- no page -- this one, or the next one somebody writes -- can skip them.
--
-- p_how:  call | whatsapp | meeting | noanswer | note
--   'noanswer' counts as a reply attempt (the clock stops: somebody tried)
--   but the next step is still required -- Property Finder's rule is a
--   second attempt within two hours, on a different channel.
--   'note' is not a contact: it changes nothing about reply time.

create or replace function public.desk_lead_log(
  p_token       uuid,
  p_id          bigint,
  p_how         text,
  p_note        text        default null,
  p_status      text        default null,
  p_next_at     timestamptz default null,
  p_next_step   text        default null,
  p_temp        text        default null,
  p_lost_reason text        default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me        public.desk_people;
  v         public.enquiries;
  v_to      text;
  v_open    boolean;
  v_contact boolean;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if coalesce(p_how, '') not in ('call', 'whatsapp', 'meeting', 'noanswer', 'note') then
    return jsonb_build_object('ok', false, 'why', 'badhow');
  end if;
  if p_status is not null
     and p_status not in ('new', 'working', 'viewing', 'offer', 'won', 'lost') then
    return jsonb_build_object('ok', false, 'why', 'badstatus');
  end if;
  if p_temp is not null and p_temp not in ('hot', 'warm', 'cold') then
    return jsonb_build_object('ok', false, 'why', 'badtemp');
  end if;

  select * into v from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v.assigned_to) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  v_contact := p_how in ('call', 'whatsapp', 'meeting', 'noanswer');
  v_to := coalesce(p_status,
                   case when v.status = 'new' and v_contact then 'working' else v.status end);
  v_open := v_to in ('new', 'working', 'viewing', 'offer');

  if v_to = 'lost' and coalesce(btrim(p_lost_reason), '') = '' then
    return jsonb_build_object('ok', false, 'why', 'noreason');
  end if;
  if v_open and v_contact and p_next_at is null then
    return jsonb_build_object('ok', false, 'why', 'nonext');
  end if;
  if p_next_at is not null and p_next_at < now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'why', 'pastnext');
  end if;
  if p_how = 'note' and coalesce(btrim(p_note), '') = ''
     and p_status is null and p_next_at is null and p_temp is null then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;

  update public.enquiries set
    status         = v_to,
    -- Working a client nobody had claimed is claiming it.
    assigned_to    = case when assigned_to is null or btrim(assigned_to) = ''
                          then public.desk_label(me) else assigned_to end,
    first_reply_at = case when v_contact then coalesce(first_reply_at, now()) else first_reply_at end,
    last_touch_at  = case when v_contact then now() else last_touch_at end,
    touches        = touches + case when v_contact then 1 else 0 end,
    next_at        = case when not v_open then null else coalesce(p_next_at, next_at) end,
    next_step      = case when not v_open then null
                          when p_next_at is not null then nullif(btrim(p_next_step), '')
                          else next_step end,
    temperature    = coalesce(p_temp, temperature),
    lost_reason    = case when v_to = 'lost' then btrim(p_lost_reason) else lost_reason end,
    handled_at     = now()
  where id = p_id;

  perform public.desk_note(p_token, 'lead-log', 'enquiry', p_id::text,
    jsonb_strip_nulls(jsonb_build_object(
      'how',       p_how,
      'note',      nullif(btrim(p_note), ''),
      'from',      case when v_to <> v.status then v.status end,
      'to',        case when v_to <> v.status then v_to end,
      'next_at',   p_next_at,
      'next_step', nullif(btrim(p_next_step), ''),
      'temp',      p_temp,
      'reason',    nullif(btrim(p_lost_reason), ''))));
  return jsonb_build_object('ok', true, 'status', v_to);
end;
$$;


-- ---------------------------------------------------------------------------
-- 6. NOT NOW -- LATER (postpone, or set the next step without a contact)
-- ---------------------------------------------------------------------------
create or replace function public.desk_lead_next(
  p_token     uuid,
  p_id        bigint,
  p_next_at   timestamptz,
  p_next_step text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v public.enquiries;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_next_at is null then return jsonb_build_object('ok', false, 'why', 'nonext'); end if;
  if p_next_at < now() - interval '5 minutes' then
    return jsonb_build_object('ok', false, 'why', 'pastnext');
  end if;
  select * into v from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v.assigned_to) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;
  if v.status not in ('new', 'working', 'viewing', 'offer') then
    return jsonb_build_object('ok', false, 'why', 'closed');
  end if;

  update public.enquiries
     set next_at     = p_next_at,
         next_step   = coalesce(nullif(btrim(p_next_step), ''), next_step),
         assigned_to = case when assigned_to is null or btrim(assigned_to) = ''
                            then public.desk_label(me) else assigned_to end,
         handled_at  = now()
   where id = p_id;

  perform public.desk_note(p_token, 'lead-next', 'enquiry', p_id::text,
    jsonb_strip_nulls(jsonb_build_object(
      'was', v.next_at, 'next_at', p_next_at,
      'next_step', nullif(btrim(p_next_step), ''))));
  return jsonb_build_object('ok', true);
end;
$$;


-- ---------------------------------------------------------------------------
-- 7. HAND A CLIENT TO SOMEBODY ELSE
-- ---------------------------------------------------------------------------
-- Allowed to whoever may edit other people's work, and to anybody taking an
-- unclaimed client for themselves. Everything else is 'nottheirs'.

create or replace function public.desk_lead_assign(p_token uuid, p_id bigint, p_person text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_to public.desk_people; v public.enquiries;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into v_to from public.desk_people
   where id = lower(btrim(coalesce(p_person, ''))) and active;
  if not found then return jsonb_build_object('ok', false, 'why', 'nobody'); end if;
  select * into v from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;

  if not (me.may_edit_others
          or ((v.assigned_to is null or btrim(v.assigned_to) = '') and v_to.id = me.id)) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  update public.enquiries
     set assigned_to = public.desk_label(v_to),
         handled_at  = now()
   where id = p_id;

  perform public.desk_note(p_token, 'lead-assign', 'enquiry', p_id::text,
    jsonb_strip_nulls(jsonb_build_object('from', nullif(btrim(v.assigned_to), ''),
                                         'to', v_to.id)));
  return jsonb_build_object('ok', true);
end;
$$;


-- ---------------------------------------------------------------------------
-- 8. ONE CLIENT, THE WHOLE STORY
-- ---------------------------------------------------------------------------
-- The card that opens when you click a name: everything on the row, plus
-- every action anybody took on it, newest first, with who did it.

create or replace function public.desk_lead_story(p_token uuid, p_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; v public.enquiries; mine text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select * into v from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  mine := lower(btrim(public.desk_label(me)));
  if not (me.may_see_all
          or v.assigned_to is null or btrim(v.assigned_to) = ''
          or lower(btrim(v.assigned_to)) = mine) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  return jsonb_build_object(
    'ok', true,
    'lead', to_jsonb(v) || jsonb_build_object('may_edit', public.desk_touch(me, v.assigned_to)),
    'story', coalesce((
      select jsonb_agg(jsonb_build_object(
               'at', a.at, 'person', a.person, 'name_ar', p.name_ar,
               'name_en', p.name_en, 'what', a.what, 'meta', a.meta)
               order by a.at desc)
        from (select * from public.desk_actions
               where subject = 'enquiry' and ref = p_id::text
               order by at desc limit 200) a
        join public.desk_people p on p.id = a.person), '[]'::jsonb));
end;
$$;


-- ---------------------------------------------------------------------------
-- 9. THE OWNER'S VIEW OF THE BUSINESS
-- ---------------------------------------------------------------------------
-- One call, everything the owner page draws. Gated on may_see_all, like
-- every other supervisor function.
--
-- Two choices worth knowing:
--   * Reply time is measured only on clients who WROTE IN (form <> 'desk').
--     A client a consultant typed in while on the phone with them was
--     answered before the row existed; counting them as "0 minutes" would
--     flatter the team's average with calls they did not have to return.
--   * "Won" is counted by the moment it was won (the log), not by when the
--     client first wrote, so a deal closed this week from a March enquiry
--     counts this week.

create or replace function public.desk_overview(p_token uuid, p_days int default 30)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days  int         := greatest(1, least(coalesce(p_days, 30), 365));
  v_from  timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_prev  timestamptz := now() - make_interval(days => 2 * greatest(1, least(coalesce(p_days, 30), 365)));
  v_today date        := (now() at time zone 'Africa/Cairo')::date;
  out     jsonb;
begin
  if not public.desk_may(p_token, 'see_all') then
    return jsonb_build_object('ok', false, 'why', 'no');
  end if;

  with
  e    as (select *, lower(btrim(coalesce(assigned_to, ''))) as who,
                  status in ('new', 'working', 'viewing', 'offer') as open
             from public.enquiries),
  cur  as (select * from e where created_at >= v_from),
  prv  as (select * from e where created_at >= v_prev and created_at < v_from),
  rep  as (select extract(epoch from (first_reply_at - created_at)) / 60.0 as m, who
             from cur where coalesce(form, '') <> 'desk' and first_reply_at is not null),
  repp as (select extract(epoch from (first_reply_at - created_at)) / 60.0 as m
             from prv where coalesce(form, '') <> 'desk' and first_reply_at is not null),
  wonc as (select distinct a.ref::bigint as id
             from public.desk_actions a
            where a.subject = 'enquiry' and a.ref ~ '^\d+$'
              and a.what in ('lead-move', 'lead-log') and a.meta->>'to' = 'won'
              and a.at >= v_from),
  wonp as (select distinct a.ref::bigint as id
             from public.desk_actions a
            where a.subject = 'enquiry' and a.ref ~ '^\d+$'
              and a.what in ('lead-move', 'lead-log') and a.meta->>'to' = 'won'
              and a.at >= v_prev and a.at < v_from),
  won  as (select e.* from e join wonc using (id)),
  ppl  as (select p.*, lower(btrim(public.desk_label(p))) as who
             from public.desk_people p where p.active)
  select jsonb_build_object(
    'ok', true,
    'days', v_days,
    'now', now(),

    'leads',      (select count(*) from cur),
    'leads_prev', (select count(*) from prv),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'n', coalesce(c.n, 0)) order by d)
        from generate_series(v_today - (least(v_days, 90) - 1), v_today, interval '1 day') d
        left join (select (created_at at time zone 'Africa/Cairo')::date as day, count(*) as n
                     from cur group by 1) c on c.day = d::date), '[]'::jsonb),

    'reply', jsonb_build_object(
      'wrote_in', (select count(*) from cur where coalesce(form, '') <> 'desk'),
      'answered', (select count(*) from rep),
      'median',   (select round((percentile_cont(0.5) within group (order by m))::numeric, 1) from rep),
      'median_prev', (select round((percentile_cont(0.5) within group (order by m))::numeric, 1) from repp),
      'in5',      (select count(*) from rep where m <= 5),
      'in30',     (select count(*) from rep where m <= 30)),

    'waiting', jsonb_build_object(
      'n',      (select count(*) from e where open and status = 'new' and first_reply_at is null),
      'oldest', (select min(created_at) from e where open and status = 'new' and first_reply_at is null)),

    'funnel', jsonb_build_object(
      'leads',     (select count(*) from cur),
      'contacted', (select count(*) from cur where first_reply_at is not null or status <> 'new'),
      'viewing',   (select count(*) from cur
                     where visit_state in ('confirmed', 'done', 'moved')
                        or status in ('viewing', 'offer', 'won')),
      'offer',     (select count(*) from cur where status in ('offer', 'won')),
      'won',       (select count(*) from cur where status = 'won'),
      'lost',      (select count(*) from cur where status = 'lost')),

    'won', jsonb_build_object(
      'n',      (select count(*) from won),
      'value',  (select coalesce(sum(budget), 0) from won where coalesce(purpose, '') <> 'rent'),
      'n_prev', (select count(*) from wonp)),

    'viewings', jsonb_build_object(
      'done',     (select count(*) from e where visit_state = 'done'
                     and visit_date >= (v_from at time zone 'Africa/Cairo')::date),
      'no_show',  (select count(*) from e where visit_state = 'no_show'
                     and visit_date >= (v_from at time zone 'Africa/Cairo')::date),
      'today',    (select count(*) from e where open and visit_date = v_today
                     and visit_state in ('asked', 'confirmed', 'moved')),
      'week',     (select count(*) from e where open and visit_date > v_today
                     and visit_date <= v_today + 7
                     and visit_state in ('asked', 'confirmed', 'moved')),
      'no_outcome', (select count(*) from e where open and visit_date < v_today
                     and visit_state in ('asked', 'confirmed', 'moved'))),

    'pipeline', coalesce((
      select jsonb_agg(jsonb_build_object(
               'status', s.status, 'n', coalesce(x.n, 0),
               'value', coalesce(x.v, 0), 'weight', s.w) order by s.ord)
        from (values ('new', 0.10, 1), ('working', 0.20, 2),
                     ('viewing', 0.40, 3), ('offer', 0.70, 4)) as s(status, w, ord)
        -- Rent is a monthly figure. Adding it to sale prices would make a
        -- 30,000 a month flat look like a 30,000 pound sale.
        left join (select status, count(*) as n,
                          sum(budget) filter (where coalesce(purpose, '') <> 'rent') as v
                     from e where open group by status) x using (status)), '[]'::jsonb),

    'health', jsonb_build_object(
      'open',       (select count(*) from e where open),
      'overdue',    (select count(*) from e where open and next_at < now()),
      'no_next',    (select count(*) from e where open and status <> 'new' and next_at is null),
      'idle',       (select count(*) from e where open
                       and coalesce(last_touch_at, handled_at, created_at) < now() - interval '7 days'),
      'unassigned', (select count(*) from e where open and who = '')),

    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('form', f, 'n', n, 'won', w) order by n desc)
        from (select coalesce(nullif(form, ''), 'site') as f, count(*) as n,
                     count(*) filter (where status = 'won') as w
                from cur group by 1) s), '[]'::jsonb),

    'lost_why', coalesce((
      select jsonb_agg(jsonb_build_object('reason', r, 'n', n) order by n desc)
        from (select lost_reason as r, count(*) as n from e
               where status = 'lost' and lost_reason is not null
                 and handled_at >= v_from group by 1) l), '[]'::jsonb),

    'team', coalesce((
      select jsonb_agg(t order by (t->>'won')::int desc, (t->>'contacts')::int desc, t->>'name_en')
        from (
          select jsonb_build_object(
            'person',   p.id,
            'name_ar',  p.name_ar,
            'name_en',  p.name_en,
            'role',     p.role,
            'live',     exists (select 1 from public.desk_sessions s
                                 where s.person = p.id and s.signed_out_at is null),
            'open',     (select count(*) from e where e.open and e.who = p.who),
            'got',      (select count(*) from cur where cur.who = p.who),
            'contacts', (select count(*) from public.desk_actions a
                          where a.person = p.id and a.at >= v_from
                            and a.what in ('lead-log', 'lead-new')
                            and coalesce(a.meta->>'how', 'call') <> 'note'),
            'actions',  (select count(*) from public.desk_actions a
                          where a.person = p.id and a.at >= v_from),
            'reply',    (select round((percentile_cont(0.5) within group (order by m))::numeric, 1)
                           from rep where rep.who = p.who),
            'viewings', (select count(*) from e where e.who = p.who and e.visit_state = 'done'
                           and e.visit_date >= (v_from at time zone 'Africa/Cairo')::date),
            'won',      (select count(*) from won where won.who = p.who),
            'won_value',(select coalesce(sum(budget), 0) from won
                          where won.who = p.who and coalesce(won.purpose, '') <> 'rent'),
            'overdue',  (select count(*) from e where e.open and e.who = p.who and e.next_at < now()),
            'minutes',  (select coalesce(sum(extract(epoch from
                            (coalesce(s.signed_out_at, now()) - s.signed_in_at)) / 60), 0)::int
                           from public.desk_sessions s
                          where s.person = p.id and s.signed_in_at >= v_from),
            'last_at',  (select max(a.at) from public.desk_actions a where a.person = p.id)
          ) as t
          from ppl p
        ) q
       -- A row of zeros is not information. Show the people who did
       -- something, hold something, or were here.
       where (t->>'open')::int > 0 or (t->>'actions')::int > 0
          or (t->>'minutes')::int > 0 or (t->>'live')::boolean), '[]'::jsonb),

    'needs', coalesce((
      select jsonb_agg(z.n order by z.n->>'rank', z.n->>'since')
        from (
         select u.n from (
          select jsonb_build_object('rank', '1', 'kind', 'waiting', 'id', id, 'name', name,
                   'phone', phone, 'assigned_to', assigned_to, 'since', created_at,
                   'code', property_code) as n
            from e where open and status = 'new' and first_reply_at is null
          union all
          select jsonb_build_object('rank', '2', 'kind', 'overdue', 'id', id, 'name', name,
                   'phone', phone, 'assigned_to', assigned_to, 'since', next_at,
                   'step', next_step, 'code', property_code)
            from e where open and next_at < now()
          union all
          select jsonb_build_object('rank', '3', 'kind', 'visit', 'id', id, 'name', name,
                   'phone', phone, 'assigned_to', assigned_to, 'since', visit_date,
                   'code', property_code)
            from e where open and visit_date < v_today
                     and visit_state in ('asked', 'confirmed', 'moved')
          union all
          select jsonb_build_object('rank', '4', 'kind', 'idle', 'id', id, 'name', name,
                   'phone', phone, 'assigned_to', assigned_to,
                   'since', coalesce(last_touch_at, handled_at, created_at),
                   'code', property_code)
            from e where open and status <> 'new' and next_at is null
                     and coalesce(last_touch_at, handled_at, created_at) < now() - interval '7 days'
         ) u(n)
         order by u.n->>'rank', u.n->>'since'
         limit 40
        ) z), '[]'::jsonb)
  ) into out;

  return out;
end;
$$;


-- ---------------------------------------------------------------------------
-- 10. WHO MAY CALL WHAT
-- ---------------------------------------------------------------------------
-- Postgres grants EXECUTE to PUBLIC by default. Take it away, then give it
-- to the one role that reaches these: the browser's anonymous key. The
-- token check inside each function is the real gate.

revoke all on function public.desk_me(uuid) from public, anon, authenticated;
revoke all on function public.desk_leads(uuid, text, int) from public, anon, authenticated;
revoke all on function public.desk_lead_new(uuid, text, text, text, text, text, text, numeric, int, text, timestamptz, text, boolean) from public, anon, authenticated;
revoke all on function public.desk_lead_log(uuid, bigint, text, text, text, timestamptz, text, text, text) from public, anon, authenticated;
revoke all on function public.desk_lead_next(uuid, bigint, timestamptz, text) from public, anon, authenticated;
revoke all on function public.desk_lead_assign(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.desk_lead_story(uuid, bigint) from public, anon, authenticated;
revoke all on function public.desk_overview(uuid, int) from public, anon, authenticated;

grant execute on function public.desk_me(uuid) to anon;
grant execute on function public.desk_leads(uuid, text, int) to anon;
grant execute on function public.desk_lead_new(uuid, text, text, text, text, text, text, numeric, int, text, timestamptz, text, boolean) to anon;
grant execute on function public.desk_lead_log(uuid, bigint, text, text, text, timestamptz, text, text, text) to anon;
grant execute on function public.desk_lead_next(uuid, bigint, timestamptz, text) to anon;
grant execute on function public.desk_lead_assign(uuid, bigint, text) to anon;
grant execute on function public.desk_lead_story(uuid, bigint) to anon;
grant execute on function public.desk_overview(uuid, int) to anon;

select 'ok: 0011 every client has a next step' as done;
