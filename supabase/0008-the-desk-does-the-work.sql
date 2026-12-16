-- ===========================================================================
--  0008 -- THE DESK DOES THE WORK
-- ===========================================================================
--
--  Ammar, in as many words:
--
--    «لحد دلوقتي أنا مش شايف إن صفحة الفريق دي صفحة شغل، لحد دلوقتي شايفها
--     صفحة تدريب أو صفحة تقرير، مش صفحة شغل... فين الشغلانة في الصفحة؟
--     كل اللي انا شايفه تقارير وارقام»
--
--  He is right, and the reason is in this schema, not in the CSS.
--
--  0007 built a door the team can actually walk through: pick your name,
--  type the site password, and the database hands back a desk token. Then
--  it gave that token exactly three things to look at -- who is in, how
--  many hours, what happened. Attendance and a log. Reports.
--
--  Every piece of real work -- the enquiries, the viewings, the owners
--  offering units -- sits behind `to authenticated`, which means a Supabase
--  account. Signups are disabled on this project and nobody has one. So a
--  consultant holding a valid desk token could not read one lead, could not
--  take one, could not book one viewing, could not write one line.
--
--  That is why the page reads as a report. It is a report. The door opens
--  onto the clock and nothing else.
--
--  This file gives the desk token the work. Same rules as the rest of the
--  system, enforced in the database rather than in the browser:
--
--    * you see your own leads, and anything nobody has taken
--    * may_see_all sees everybody's
--    * you may edit your own and the free ones
--    * may_edit_others edits anyone's
--    * every change writes a line into desk_actions, under your name
--
--  That last one matters twice. It is the audit trail, and it is also what
--  finally puts something in the owner's log other than "signed in".
-- ===========================================================================


-- ===========================================================================
-- 1. WHO IS HOLDING THIS TOKEN, AND WHAT ARE THEY ALLOWED TO DO
-- ===========================================================================
-- One lookup, reused by everything below. Returning the whole row rather
-- than a boolean keeps the permission test and the person's name in the
-- same query, so a function cannot accidentally check one person's rights
-- and write another person's name.

create or replace function public.desk_who(p_token uuid)
returns public.desk_people
language sql stable security definer set search_path = public as $$
  select p.*
    from public.desk_sessions s
    join public.desk_people   p on p.id = s.person
   where s.token = p_token
     and s.signed_out_at is null
     and p.active;
$$;
revoke all on function public.desk_who(uuid) from public, anon, authenticated;


-- WHAT NAME DOES THIS PERSON'S WORK GET FILED UNDER
--
-- Most of the fourteen are listing consultants and carry an agent_name --
-- the exact string that appears on a unit. Ammar does not; he is the owner,
-- not a consultant, so his agent_name is null. The first draft of this file
-- used agent_name directly, which meant the owner could not take a single
-- lead: desk_lead_take refused him with 'noagent' in his own business.
--
-- A lead's assigned_to is just "whose desk is this on". It does not have to
-- be a listing name. So fall back to the person's own name, and finally to
-- their id, which always exists.

create or replace function public.desk_label(p_me public.desk_people)
returns text
language sql immutable as $$
  select coalesce(nullif(btrim(p_me.agent_name), ''),
                  nullif(btrim(p_me.name_ar), ''),
                  p_me.id);
$$;
revoke all on function public.desk_label(public.desk_people) from public, anon, authenticated;


-- May this person touch a row assigned to `p_assigned`?
-- Unassigned work is fair game for everybody; that is how a lead that comes
-- in at nine at night gets picked up by whoever is awake.

create or replace function public.desk_touch(p_me public.desk_people, p_assigned text)
returns boolean
language sql immutable as $$
  select case
    when p_me is null then false
    when p_me.may_edit_others then true
    when p_assigned is null or btrim(p_assigned) = '' then true
    else lower(btrim(p_assigned)) = lower(btrim(public.desk_label(p_me)))
  end;
