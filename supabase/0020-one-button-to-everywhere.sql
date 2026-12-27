-- =============================================================================
-- 0020  ONE BUTTON TO EVERYWHERE, AND THE SITE WATCHES ITSELF   27 December 2026
-- =============================================================================
-- Ammar: "When I have the advertisement on my website, you can just click a
-- button and it will go straight away with the same details to the websites or
-- the application or whatever that I linked it to. I can choose if it goes here
-- or there, or just here and not there, and if it's a special advertisement or
-- not." And: "create the system to just make sure that it works properly".
--
--   1. ANY NUMBER OF SITES. The four that were fixed in the code become a list
--      the owner edits. Each site is reached in one of three ways:
--        hand  a person puts it there, with everything laid out ready to copy
--        feed  the site reads a file of ours by itself (how Bayut, dubizzle and
--              Property Finder take adverts from an office's own system)
--        hook  we send the advert to an address the owner pasted, the moment it
--              is ready (Make, Zapier, or any system that accepts one). This is
--              how a Facebook page and Instagram get a post without a wait.
--   2. PER UNIT, PER SITE: does it go there, and plain or special.
--   3. WHAT IS TRUE NOW is worked out, never typed: not sent, sent, changed here
--      since it was sent, sold here and still up there.
--   4. Nothing is called "sent" unless the other side answered, or a person said
--      they put it there, by name.
--   5. FAULTS: a page that breaks in somebody's hand reports itself. No names,
--      no phone numbers, no addresses: which page, and what went wrong.
--
-- No key, password or token of another company is stored here. A feed holds what
-- the public site already shows, and nothing about the owner of a unit.
-- Safe to run again.
-- =============================================================================

begin;

do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then raise notice 'pg_net is not here: sending by itself stays off (%)', sqlerrm;
end $$;

-- -----------------------------------------------------------------------------
-- 1. THE SITES
-- -----------------------------------------------------------------------------
alter table public.channel_links drop constraint if exists channel_links_channel_check;
alter table public.channel_links
  add column if not exists name_ar    text,
  add column if not exists name_en    text,
  add column if not exists way        text        not null default 'hand',
  add column if not exists shape      text,
  add column if not exists home       text,
  add column if not exists hook_url   text,
  add column if not exists feed_key   uuid        not null default gen_random_uuid(),
  add column if not exists levels     jsonb       not null default '[]'::jsonb,
  add column if not exists shown      boolean     not null default true,
  add column if not exists preset     boolean     not null default false,
  add column if not exists sort       int         not null default 50,
  add column if not exists try_req    bigint,
  add column if not exists try_at     timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists updated_by text;
alter table public.channel_links drop constraint if exists channel_links_way_check;
alter table public.channel_links add constraint channel_links_way_check check (way in ('hand', 'feed', 'hook'));

insert into public.channel_links (channel) values ('propertyfinder'), ('bayut'), ('dubizzle'), ('aqarmap'), ('facebook'), ('instagram') on conflict (channel) do nothing;

update public.channel_links l set name_ar = v.ar, name_en = v.en, home = v.home, shape = v.shape, levels = v.levels, sort = v.sort
  from (values
    ('propertyfinder', 'بروبرتي فايندر', 'Property Finder', 'https://www.propertyfinder.eg', 'propertyfinder', '[{"k":"featured","ar":"مميّز","en":"Featured"},{"k":"premium","ar":"بريميوم","en":"Premium"}]'::jsonb, 10),
    ('bayut',          'بيوت',           'Bayut',           'https://www.bayut.eg',          'bayut',          '[{"k":"featured","ar":"مميّز","en":"Featured"}]'::jsonb, 20),
    ('dubizzle',       'دوبيزل',         'Dubizzle',        'https://www.dubizzle.com.eg',   'bayut',          '[{"k":"featured","ar":"مميّز","en":"Featured"}]'::jsonb, 30),
    ('aqarmap',        'عقار ماب',       'Aqarmap',         'https://aqarmap.com.eg',        null,             '[{"k":"featured","ar":"مميّز","en":"Featured"}]'::jsonb, 40),
    ('facebook',       'فيسبوك',         'Facebook',        'https://www.facebook.com/VillamadinatyDarak', null, '[]'::jsonb, 50),
    ('instagram',      'إنستجرام',       'Instagram',       'https://www.instagram.com/darak_madinaty/',   null, '[]'::jsonb, 60)
  ) as v(ch, ar, en, home, shape, levels, sort)
 where l.channel = v.ch and l.name_ar is null;

alter table public.unit_channels drop constraint if exists unit_channels_state_check;
alter table public.unit_channels add constraint unit_channels_state_check
  check (state in ('waiting', 'queued', 'sending', 'sent', 'failed', 'removed'));
alter table public.unit_channels
  add column if not exists level   text,
  add column if not exists url     text,
  add column if not exists sent_at timestamptz,
  add column if not exists sent_by text,
  add column if not exists face    text,
  add column if not exists req     bigint;
create index if not exists unit_channels_state_idx on public.unit_channels (state);
create index if not exists unit_channels_req_idx on public.unit_channels (req) where req is not null;


-- -----------------------------------------------------------------------------
-- 2. WHAT IS TRUE NOW
-- -----------------------------------------------------------------------------
-- What an outside site would show of this unit. When it changes, whatever was
-- sent before is out of date.
create or replace function public.unit_face(u public.units)
returns text language sql immutable as $$
  select md5((coalesce(u.data, '{}'::jsonb) - array['added', 'check', 'ref', 'tier', 'tier_until', 'nimg', 'said', 'agent'])::text
             || '|' || coalesce(u.desc_ar, '') || '|' || coalesce(u.desc_en, ''));
$$;

create or replace function public.unit_is_up(p_status text)
returns boolean language sql immutable as $$ select p_status in ('live', 'reserved'); $$;

--  wait     goes out as soon as the unit is published on our own site
--  do       a person should put it there
--  file     in the file the other site reads
--  sending  on its way, no answer yet
--  failed   the other side refused, or did not answer
--  ok       it is there, with the details we have now
--  old      it is there, with details we have changed since
--  down     it is still there and should not be
--  off      nothing to do
create or replace function public.spread_need(c public.unit_channels, u public.units, l public.channel_links)
returns text language sql stable as $$
  select case
    when l.way = 'feed' and l.connected then
      case when c.wanted and public.unit_is_up(u.status) then 'file' when c.wanted and u.status in ('draft', 'review') then 'wait'
           else 'off' end
    when c.state = 'sent' and not (c.wanted and public.unit_is_up(u.status)) then 'down'
    when c.state = 'sent' and c.face is distinct from public.unit_face(u) then 'old'
    when c.state = 'sent' then 'ok'
    when not c.wanted then 'off'
    when not public.unit_is_up(u.status) then case when u.status in ('draft', 'review') then 'wait' else 'off' end
    when c.state in ('sending', 'failed') then c.state
    else 'do' end;
$$;


-- -----------------------------------------------------------------------------
-- 3. SENDING
-- -----------------------------------------------------------------------------
create or replace function public.spread_post(p_url text, p_body jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if p_url is null or p_url !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/|$)' then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, timeout_milliseconds := 15000)' into v using p_url, p_body;
  return v;
exception when others then return null;
end;
$$;

create or replace function public.unit_photo_url(d jsonb, v text)
returns text language sql immutable as $$
  select case when v like 'http%' then v when position('/' in v) > 0 then 'https://darakmadinaty.com/' || ltrim(v, '/')
              when coalesce(d->>'pref', '') = '' then null
              else 'https://static.shared.propertyfinder.eg/media/images/listing/' || (d->>'pref') || '/' || v || '/original.jpg' end;
$$;

-- One advert, the way another system wants to be handed it: plain names, plain
-- values, links that open, and the post already written.
create or replace function public.unit_card(u public.units, p_level text default null)
returns jsonb language plpgsql stable set search_path = public as $$
declare d jsonb := u.data; v_price numeric; v_rent boolean := (d->>'purpose') like 'rent%'; v_link text := 'https://darakmadinaty.com/property.html?code=' || u.code; v_place text; v_photos jsonb;
begin
  v_price := coalesce(public.unit_num(d->>'price'), public.unit_num(d->'rent'->>'monthly'), public.unit_num(d->'installment'->>'total'));
  v_place := case d->>'city' when 'madinaty' then 'مدينتي' when 'noor' then 'مدينة نور' when 'southmed' then 'ساوث ميد' when 'celia' then 'سيليا' when 'rehab' then 'الرحاب' when 'newcairo' then 'القاهرة الجديدة' else coalesce(d->>'city', '') end;
  select coalesce(jsonb_agg(public.unit_photo_url(d, x.v) order by x.o) filter (where public.unit_photo_url(d, x.v) is not null), '[]'::jsonb) into v_photos
    from jsonb_array_elements_text(coalesce(d->'imgs', '[]'::jsonb)) with ordinality x(v, o);
  return jsonb_strip_nulls(jsonb_build_object(
    'code', u.code, 'link', v_link, 'for', case when v_rent then 'rent' else 'sale' end, 'purpose', d->>'purpose', 'type', d->>'type',
    'title_ar', d->>'title_ar', 'title_en', d->>'title_en', 'text_ar', u.desc_ar, 'text_en', u.desc_en,
    'price', case when coalesce((d->>'ask')::text, '') = 'true' then null else v_price end, 'currency', 'EGP', 'per', case when v_rent then 'month' end,
    'area', public.unit_num(d->>'area'), 'beds', public.unit_num(d->>'beds'), 'baths', public.unit_num(d->>'baths'), 'floor', d->>'floor',
    'finishing', d->>'finishing', 'furnished', d->>'furnished', 'view', d->>'view', 'city', d->>'city', 'place_ar', concat_ws('، ', nullif(d->>'phase', ''), nullif(v_place, '')),
    'group', nullif(d->>'phase', ''), 'features', d->'amenities', 'photos', v_photos, 'photo', v_photos->0, 'special', p_level is not null, 'level', p_level,
    'post_ar', concat_ws(E'\n', d->>'title_ar', case when v_place <> '' then concat_ws(' · ', v_place, nullif(d->>'phase', '')) end,
       nullif(concat_ws(' · ', (d->>'area') || ' م²', case when coalesce(d->>'beds', '0') <> '0' then (d->>'beds') || ' غرف' end), ''),
       case when coalesce(d->>'ask', '') = 'true' or v_price is null then 'السعر عند الطلب' else 'السعر: ' || to_char(v_price, 'FM999,999,999,999') || ' ج.م' || case when v_rent then ' في الشهر' else '' end end,
       'التفاصيل وكل الصور: ' || v_link)));
end;
$$;

create or replace function public.spread_send(p_code bigint, p_channel text, p_event text, p_by text)
returns text language plpgsql security definer set search_path = public as $$
declare c public.unit_channels; u public.units; l public.channel_links; v bigint;
begin
  select * into l from public.channel_links where channel = p_channel; select * into u from public.units where code = p_code;
  select * into c from public.unit_channels where code = p_code and channel = p_channel for update;
  if l.channel is null or u.code is null or c.code is null or l.way <> 'hook' or not l.connected then return 'nolink'; end if;
  v := public.spread_post(l.hook_url, jsonb_build_object('event', p_event, 'site', p_channel, 'unit', public.unit_card(u, c.level)));
  update public.unit_channels set req = v, state = case when v is null then 'failed' when p_event = 'down' then 'removed' else 'sending' end,
         note = case when v is null then 'nonet' end, face = case when p_event = 'down' then null else public.unit_face(u) end,
         sent_by = p_by, sent_at = case when p_event = 'down' then sent_at else now() end, updated_at = now()
   where code = p_code and channel = p_channel;
  return case when v is null then 'failed' else 'sending' end;
end;
$$;

-- The answers that came back since anybody last looked.
create or replace function public.spread_settle()
returns void language plpgsql security definer set search_path = public as $$
begin
  if to_regclass('net._http_response') is not null then
    execute $q$ update public.unit_channels c set
         state = case when c.state = 'removed' then 'removed' when r.status_code between 200 and 299 then 'sent' else 'failed' end,
         note = case when r.status_code between 200 and 299 then null else left(coalesce(r.status_code::text, r.error_msg, 'timeout'), 200) end, req = null
       from net._http_response r where r.id = c.req and c.req is not null $q$;
  end if;
  update public.unit_channels set state = 'failed', note = 'noanswer', req = null where state = 'sending' and sent_at < now() - interval '10 minutes';
end;
$$;

-- "It goes straight away": publishing a unit on our site sends it to every site
-- it was ticked for, and taking it off our site tells them so.
create or replace function public.units_spread()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if public.unit_is_up(new.status) = public.unit_is_up(old.status) then return new; end if;
  for r in select c.channel, c.state from public.unit_channels c join public.channel_links l on l.channel = c.channel
            where c.code = new.code and l.way = 'hook' and l.connected and c.wanted loop
    if public.unit_is_up(new.status) and r.state not in ('sent', 'sending') then perform public.spread_send(new.code, r.channel, 'new', new.updated_by);
    elsif not public.unit_is_up(new.status) and r.state in ('sent', 'sending') then perform public.spread_send(new.code, r.channel, 'down', new.updated_by); end if;
  end loop;
  return new;
exception when others then return new;   -- a site that is down must never stop our own from saving
end;
$$;
drop trigger if exists units_spread on public.units;
create trigger units_spread after update of status on public.units for each row execute function public.units_spread();


-- -----------------------------------------------------------------------------
-- 4. WHAT THE PAGE CALLS
-- -----------------------------------------------------------------------------
create or replace function public.spread_links(p_owner boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', l.channel, 'ar', coalesce(l.name_ar, l.channel), 'en', coalesce(l.name_en, l.name_ar, l.channel), 'way', l.way, 'shape', l.shape,
           'home', l.home, 'on', l.connected, 'levels', l.levels, 'shown', l.shown, 'preset', l.preset, 'note', l.note, 'since', l.connected_at,
           'hook', case when p_owner then l.hook_url end, 'key', case when p_owner then l.feed_key end)) order by l.sort, l.channel), '[]'::jsonb)
    from public.channel_links l where l.shown or p_owner;
