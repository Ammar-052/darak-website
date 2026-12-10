-- ===========================================================================
-- DARAK -- THE SHARED DATABASE
-- ===========================================================================
-- Paste the whole of this into Supabase -> SQL Editor -> New query -> Run.
-- It is safe to run twice: everything is "if not exists" or "drop ... if
-- exists" first.
--
-- WHAT THIS FIXES
-- Until now every request an owner sent lived in the owner's own browser and
-- every approval lived in yours, so the two never met. Nothing here is a
-- nicety: it is the difference between a queue and a notebook.
--
-- THE SECURITY MODEL, IN ONE PARAGRAPH
-- The key the website carries is public -- anyone can read it out of the
-- page, and that is normal and expected. So the public key is allowed to do
-- exactly one thing: INSERT a request or an enquiry. It cannot read a single
-- row back. Reading is for Darak's staff, who sign in with a real email and
-- password through Supabase Auth, and for an owner, who can see only their
-- own request and only by presenting the secret token their browser was
-- given when they sent it. That token is checked inside the database, by the
-- functions at the bottom of this file, not by the page.
--
-- This is the first thing in this project that is actually authentication.
-- The passcode on staff.html never was and never could be: it is checked in
-- the visitor's own browser. This is checked in Postgres.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. REQUESTS -- an owner offering a unit
-- ---------------------------------------------------------------------------
-- A row here is an APPLICATION. It is the owner's account of the owner's own
-- flat and nobody at Darak has seen it. It becomes a listing only when a
-- consultant has checked it and published it, which is what `stage` records.
create table if not exists public.requests (
  id           bigint generated always as identity primary key,
  ref          text        not null unique,          -- D-XXXXXX, quoted by both sides
  token        uuid        not null default gen_random_uuid(),
  created_at   timestamptz not null default now(),

  -- who is offering it
  name         text,
  phone        text,
  email        text,

  -- what they say it is. Every one of these is a CLAIM until checked.
  purpose      text,
  type         text,
  city         text,
  phase        text,
  model        text,
  area         numeric,
  beds         int,
  baths        int,
  floor        text,
  finishing    text,
  -- Recorded since December 2026. "view" is a non-reserved word in
  -- Postgres so it is legal unquoted, but it is quoted here so nobody
  -- reading this has to stop and wonder.
  "view"       text,
  aspect       text,
  furnished    text,
  budget       numeric,
  paid_to_developer   numeric,
  monthly_instalment  numeric,
  years_left   int,
  delivery_date text,
  photos       int         not null default 0,
  message      text,
  summary      text,
  lang         text,

  -- what Darak has decided about it
  stage        text        not null default 'sent'
                 check (stage in ('sent','checking','listed','declined')),
  note         text,                                  -- the reason, for the owner
  assigned_to  text,                                  -- which consultant has it
  decided_at   timestamptz,
  decided_by   text,
  listing_code text                                   -- once it is published
);

create index if not exists requests_stage_idx   on public.requests (stage, created_at desc);
create index if not exists requests_phone_idx   on public.requests (phone);
create unique index if not exists requests_token_idx on public.requests (token);


-- ---------------------------------------------------------------------------
-- 2. MESSAGES -- the conversation about one request
-- ---------------------------------------------------------------------------
-- Approving or declining in silence is how an owner ends up ringing the
-- office to ask what happened. This is where the asking and the answering
-- live, against the request they are about.
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  request_id  bigint      not null references public.requests(id) on delete cascade,
  created_at  timestamptz not null default now(),
  -- 'owner' or 'staff'. Set by the database, never by the browser: a side
  -- that can name itself can impersonate the other one.
  sender      text        not null check (sender in ('owner','staff')),
  author      text,                                   -- display name, staff side
  body        text        not null check (length(btrim(body)) > 0),
  seen_by_staff boolean   not null default false,
  seen_by_owner boolean   not null default false
);

create index if not exists messages_request_idx on public.messages (request_id, created_at);


-- ---------------------------------------------------------------------------
-- 3. ENQUIRIES -- a buyer asking about a unit, or asking to view one
-- ---------------------------------------------------------------------------
create table if not exists public.enquiries (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  form         text,                                  -- unit-enquiry, contact, ...
  name         text,
  phone        text,
  email        text,
  property_code text,
  message      text,
  purpose      text,
  city         text,
  type         text,
  budget       numeric,
  beds         int,
  lang         text,
  page         text,

  -- the viewing they asked for, and what Darak did about it
  visit_date   date,
  visit_time   text,
  visit_state  text        not null default 'asked'
                 check (visit_state in ('asked','confirmed','moved','done','no_show','none')),
  visit_note   text,

  -- lead routing, which is the one thing every portal agrees on
  status       text        not null default 'new'
                 check (status in ('new','working','viewing','offer','won','lost')),
  assigned_to  text,
  handled_at   timestamptz
);