$$;
revoke all on function public.desk_touch(public.desk_people, text) from public, anon, authenticated;


-- ===========================================================================
-- 2. WHAT AM I SUPPOSED TO BE DOING TODAY
-- ===========================================================================
-- The page opens on this. Not a chart -- four lists, each one a thing a
-- person picks up and deals with.
--
--   visits  viewings booked for today, in time order
--   fresh   leads nobody has answered yet
--   mine    the ones I am already working
--   stale   mine, untouched for three days, which is how a lead dies
--
-- "Today" is Cairo's today. A viewing at 10am is not tomorrow's problem
-- because a server in Frankfurt is an hour behind.

create or replace function public.desk_today(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me    public.desk_people;
  today date;
  mine  text;
  v_visits jsonb; v_fresh jsonb; v_mine jsonb; v_stale jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  today := (now() at time zone 'Africa/Cairo')::date;
  mine  := lower(btrim(public.desk_label(me)));

  with seen as (
    select e.* from public.enquiries e
     where me.may_see_all
        or e.assigned_to is null
        or btrim(e.assigned_to) = ''
        or lower(btrim(e.assigned_to)) = mine
  )
  select
    coalesce((select jsonb_agg(to_jsonb(x) order by x.visit_time nulls last, x.id)
                from (select id, name, phone, property_code, visit_time,
                             visit_state, assigned_to, status, message
                        from seen
                       where visit_date = today
                         and visit_state in ('asked','confirmed','moved')) x), '[]'::jsonb),
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc)
                from (select id, name, phone, property_code, created_at,
                             purpose, type, budget, beds, message, form
                        from seen
                       where status = 'new'
                         and (assigned_to is null or btrim(assigned_to) = '')
                       limit 40) x), '[]'::jsonb),
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc)
                from (select id, name, phone, property_code, created_at, status,
                             visit_date, visit_time, visit_state, message
                        from seen
                       where status in ('new','working','viewing','offer')
                         and lower(btrim(coalesce(assigned_to,''))) = mine
                       limit 60) x), '[]'::jsonb),
    coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at)
                from (select id, name, phone, created_at, status, assigned_to
                        from seen
                       where status in ('new','working')
                         and coalesce(handled_at, created_at) < now() - interval '3 days'
                       limit 40) x), '[]'::jsonb)
    into v_visits, v_fresh, v_mine, v_stale;

  return jsonb_build_object(
    'ok', true,
    'person',  me.id,
    'agent',   public.desk_label(me),
    'day',     today,
    'visits',  v_visits,
    'fresh',   v_fresh,
    'mine',    v_mine,
    'stale',   v_stale,
    'may', jsonb_build_object(
      'see_all',     me.may_see_all,
      'edit_others', me.may_edit_others,
      'del',         me.may_delete,
      'exp',         me.may_export)
  );
end;
$$;


-- ===========================================================================
-- 3. THE FULL LIST, WHEN TODAY IS NOT ENOUGH
-- ===========================================================================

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
             e.visit_date, e.visit_time, e.visit_state, e.visit_note,
             e.status, e.assigned_to, e.handled_at,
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


-- ===========================================================================
-- 4. SOMEBODY JUST RANG
-- ===========================================================================
-- The single most important button on a broker's desk, and the site did not
-- have it. A buyer phones, or walks in, and until now there was nowhere to
-- put them -- so they lived in a notebook, or in one person's head, and the
-- office learned about them when that person went on holiday.
--
-- It lands assigned to whoever wrote it down. They answered the phone.