$$;

-- p_code: one unit, for its form. Without it: every unit that has something out
-- there or on its way.
create or replace function public.desk_spread(p_token uuid, p_code bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token);
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  perform public.spread_settle();
  return jsonb_build_object('ok', true, 'may', me.may_publish, 'owner', me.role = 'owner', 'links', public.spread_links(me.role = 'owner'),
    'rows', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('code', c.code, 'ch', c.channel, 'on', c.wanted, 'need', public.spread_need(c, u, l), 'level', c.level, 'url', c.url,
        'at', c.sent_at, 'who', (select p.name_ar from public.desk_people p where p.id = c.sent_by), 'who_en', (select p.name_en from public.desk_people p where p.id = c.sent_by),
        'note', c.note, 'status', u.status, 'title', case when p_code is null then u.data->>'title_ar' end)) order by u.updated_at desc)
      from public.unit_channels c join public.units u on u.code = c.code join public.channel_links l on l.channel = c.channel
     where (p_code is null or c.code = p_code) and (l.shown or c.state = 'sent') and (p_code is not null or public.spread_need(c, u, l) <> 'off')), '[]'::jsonb));
end;
$$;

-- Where these units go. p_to: {"bayut": {"on": true, "level": "featured"}}.
-- A site that is not named is left as it is. p_go: send now what can go now.
create or replace function public.desk_spread_set(p_token uuid, p_codes bigint[], p_to jsonb, p_go boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token); v_code bigint; u public.units; l public.channel_links; c public.unit_channels; k text; v jsonb; v_on boolean; v_lv text; v_need text; v_short jsonb := '[]'::jsonb; v_n int := 0; v_sent int := 0; v_miss jsonb;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if not me.may_publish then return jsonb_build_object('ok', false, 'why', 'nopublish'); end if;
  if coalesce(array_length(p_codes, 1), 0) = 0 or jsonb_typeof(p_to) is distinct from 'object' then return jsonb_build_object('ok', false, 'why', 'nothing'); end if;
  if array_length(p_codes, 1) > 50 then return jsonb_build_object('ok', false, 'why', 'toomany'); end if;
  for v_code in select distinct x from unnest(p_codes) x order by x loop
    select * into u from public.units where code = v_code;
    if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
    v_miss := public.unit_missing(u.data);
    for k, v in select * from jsonb_each(p_to) loop
      select * into l from public.channel_links where channel = k and shown; if not found then continue; end if;
      v_on := coalesce(v->>'on', '') = 'true';
      if v_on and v_miss <> '[]'::jsonb then
        if not v_short @> jsonb_build_array(jsonb_build_object('code', v_code)) then v_short := v_short || jsonb_build_object('code', v_code, 'missing', v_miss); end if;
        continue;
      end if;
      v_lv := (select x->>'k' from jsonb_array_elements(l.levels) x where x->>'k' = v->>'level');
      insert into public.unit_channels as z (code, channel, wanted, featured, level, state, updated_at, updated_by) values (v_code, k, v_on, v_lv is not null, v_lv, case when v_on then 'waiting' else 'removed' end, now(), me.id)
        on conflict (code, channel) do update set wanted = excluded.wanted, featured = excluded.featured, level = excluded.level, updated_at = now(), updated_by = me.id,
          face = case when z.level is distinct from excluded.level and z.state = 'sent' then 'level' else z.face end,
          state = case when z.state in ('sent', 'sending') then z.state when z.state = 'failed' and excluded.wanted then 'failed' else excluded.state end;
      select * into c from public.unit_channels where code = v_code and channel = k; v_n := v_n + 1;
      v_need := public.spread_need(c, u, l);
      if p_go and l.way = 'hook' and l.connected then
        if v_need in ('do', 'failed') then perform public.spread_send(v_code, k, 'new', me.id); v_sent := v_sent + 1;
        elsif v_need = 'old' then perform public.spread_send(v_code, k, 'change', me.id); v_sent := v_sent + 1;
        elsif v_need = 'down' then perform public.spread_send(v_code, k, 'down', me.id); v_sent := v_sent + 1; end if;
      end if;
    end loop;
    insert into public.unit_history (code, person, what, changes) values (v_code, me.id, 'channels', p_to);
  end loop;
  perform public.desk_note(p_token, 'unit-channels', 'unit', p_codes[1]::text, jsonb_build_object('n', array_length(p_codes, 1), 'to', (select jsonb_agg(z.key) from jsonb_each(p_to) z where z.value->>'on' = 'true')));
  return jsonb_build_object('ok', true, 'set', v_n, 'sent', v_sent, 'short', v_short);