create index if not exists enquiries_status_idx on public.enquiries (status, created_at desc);
create index if not exists enquiries_visit_idx  on public.enquiries (visit_date)
  where visit_date is not null;


-- ===========================================================================
-- 4. WHO MAY DO WHAT
-- ===========================================================================
alter table public.requests  enable row level security;
alter table public.messages  enable row level security;
alter table public.enquiries enable row level security;

-- Start from nothing, every time, so a re-run cannot leave an old policy
-- behind that this file no longer mentions.
drop policy if exists requests_anon_insert   on public.requests;
drop policy if exists requests_staff_all     on public.requests;
drop policy if exists messages_staff_all     on public.messages;
drop policy if exists enquiries_anon_insert  on public.enquiries;
drop policy if exists enquiries_staff_all    on public.enquiries;

-- THE PUBLIC KEY MAY ONLY INSERT.
-- No select, no update, no delete. A visitor can hand Darak a request and an
-- enquiry; a visitor cannot read anybody's phone number back out, which is
-- the whole point. There is deliberately no "anon select" policy anywhere in
-- this file -- do not add one.
-- NOTE ON `requests`: there is no anon policy on it at all, not even an
-- insert one. An owner's request arrives through create_request() below,
-- which runs as the function's owner. That is deliberate. A direct insert
-- would let anybody with the public key set `stage` to 'listed' and approve
-- their own flat; the function accepts the handful of columns an owner is
-- allowed to fill and ignores every other key it is handed.
create policy enquiries_anon_insert on public.enquiries
  for insert to anon with check (true);

-- DARAK'S STAFF MAY DO EVERYTHING, once signed in.
-- 'authenticated' means Supabase Auth has verified an email and password on
-- its own servers. Create one account per person in Authentication -> Users;
-- do not share a login, or "who approved this" stops meaning anything.
create policy requests_staff_all on public.requests
  for all to authenticated using (true) with check (true);

create policy messages_staff_all on public.messages
  for all to authenticated using (true) with check (true);

create policy enquiries_staff_all on public.enquiries
  for all to authenticated using (true) with check (true);


-- ===========================================================================
-- 5. THE OWNER'S WAY IN -- the token, checked inside the database
-- ===========================================================================
-- An owner has no account and should not need one: asking somebody to make a
-- password before they can ask a question loses them. Instead their browser
-- keeps the random token issued when they sent the request, and these three
-- functions are the only way that token can be spent. They run as the owner
-- of the function (security definer), so they see past row-level security --
-- which is exactly why each one reads a single row by token and nothing else.

-- Their request, with Darak's decision on it.
create or replace function public.request_by_token(p_token uuid)
returns table (
  ref text, created_at timestamptz, summary text, stage text, note text,
  assigned_to text, decided_at timestamptz, listing_code text, photos int
)
language sql
security definer
set search_path = public
as $$
  select r.ref, r.created_at, r.summary, r.stage, r.note,
         r.assigned_to, r.decided_at, r.listing_code, r.photos
  from public.requests r
  where r.token = p_token;
$$;

-- The conversation about it.
create or replace function public.messages_by_token(p_token uuid)
returns table (
  created_at timestamptz, sender text, author text, body text
)
language sql
security definer
set search_path = public
as $$
  select m.created_at, m.sender, m.author, m.body
  from public.messages m
  join public.requests r on r.id = m.request_id
  where r.token = p_token
  order by m.created_at;
$$;