create or replace function public.desk_lead_add(
  p_token uuid,
  p_name  text,
  p_phone text,
  p_message text default null,
  p_property_code text default null,
  p_purpose text default null,
  p_type text default null,
  p_budget numeric default null,
  p_beds int default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_id bigint;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if coalesce(btrim(p_name), '') = '' and coalesce(btrim(p_phone), '') = '' then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;

  insert into public.enquiries
    (form, name, phone, message, property_code, purpose, type, budget, beds,
     status, assigned_to, handled_at, lang, visit_state)
  values
    ('desk', nullif(btrim(p_name), ''), nullif(btrim(p_phone), ''),
     nullif(btrim(p_message), ''), nullif(btrim(p_property_code), ''),
     nullif(btrim(p_purpose), ''), nullif(btrim(p_type), ''),
     p_budget, p_beds,
     'working', public.desk_label(me), now(), 'ar',
     /* The column defaults to 'asked' because every other way a row gets
        here is a visitor clicking "I want to see this". A consultant
        writing down a phone call has not been asked for a viewing, and a
        lead that claims it was is a viewing nobody turns up to. */
     'none')
  returning id into v_id;

  perform public.desk_note(p_token, 'lead-add', 'enquiry', v_id::text,
                           jsonb_build_object('by', me.id));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;


-- ===========================================================================
-- 5. TAKING, MOVING, BOOKING
-- ===========================================================================

create or replace function public.desk_lead_take(p_token uuid, p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_now text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  select assigned_to into v_now from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v_now) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  update public.enquiries
     set assigned_to = public.desk_label(me),
         status      = case when status = 'new' then 'working' else status end,
         handled_at  = now()
   where id = p_id;

  perform public.desk_note(p_token, 'lead-take', 'enquiry', p_id::text,
                           jsonb_build_object('from', v_now));
  return jsonb_build_object('ok', true);
end;
$$;


create or replace function public.desk_lead_move(p_token uuid, p_id bigint, p_status text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_now text; v_was text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_status not in ('new','working','viewing','offer','won','lost') then
    return jsonb_build_object('ok', false, 'why', 'badstatus');
  end if;

  select assigned_to, status into v_now, v_was from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v_now) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  update public.enquiries
     set status = p_status, handled_at = now()
   where id = p_id;

  perform public.desk_note(p_token, 'lead-move', 'enquiry', p_id::text,
                           jsonb_build_object('from', v_was, 'to', p_status));
  return jsonb_build_object('ok', true);
end;
$$;


-- A viewing is the moment the whole business turns on, so it gets its own
-- call rather than being four more arguments on the one above.

create or replace function public.desk_lead_visit(
  p_token uuid,
  p_id    bigint,
  p_date  date  default null,
  p_time  text  default null,
  p_state text  default null,
  p_note  text  default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_now text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_state is not null
     and p_state not in ('asked','confirmed','moved','done','no_show','none') then
    return jsonb_build_object('ok', false, 'why', 'badstate');
  end if;

  select assigned_to into v_now from public.enquiries where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v_now) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  update public.enquiries
     set visit_date  = coalesce(p_date,  visit_date),
         visit_time  = coalesce(nullif(btrim(p_time), ''), visit_time),
         visit_state = coalesce(p_state, visit_state),
         visit_note  = coalesce(nullif(btrim(p_note), ''), visit_note),
         /* Booking a viewing IS moving the lead to 'viewing'. Making
            somebody do both is how the two drift apart. */
         status      = case when coalesce(p_state, '') in ('asked','confirmed','moved')
                              and status in ('new','working')
                            then 'viewing' else status end,
         handled_at  = now()
   where id = p_id;

  perform public.desk_note(p_token, 'lead-visit', 'enquiry', p_id::text,
                           jsonb_build_object('date', p_date, 'state', p_state));
  return jsonb_build_object('ok', true);
end;
$$;


-- ===========================================================================
-- 6. OWNERS OFFERING UNITS
-- ===========================================================================
-- The other half of the desk. Somebody with a flat fills in the form; until
-- a consultant looks at it and says yes or no, it is nothing.

create or replace function public.desk_requests(
  p_token uuid, p_which text default 'open', p_limit int default 100)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me public.desk_people; mine text; out jsonb;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  mine := lower(btrim(public.desk_label(me)));

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
    into out
    from (
      select r.id, r.ref, r.created_at, r.name, r.phone, r.purpose, r.type,
             r.city, r.phase, r.model, r.area, r.beds, r.baths, r.finishing,
             r.budget, r.photos, r.summary, r.message,
             r.stage, r.note, r.assigned_to, r.listing_code,
             public.desk_touch(me, r.assigned_to) as may_edit
        from public.requests r
       where (me.may_see_all
              or r.assigned_to is null
              or btrim(r.assigned_to) = ''
              or lower(btrim(r.assigned_to)) = mine)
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


create or replace function public.desk_request_decide(
  p_token uuid, p_id bigint, p_stage text, p_note text default null,
  p_listing_code text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_now text; v_was text;
begin
  me := public.desk_who(p_token);
  if me is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_stage not in ('sent','checking','listed','declined') then
    return jsonb_build_object('ok', false, 'why', 'badstage');
  end if;

  select assigned_to, stage into v_now, v_was from public.requests where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not public.desk_touch(me, v_now) then
    return jsonb_build_object('ok', false, 'why', 'nottheirs');
  end if;

  update public.requests
     set stage        = p_stage,
         note         = coalesce(nullif(btrim(p_note), ''), note),
         listing_code = coalesce(nullif(btrim(p_listing_code), ''), listing_code),
         assigned_to  = coalesce(nullif(btrim(assigned_to), ''), public.desk_label(me)),
         decided_at   = now(),
         decided_by   = public.desk_label(me)
   where id = p_id;

  perform public.desk_note(p_token, 'request-decide', 'request', p_id::text,
                           jsonb_build_object('from', v_was, 'to', p_stage));
  return jsonb_build_object('ok', true);
end;
$$;


-- ===========================================================================
-- 7. GRANTS
-- ===========================================================================
-- Same reasoning as 0007: the desk token IS the credential, so these are
-- reachable with the publishable key and every one of them refuses on the
-- first line if the token is not a live session. The helpers above are NOT
-- granted -- they are for these functions to call, not for a browser.
--
-- And remember what bit us last time: Postgres grants EXECUTE to PUBLIC by
-- default, so `revoke ... from anon` alone leaves the function wide open.
-- Every revoke here names `public` first.

grant execute on function public.desk_today(uuid)                        to anon, authenticated;
grant execute on function public.desk_leads(uuid, text, int)             to anon, authenticated;
grant execute on function public.desk_lead_add(uuid, text, text, text, text, text, text, numeric, int)
                                                                         to anon, authenticated;
grant execute on function public.desk_lead_take(uuid, bigint)            to anon, authenticated;
grant execute on function public.desk_lead_move(uuid, bigint, text)      to anon, authenticated;
grant execute on function public.desk_lead_visit(uuid, bigint, date, text, text, text)
                                                                         to anon, authenticated;
grant execute on function public.desk_requests(uuid, text, int)          to anon, authenticated;
grant execute on function public.desk_request_decide(uuid, bigint, text, text, text)
                                                                         to anon, authenticated;


-- ===========================================================================
-- 8. THE TWO PASSWORDS
-- ===========================================================================
-- Deliberately not in this file. A password committed to a repository is a
-- published password, whatever the repository's settings say today.
--
-- They are set by running these two lines once, with real words in place of
-- the capitals:
--
--   select public.set_site_secret('site',  'THE-ONE-THE-WHOLE-TEAM-TYPES');
--   select public.set_site_secret('owner', 'A-DIFFERENT-ONE-ONLY-AMMAR-HAS');
--
-- Until they are set, desk_in returns {ok:false, why:'notset'} and every
-- function in this file refuses, because there is no live session to hold a
-- token. Nothing breaks; the site falls back to the old local check and
-- records nothing.
-- ===========================================================================