end;
$$;

-- A person put it there, corrected it there, or took it down. Their name stays
-- on it. A site we send to by itself is not ticked by hand.
create or replace function public.desk_spread_mark(p_token uuid, p_code bigint, p_channel text, p_what text, p_url text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token); u public.units; c public.unit_channels; l public.channel_links; v_url text := nullif(left(btrim(coalesce(p_url, '')), 500), '');
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if p_what not in ('there', 'fixed', 'gone', 'undo') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  select * into u from public.units where code = p_code; select * into l from public.channel_links where channel = p_channel;
  if u.code is null or l.channel is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if not (me.may_publish or public.desk_touch(me, u.agent) or coalesce(me.main_job, '') = 'ads') then return jsonb_build_object('ok', false, 'why', 'notyours'); end if;
  if v_url is not null and v_url !~* '^https?://[^[:space:]]+\.[^[:space:]]+$' then return jsonb_build_object('ok', false, 'why', 'badlink'); end if;
  select * into c from public.unit_channels where code = p_code and channel = p_channel for update;
  if c.code is null and p_what <> 'there' then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if p_what in ('there', 'fixed') and not public.unit_is_up(u.status) then return jsonb_build_object('ok', false, 'why', 'notlive'); end if;
  if p_what = 'there' then
    insert into public.unit_channels as z (code, channel, wanted, state, url, sent_at, sent_by, face, updated_at, updated_by) values (p_code, p_channel, true, 'sent', v_url, now(), me.id, public.unit_face(u), now(), me.id)
      on conflict (code, channel) do update set wanted = true, state = 'sent', url = coalesce(excluded.url, z.url), sent_at = now(), sent_by = me.id, face = excluded.face, note = null, req = null, updated_at = now(), updated_by = me.id;
  elsif p_what = 'fixed' then
    if c.state <> 'sent' then return jsonb_build_object('ok', false, 'why', 'notthere'); end if;
    update public.unit_channels set face = public.unit_face(u), url = coalesce(v_url, url), sent_at = now(), sent_by = me.id, updated_at = now(), updated_by = me.id where code = p_code and channel = p_channel;
  elsif p_what = 'gone' then
    if c.state <> 'sent' then return jsonb_build_object('ok', false, 'why', 'notthere'); end if;
    update public.unit_channels set state = 'removed', wanted = case when public.unit_is_up(u.status) then false else wanted end, url = null, face = null, updated_at = now(), updated_by = me.id where code = p_code and channel = p_channel;
  else
    update public.unit_channels set state = 'waiting', url = null, face = null, sent_at = null, sent_by = null, note = null, updated_at = now(), updated_by = me.id where code = p_code and channel = p_channel;
  end if;
  perform public.desk_note(p_token, case p_what when 'gone' then 'ad-down' when 'undo' then 'ad-undo' else 'ad-out' end, 'unit', p_code::text, jsonb_strip_nulls(jsonb_build_object('site', l.name_ar, 'site_en', l.name_en, 'url', v_url, 'fixed', case when p_what = 'fixed' then true end)));
  return jsonb_build_object('ok', true);