-- Their reply. Note that `sender` is written as 'owner' here and cannot be
-- passed in: a browser that could name the sender could post as Darak.
create or replace function public.post_owner_message(p_token uuid, p_body text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  if p_body is null or length(btrim(p_body)) = 0 then
    return false;
  end if;
  -- A long paste is a mistake or an abuse; either way it is not a message.
  if length(p_body) > 2000 then
    return false;
  end if;
  select id into v_id from public.requests where token = p_token;
  if v_id is null then
    return false;
  end if;
  insert into public.messages (request_id, sender, body)
  values (v_id, 'owner', btrim(p_body));
  return true;
end;
$$;

-- The public key may call these three and nothing else.
revoke all on function public.request_by_token(uuid)        from public, anon;
revoke all on function public.messages_by_token(uuid)       from public, anon;
revoke all on function public.post_owner_message(uuid,text) from public, anon;
grant execute on function public.request_by_token(uuid)        to anon, authenticated;
grant execute on function public.messages_by_token(uuid)       to anon, authenticated;
grant execute on function public.post_owner_message(uuid,text) to anon, authenticated;

-- An owner's request arrives here, and only here.
--
-- Three things this does that a plain insert could not:
--   1. It ISSUES THE REFERENCE. `ref` is not null and has no default, so a
--      direct insert from the site would simply fail -- the browser has no
--      reference to send at the moment it sends the request.
--   2. It HANDS BACK ref and token. An `insert ... returning` is subject to
--      the table's select policies, and there is deliberately no anon select
--      policy, so a direct insert could never return the token that is the
--      owner's only way back to their own request.
--   3. It DECIDES WHICH COLUMNS AN OWNER MAY FILL. Everything to do with
--      Darak's judgement -- stage, note, assigned_to, decided_by,
--      listing_code -- is absent from the insert below, so no caller can set
--      it, however the request is crafted.
create or replace function public.create_request(p jsonb)
returns table (ref text, token uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ref text;
  v_try int := 0;
  v_new public.requests%rowtype;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'a request must be an object';
  end if;

  -- The reference is ours to issue. Six digits, and we try again on a clash.
  loop
    v_try := v_try + 1;
    v_ref := 'D-' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.requests r where r.ref = v_ref);
    if v_try > 25 then
      raise exception 'could not issue a reference';
    end if;
  end loop;

  insert into public.requests (
    ref, name, phone, email,
    purpose, type, city, phase, model,
    area, beds, baths, floor, finishing, "view", aspect, furnished,
    budget, paid_to_developer, monthly_instalment, years_left,
    delivery_date, photos, message, summary, lang
  ) values (
    v_ref,
    left(nullif(btrim(p->>'name'),  ''), 120),
    left(nullif(btrim(p->>'phone'), ''), 40),
    left(nullif(btrim(p->>'email'), ''), 160),
    left(nullif(btrim(p->>'purpose'),   ''), 40),
    left(nullif(btrim(p->>'type'),      ''), 40),
    left(nullif(btrim(p->>'city'),      ''), 80),
    left(nullif(btrim(p->>'phase'),     ''), 40),
    left(nullif(btrim(p->>'model'),     ''), 80),
    nullif(p->>'area',   '')::numeric,
    nullif(p->>'beds',   '')::int,
    nullif(p->>'baths',  '')::int,
    left(nullif(btrim(p->>'floor'),     ''), 40),
    left(nullif(btrim(p->>'finishing'), ''), 40),
    left(nullif(btrim(p->>'view'), ''), 40),
    left(nullif(btrim(p->>'aspect'), ''), 40),
    left(nullif(btrim(p->>'furnished'), ''), 40),
    nullif(p->>'budget',             '')::numeric,
    nullif(p->>'paid_to_developer',  '')::numeric,
    nullif(p->>'monthly_instalment', '')::numeric,
    nullif(p->>'years_left',         '')::int,
    left(nullif(btrim(p->>'delivery_date'), ''), 40),
    coalesce(nullif(p->>'photos', '')::int, 0),
    left(nullif(btrim(p->>'message'), ''), 4000),
    left(nullif(btrim(p->>'summary'), ''), 1000),
    left(nullif(btrim(p->>'lang'),    ''), 8)
  )
  returning * into v_new;

  ref   := v_new.ref;
  token := v_new.token;
  return next;
end;
$$;

revoke all on function public.create_request(jsonb) from public, anon;
grant execute on function public.create_request(jsonb) to anon, authenticated;


-- TABLE PRIVILEGES, SPELLED OUT.
-- Supabase normally grants these to the API roles for you, and there is now
-- a switch at project creation that can turn that off. Saying it here means
-- this file stands on its own and the switch cannot change what it does.
-- Row-level security above still decides every row; these are only the door.
grant insert on public.enquiries to anon;
grant select, insert, update, delete on public.requests  to authenticated;
grant select, insert, update, delete on public.messages  to authenticated;
grant select, insert, update, delete on public.enquiries to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;


-- ===========================================================================
-- 6. AFTER RUNNING THIS
-- ===========================================================================
-- 1. Settings -> API: copy the Project URL and the `anon` `public` key into
--    assets/js/config.js under cloud:. Never copy the service_role key into
--    anything that reaches a browser -- it ignores every policy above.
-- 2. Authentication -> Users -> Add user: one email and password per person
--    at Darak who needs the staff tools.
-- 3. Authentication -> Providers -> Email: turn OFF "Enable sign ups", or
--    anyone who finds the public key can make themselves a staff account.
--    This single switch is the difference between the policies above meaning
--    something and meaning nothing.
-- ===========================================================================
