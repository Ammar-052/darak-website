-- 0010  THE LAST DEAD CALLS
--
-- 0008 gave the desk its own way to read and write leads. It did not cover
-- the request queue or the message threads under it, so three calls on the
-- team page still went through the table-backed path:
--
--     C.requests(200)      -> the queue said "the list could not be read"
--     C.messagesFor(id)    -> an owner thread that never loaded
--     C.say(id, body)      -> a reply that never sent
--     C.decide(id, ...)    -> a decision that never saved
--
-- All four are granted to `authenticated`. Signups are disabled on this
-- project, so no one holds that role and no one can get it. They were not
-- failing intermittently; they could not succeed. The owner's page had the
-- same disease and it was cut out there. This cuts it out here.
--
-- desk_requests and desk_request_decide already exist (0008). What is
-- missing is the thread: reading it, and adding to it.

begin;

-- ---------------------------------------------------------------------
-- 1.  THE THREAD UNDER A REQUEST
--
-- A staff member may read a thread if they may see the request. Anyone on
-- the desk may see requests -- they are the business's own inbox, not
-- somebody's private leads -- so the only check is that the session is
-- real and the request exists.
-- ---------------------------------------------------------------------

-- NOT `stable`. It marks the owner's lines as seen, and Postgres refuses a
-- write inside a STABLE function -- the thread answered 400 and the page
-- said "the messages could not be loaded", which sounded like a network
-- fault and was a one-word declaration bug.
create or replace function public.desk_messages(p_token uuid, p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; out jsonb;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  if not exists (select 1 from public.requests r where r.id = p_id) then
    return jsonb_build_object('ok', false, 'why', 'nosuch');
  end if;

  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]'::jsonb)
    into out
    from public.messages m
   where m.request_id = p_id;

  -- Opening a thread is reading it. The owner's side should stop showing
  -- "waiting on Darak" the moment somebody here has actually looked.
  update public.messages
     set seen_by_staff = true
   where request_id = p_id and sender = 'owner' and not seen_by_staff;

  return jsonb_build_object('ok', true, 'rows', out);
end $$;


-- ---------------------------------------------------------------------
-- 2.  REPLYING
--
-- `sender` is set here, never by the browser. A side that can name itself
-- can impersonate the other one, and an owner reading "Darak said" wants
-- that to have come from Darak.
-- ---------------------------------------------------------------------

create or replace function public.desk_say(p_token uuid, p_id bigint, p_body text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.desk_people; v_id bigint;
begin
  me := public.desk_who(p_token);
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;

  if coalesce(btrim(p_body), '') = '' then
    return jsonb_build_object('ok', false, 'why', 'empty');
  end if;

  if not exists (select 1 from public.requests r where r.id = p_id) then
    return jsonb_build_object('ok', false, 'why', 'nosuch');
  end if;

  insert into public.messages (request_id, sender, author, body, seen_by_staff)
  values (p_id, 'staff', public.desk_label(me), btrim(p_body), true)
  returning id into v_id;

  perform public.desk_note(p_token, 'request-reply', 'request', p_id::text,
            jsonb_build_object('chars', length(btrim(p_body))));

  return jsonb_build_object('ok', true, 'id', v_id);
end $$;


-- ---------------------------------------------------------------------
-- 3.  GRANTS
--
-- Postgres grants EXECUTE to PUBLIC by default, so `public` has to be
-- named in the revoke or the revoke does nothing at all.
-- ---------------------------------------------------------------------

revoke all on function public.desk_messages(uuid, bigint) from public, anon, authenticated;
revoke all on function public.desk_say(uuid, bigint, text)  from public, anon, authenticated;

grant execute on function public.desk_messages(uuid, bigint) to anon;
grant execute on function public.desk_say(uuid, bigint, text)  to anon;

commit;