end;
$$;

-- The list of sites is the owner's. A new one is any site or app at all.
create or replace function public.desk_site_save(p_token uuid, p_channel text, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token); l public.channel_links; v_id text := nullif(btrim(coalesce(p_channel, '')), ''); v_ar text; v_way text; v_home text; v_hook text; v_on boolean; v_lv jsonb;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if v_id is not null then select * into l from public.channel_links where channel = v_id for update; if not found then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if; end if;
  v_ar := nullif(left(btrim(coalesce(p->>'ar', l.name_ar, '')), 40), ''); v_way := coalesce(nullif(p->>'way', ''), l.way, 'hand');
  v_home := case when p ? 'home' then nullif(left(btrim(p->>'home'), 300), '') else l.home end; v_hook := case when p ? 'hook' then nullif(left(btrim(p->>'hook'), 500), '') else l.hook_url end;
  if v_ar is null then return jsonb_build_object('ok', false, 'why', 'noname'); end if;
  if v_way not in ('hand', 'feed', 'hook') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  if v_home is not null and v_home !~* '^https?://[^[:space:]]+\.[^[:space:]]+$' then return jsonb_build_object('ok', false, 'why', 'badlink'); end if;
  if v_hook is not null and v_hook !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$' then return jsonb_build_object('ok', false, 'why', 'badhook'); end if;
  v_on := case when p ? 'on' then coalesce(p->>'on', '') = 'true' else coalesce(l.connected, false) end and v_way <> 'hand';
  if v_on and v_way = 'hook' and v_hook is null then return jsonb_build_object('ok', false, 'why', 'nohook'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', case when x.v ? 'k' and x.v->>'k' ~ '^[a-z0-9_]{1,20}$' then x.v->>'k' else 'l' || x.o end, 'ar', left(btrim(x.v->>'ar'), 30), 'en', left(btrim(coalesce(nullif(x.v->>'en', ''), x.v->>'ar')), 30)) order by x.o), '[]'::jsonb) into v_lv
    from jsonb_array_elements(case when jsonb_typeof(p->'levels') = 'array' then p->'levels' else coalesce(l.levels, '[]'::jsonb) end) with ordinality x(v, o) where btrim(coalesce(x.v->>'ar', '')) <> '' and x.o <= 5;
  if v_id is null then
    if (select count(*) from public.channel_links) >= 30 then return jsonb_build_object('ok', false, 'why', 'toomany'); end if;
    v_id := 'x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    insert into public.channel_links (channel, sort) values (v_id, 70);
  end if;
  update public.channel_links set name_ar = v_ar, name_en = coalesce(nullif(left(btrim(coalesce(p->>'en', '')), 40), ''), l.name_en, v_ar), way = v_way, home = v_home, hook_url = v_hook, levels = v_lv,
         shape = case when v_way = 'feed' then case when p->>'shape' in ('bayut', 'propertyfinder') then p->>'shape' else coalesce(l.shape, 'bayut') end else l.shape end,
         connected = v_on, connected_at = case when v_on and not coalesce(l.connected, false) then now() when v_on then l.connected_at end,
         shown = case when p ? 'shown' then coalesce(p->>'shown', '') = 'true' else shown end, preset = case when p ? 'preset' then coalesce(p->>'preset', '') = 'true' else preset end,
         feed_key = case when coalesce(p->>'newkey', '') = 'true' then gen_random_uuid() else feed_key end, updated_at = now(), updated_by = me.id
   where channel = v_id;
  perform public.desk_note(p_token, 'site-link', 'site', v_id, jsonb_build_object('site', v_ar, 'way', v_way, 'on', v_on));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- "Try it": sends one made-up advert to the address, then says what it answered.
create or replace function public.desk_site_try(p_token uuid, p_channel text, p_ask boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token); l public.channel_links; v bigint; n int; e text; found_ boolean := false;
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  select * into l from public.channel_links where channel = p_channel for update;
  if l.channel is null then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  if l.way <> 'hook' or l.hook_url is null then return jsonb_build_object('ok', false, 'why', 'nohook'); end if;
  if not p_ask then
    if l.try_at > now() - interval '5 seconds' then return jsonb_build_object('ok', false, 'why', 'slow'); end if;
    v := public.spread_post(l.hook_url, jsonb_build_object('event', 'test', 'site', p_channel, 'unit', (select public.unit_card(u) from public.units u where u.status = 'live' order by u.updated_at desc limit 1)));
    update public.channel_links set try_req = v, try_at = now() where channel = p_channel;
    return case when v is null then jsonb_build_object('ok', false, 'why', 'nonet') else jsonb_build_object('ok', true, 'state', 'sending') end;
  end if;
  if l.try_req is not null and to_regclass('net._http_response') is not null then
    execute 'select true, status_code, error_msg from net._http_response where id = $1' into found_, n, e using l.try_req;
  end if;
  if not coalesce(found_, false) then return jsonb_build_object('ok', true, 'state', case when l.try_at < now() - interval '30 seconds' then 'noanswer' else 'sending' end); end if;
  return jsonb_build_object('ok', true, 'state', case when n between 200 and 299 then 'good' else 'bad' end, 'code', n, 'said', left(e, 200));
end;
$$;


-- -----------------------------------------------------------------------------
-- 5. THE FILE ANOTHER SITE READS
-- -----------------------------------------------------------------------------
-- Two shapes are in common use here. Neither company publishes its full rules:
-- they give them to an office with an account. So these follow what integrators
-- have published, and a tag may need its name changed when the real sheet comes.
do $$ begin
  if to_regtype('public."*/*"') is null then create domain public."*/*" as bytea; end if;
end $$;

create or replace function public.portal_feed(k uuid)
returns public."*/*" language plpgsql stable security definer set search_path = public as $$
declare l public.channel_links; v text;
begin
  perform set_config('response.headers', '[{"Content-Type": "text/xml; charset=utf-8"}, {"Cache-Control": "public, max-age=600"}]', true);
  select * into l from public.channel_links where feed_key = k and way = 'feed' and connected and shown;
  if l.channel is null then
    perform set_config('response.status', '404', true);
    return convert_to('<?xml version="1.0" encoding="UTF-8"?><Properties/>', 'UTF8');
  end if;
  if l.shape = 'propertyfinder' then
    select xmlelement(name list, xmlattributes(to_char(now() at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI:SS') as last_update, count(*) as listing_count),
      xmlagg(xmlelement(name property, xmlattributes(to_char(x.updated_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI:SS') as last_update),
        xmlforest(x.code as reference_number, case when x.j->>'for' = 'rent' then 'RR' else 'RS' end as offering_type,
          case x.j->>'type' when 'apartment' then 'AP' when 'villa' then 'VH' when 'ivilla' then 'VH' when 'twinhouse' then 'VH' when 'townhouse' then 'TH' when 'duplex' then 'DX' when 'penthouse' then 'PH' when 'office' then 'OF' when 'shop' then 'SH' when 'restaurant' then 'SH' when 'cafe' then 'SH' else 'AP' end as property_type),
        case when x.j->>'for' = 'rent' then xmlelement(name price, xmlelement(name monthly, x.j->>'price')) else xmlelement(name price, x.j->>'price') end,
        xmlforest('Cairo' as city, public.spread_place(x.j->>'city') as community, x.j->>'group' as sub_community, coalesce(x.j->>'title_en', x.j->>'title_ar') as title_en, x.j->>'title_ar' as title_ar,
          coalesce(x.j->>'text_en', x.j->>'text_ar') as description_en, x.j->>'text_ar' as description_ar, x.j->>'area' as size, x.j->>'beds' as bedroom, x.j->>'baths' as bathroom,
          case x.j->>'furnished' when 'full' then 'Yes' when 'part' then 'Partly' end as furnished, x.j->>'level' as featured),
        xmlelement(name photo, (select xmlagg(xmlelement(name url, p.v) order by p.o) from jsonb_array_elements_text(x.j->'photos') with ordinality p(v, o)))) order by x.code))::text into v
      from (select u.code, u.updated_at, public.unit_card(u, c.level) j from public.unit_channels c join public.units u on u.code = c.code where c.channel = l.channel and c.wanted and public.unit_is_up(u.status)) x;
  else
    select xmlelement(name "Properties", xmlagg(xmlelement(name "Property",
        xmlforest(x.code as "Property_Ref_No", 'live' as "Property_Status", case when x.j->>'for' = 'rent' then 'Rent' else 'Buy' end as "Property_purpose",
          case x.j->>'type' when 'apartment' then 'Apartment' when 'villa' then 'Villa' when 'ivilla' then 'Villa' when 'twinhouse' then 'Twin House' when 'townhouse' then 'Townhouse' when 'duplex' then 'Duplex' when 'penthouse' then 'Penthouse' when 'chalet' then 'Chalet' when 'office' then 'Office' when 'clinic' then 'Clinic' when 'shop' then 'Shop' when 'restaurant' then 'Restaurant' when 'cafe' then 'Cafe' else initcap(x.j->>'type') end as "Property_Type",
          x.j->>'area' as "Property_Size", 'SQM' as "Property_Size_Unit", x.j->>'beds' as "Bedrooms", x.j->>'baths' as "Bathrooms", 'Cairo' as "City", public.spread_place(x.j->>'city') as "Locality", x.j->>'group' as "Sub_Locality",
          coalesce(x.j->>'title_en', x.j->>'title_ar') as "Property_Title", x.j->>'title_ar' as "Property_Title_AR", coalesce(x.j->>'text_en', x.j->>'text_ar') as "Property_Description", x.j->>'text_ar' as "Property_Description_AR",
          x.j->>'price' as "Price", case when x.j->>'for' = 'rent' then 'Monthly' end as "Rent_Frequency", case x.j->>'furnished' when 'full' then 'Yes' when 'part' then 'Partly' else 'No' end as "Furnished", x.j->>'level' as "Featured"),
        xmlelement(name "Images", (select xmlagg(xmlelement(name "Image", p.v) order by p.o) from jsonb_array_elements_text(x.j->'photos') with ordinality p(v, o))),
        xmlelement(name "Portals", xmlelement(name "Portal", coalesce(l.name_en, l.channel))),
        xmlelement(name "Last_Updated", to_char(x.updated_at at time zone 'Africa/Cairo', 'YYYY-MM-DD HH24:MI:SS'))) order by x.code))::text into v
      from (select u.code, u.updated_at, public.unit_card(u, c.level) j from public.unit_channels c join public.units u on u.code = c.code where c.channel = l.channel and c.wanted and public.unit_is_up(u.status)) x;
  end if;
  return convert_to('<?xml version="1.0" encoding="UTF-8"?>' || v, 'UTF8');
end;
$$;

create or replace function public.spread_place(p text)
returns text language sql immutable as $$
  select case p when 'madinaty' then 'Madinaty' when 'noor' then 'Noor City' when 'southmed' then 'South Med' when 'celia' then 'Celia' when 'rehab' then 'Al Rehab' when 'newcairo' then 'New Cairo' else initcap(p) end;
$$;


-- -----------------------------------------------------------------------------
-- 6. THE SITE WATCHES ITSELF
-- -----------------------------------------------------------------------------
create table if not exists public.site_faults (
  id       bigint      generated by default as identity primary key,
  mark     text        not null unique,
  kind     text        not null check (kind in ('script', 'file', 'photo', 'missing', 'db', 'watch')),
  page     text        not null,
  what     text        not null,
  via      text,
  who      text,                                   -- 'team' or 'customer'; never a name
  device   text,
  build    text,
  n        int         not null default 1,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  state    text        not null default 'open' check (state in ('open', 'fixed')),
  fixed_at timestamptz,
  fixed_by text,
  fixed_in text,
  back     boolean     not null default false      -- it was closed, and came back
);
create table if not exists public.site_beat (
  only_row boolean     primary key default true check (only_row),
  at       timestamptz,
  ok       boolean,
  said     text
);
alter table public.site_faults enable row level security;
alter table public.site_beat   enable row level security;
revoke all on public.site_faults, public.site_beat from anon, authenticated;

-- Anything that could be a phone number, an email or a key is wiped before it is
-- kept, here as well as in the browser.
create or replace function public.site_clean(p text, p_max int)
returns text language sql immutable as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''), '[^[:space:]@]+@[^[:space:]@]+', '(mail)', 'g'), '[0-9a-f]{8}-[0-9a-f-]{20,}', '(key)', 'gi'), '(\+?2?01[0-9٠-٩]{9}|\+[0-9]{9,})', '(phone)', 'g'), '[[:cntrl:]]+', ' ', 'g')), p_max), '');
$$;

