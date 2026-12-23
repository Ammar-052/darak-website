-- =============================================================================
-- 0016 -- THE CUSTOMER'S SIDE SEES WHAT THE TEAM'S SIDE DOES
-- =============================================================================
-- Two versions of one site (23 December 2026). Until now a buyer who sent an
-- enquiry or asked for a viewing heard nothing from the site again. Their
-- browser now keeps a private key for each thing they send; with it, "My
-- space" shows who has their request, whether the viewing is confirmed and
-- when -- and lets them confirm it, ask for another time, or cancel. The
-- answer lands on the consultant's list as the next thing to do.
--
-- What a key opens: that one request, and only the part a customer should see.
-- Never a phone number, a note between colleagues, or anybody else's request.
--
-- Run after 0015, once, in the Supabase SQL editor. Safe to run again.
-- =============================================================================

begin;

alter table public.enquiries add column if not exists track uuid not null default gen_random_uuid();
create unique index if not exists enquiries_track on public.enquiries (track);

create or replace function public.my_requests(p_tracks uuid[])
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'track', e.track, 'at', e.created_at, 'code', e.property_code, 'form', e.form,
      'stage', case when e.status in ('won', 'lost') then 'closed'
                    when e.visit_state = 'done' then 'visited'
                    when e.visit_date is not null and e.visit_state = 'confirmed' then 'visit'
                    when e.visit_date is not null and e.visit_state in ('asked', 'moved') then 'asked'
                    when e.first_reply_at is not null then 'talking'
                    when coalesce(btrim(e.assigned_to), '') <> '' then 'taken' else 'sent' end,
      'date', e.visit_date, 'time', e.visit_time, 'state', e.visit_state,
      'who', (select jsonb_build_object('ar', p.name_ar, 'en', p.name_en) from public.desk_people p
               where lower(btrim(public.desk_label(p))) = lower(btrim(e.assigned_to)) limit 1),
      -- the consultant wrote that they got in touch: the customer knows if so
      'claims', e.first_reply_at is not null and e.client_contacted is null and e.status not in ('won', 'lost'),
      'called', e.client_contacted, 'said', e.client_said, 'said_at', e.client_said_at) order by e.created_at desc), '[]'::jsonb)
    from public.enquiries e where e.track = any(p_tracks[1:40]);
$$;

create or replace function public.my_request_say(p_track uuid, p_what text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.enquiries; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), ''); v_said text;
begin
  select * into e from public.enquiries where track = p_track for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if e.status in ('won', 'lost') then return jsonb_build_object('ok', false, 'why', 'closed'); end if;
  -- one answer a minute is plenty, and a loop is not a customer
  if e.client_said_at > now() - interval '20 seconds' then return jsonb_build_object('ok', false, 'why', 'wait'); end if;
  if p_what = 'confirm' then
    if e.visit_date is null then return jsonb_build_object('ok', false, 'why', 'novisit'); end if;
    v_said := 'العميل أكّد المعاينة';
  elsif p_what = 'move' then v_said := 'العميل عايز معاد تاني للمعاينة';
  elsif p_what = 'cancel' then v_said := 'العميل لغى المعاينة';
  elsif p_what in ('called', 'notcalled') then
    if e.first_reply_at is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
    update public.enquiries set client_contacted = (p_what = 'called'), client_said_at = now(),
      client_said = case when p_what = 'called' then 'العميل أكّد إن حد كلّمه' else 'العميل بيقول محدش كلّمه' end,
      next_at   = case when p_what = 'called' then next_at else now() end,
      next_step = case when p_what = 'called' then next_step else 'العميل بيقول محدش كلّمه. كلّمه دلوقتي' end
     where id = e.id;
    return jsonb_build_object('ok', true);
  elsif p_what = 'ask' then
    if v_note is null then return jsonb_build_object('ok', false, 'why', 'empty'); end if;
    v_said := 'العميل كتب';
  else return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  v_said := v_said || case when v_note is not null then ': ' || v_note else '' end;
  update public.enquiries set
    client_said = v_said, client_said_at = now(),
    visit_state = case p_what when 'confirm' then 'confirmed' when 'move' then 'moved' when 'cancel' then 'none' else visit_state end,
    next_at   = case when p_what = 'confirm' then next_at else now() end,
    next_step = case when p_what = 'confirm' then next_step else left(v_said, 200) end
  where id = e.id;
  return jsonb_build_object('ok', true);
end;
$$;

-- A customer's form is a plain insert with the public key, which until now
-- could write ANY column: mark their own request as won, or hand it to a
-- consultant. The database now keeps only what a customer may say. (The
-- team's own functions run as their owner, not as 'anon', and pass through.)
create or replace function public.enquiry_clean()
returns trigger language plpgsql as $$
begin
  if current_user = 'anon' then
    new.status := 'new'; new.assigned_to := null; new.handled_at := null; new.next_at := null; new.next_step := null;
    new.touches := 0; new.first_reply_at := null; new.last_touch_at := null; new.lost_reason := null; new.temperature := null;
    new.visit_state := 'asked'; new.visit_note := null; new.created_at := now();
    new.client_said := null; new.client_said_at := null; new.client_contacted := null;
    new.name := left(new.name, 120); new.message := left(new.message, 4000);
  end if;
  return new;
end;
$$;
drop trigger if exists enquiry_clean on public.enquiries;
create trigger enquiry_clean before insert on public.enquiries for each row execute function public.enquiry_clean();

revoke all on function public.my_requests(uuid[]) from public, anon, authenticated;
revoke all on function public.my_request_say(uuid, text, text) from public, anon, authenticated;
grant execute on function public.my_requests(uuid[]) to anon;
grant execute on function public.my_request_say(uuid, text, text) to anon;

commit;