create or replace function public.site_fault(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_kind text := p->>'kind'; v_page text := public.site_clean(split_part(split_part(coalesce(p->>'page', ''), '?', 1), '#', 1), 60); v_what text := public.site_clean(p->>'what', 300); v_build text := public.site_clean(p->>'build', 20); v_mark text; f public.site_faults;
begin
  if jsonb_typeof(p) is distinct from 'object' or length(p::text) > 2000 then return; end if;
  if v_kind = 'beat' then
    insert into public.site_beat (only_row, at, ok, said) values (true, now(), coalesce(p->>'ok', '') = 'true', v_what) on conflict (only_row) do update set at = now(), ok = excluded.ok, said = excluded.said;
    return;
  end if;
  if v_kind is null or v_kind not in ('script', 'file', 'photo', 'missing', 'db', 'watch') or v_page is null or v_what is null then return; end if;
  v_mark := md5(v_kind || '|' || v_page || '|' || v_what);
  select * into f from public.site_faults where mark = v_mark;
  if f.id is null then
    if (select count(*) from public.site_faults where first_at > now() - interval '1 minute') >= 30 or (select count(*) from public.site_faults) >= 2000 then return; end if;
    insert into public.site_faults (mark, kind, page, what, via, who, device, build) values (v_mark, v_kind, v_page, v_what, public.site_clean(p->>'via', 80), case when p->>'who' = 'team' then 'team' else 'customer' end, public.site_clean(p->>'device', 40), v_build) on conflict (mark) do nothing;
  elsif f.state = 'fixed' and v_build is not distinct from f.fixed_in then return;                       -- an old copy still open in somebody's browser
  elsif f.last_at > now() - interval '2 seconds' then return;
  else
    update public.site_faults set n = n + 1, last_at = now(), build = coalesce(v_build, build), back = back or state = 'fixed', state = 'open' where id = f.id;
  end if;
end;
$$;

create or replace function public.desk_faults(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token);
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  return jsonb_build_object('ok', true, 'beat', (select jsonb_build_object('at', at, 'ok', ok, 'said', said) from public.site_beat), 'open', (select count(*) from public.site_faults where state = 'open'),
    'rows', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'kind', x.kind, 'page', x.page, 'what', x.what, 'via', x.via, 'who', x.who, 'device', x.device, 'build', x.build, 'n', x.n, 'first', x.first_at, 'last', x.last_at, 'state', x.state, 'back', case when x.back then true end)) order by x.state desc, x.last_at desc)
      from (select * from public.site_faults where state = 'open' or fixed_at > now() - interval '14 days' order by state desc, last_at desc limit 200) x), '[]'::jsonb));
end;
$$;

create or replace function public.desk_fault_do(p_token uuid, p_id bigint, p_what text, p_build text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me public.desk_people := public.desk_who(p_token);
begin
  if me.id is null then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if me.role <> 'owner' then return jsonb_build_object('ok', false, 'why', 'norules'); end if;
  if p_what not in ('fixed', 'open') then return jsonb_build_object('ok', false, 'why', 'badwhat'); end if;
  update public.site_faults set state = p_what, fixed_at = case when p_what = 'fixed' then now() end, fixed_by = me.id, fixed_in = public.site_clean(p_build, 20), back = false where id = p_id or (p_id = 0 and state = 'open');
  if not found and p_id <> 0 then return jsonb_build_object('ok', false, 'why', 'nosuch'); end if;
  return jsonb_build_object('ok', true);
end;
$$;


-- -----------------------------------------------------------------------------
-- 7. THE REST OF THE OFFICE HEARS ABOUT IT
-- -----------------------------------------------------------------------------
-- The job "put this unit on the portals" looked for a state that never existed,
-- so it was handed out even for a unit that was already up.
do $$
declare r record; n text;
begin
  for r in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosrc like '%unit_channels c where c.code = u.code and c.state = ''live''%' loop
    n := replace(pg_get_functiondef(r.oid), 'c.code = u.code and c.state = ''live''', 'c.code = u.code and c.state in (''sent'', ''sending'')'); execute n;
  end loop;
end $$;

-- How many adverts elsewhere wait for this person's hand: the number beside
-- the page in the menu, and how the page knows that the database is ready.
create or replace function public.spread_wait(p public.desk_people)
returns int language sql stable security definer set search_path = public as $$
  select case when not (p.may_publish or coalesce(p.main_job, '') = 'ads') then 0 else
    (select count(*)::int from public.unit_channels c join public.units u on u.code = c.code join public.channel_links l on l.channel = c.channel
      where (c.wanted or c.state = 'sent') and public.spread_need(c, u, l) in ('do', 'failed', 'old', 'down')) end;
$$;
do $$
declare v text; n text;
begin
  v := pg_get_functiondef('public.desk_pulse(uuid)'::regprocedure);
  if position('spread_wait' in v) = 0 then
    n := replace(v, '''plan'', public.desk_plan_wait(me),', '''plan'', public.desk_plan_wait(me), ''spread'', public.spread_wait(me),');
    if n = v then raise exception 'desk_pulse was not changed'; end if;
    execute n;
  end if;
end $$;

create or replace function public.desk_counts(p_what text)
returns boolean language sql immutable as $$
  select p_what in ('lead-log', 'lead-new', 'lead-add', 'lead-visit', 'job-done', 'job-ok', 'event-done', 'deal-new',
                    'unit-new', 'unit-edit', 'unit-status', 'unit-channels', 'request-decide', 'request-reply',
                    'duty-done', 'step-done', 'ad-check', 'ad-out', 'ad-down');
$$;


-- -----------------------------------------------------------------------------
-- 8. WHO MAY CALL WHAT
-- -----------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('unit_face', 'unit_is_up', 'unit_photo_url', 'unit_card', 'spread_need', 'spread_post', 'spread_send', 'spread_settle', 'spread_links', 'spread_wait', 'spread_place', 'units_spread', 'desk_spread', 'desk_spread_set',
              'desk_spread_mark', 'desk_site_save', 'desk_site_try', 'portal_feed', 'site_clean', 'site_fault', 'desk_faults', 'desk_fault_do', 'desk_counts') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('desk_spread', 'desk_spread_set', 'desk_spread_mark', 'desk_site_save', 'desk_site_try', 'portal_feed', 'site_fault', 'desk_faults', 'desk_fault_do') loop
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
select 'ok: 0020 one button to everywhere' as done;
