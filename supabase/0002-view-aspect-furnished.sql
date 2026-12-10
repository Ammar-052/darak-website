-- =============================================================================
-- DARAK — view, aspect and furnishing
-- =============================================================================
-- December 2026. The three things a buyer asks for by name and an advert
-- almost never records: what the windows look at, which way the unit faces
-- (بحري is the one people ask for -- a north-facing flat catches the
-- prevailing wind), and whether it comes furnished.
--
-- Run this ONCE in the Supabase SQL editor, on a database that already has
-- schema.sql. Running it twice is harmless.
--
-- schema.sql now contains all of this, so a database created from scratch
-- after today does NOT need this file.
--
-- The function below is a verbatim copy of create_request() as it now
-- stands in schema.sql. It has to be replaced, not just the columns added:
-- anon has no insert policy on requests, so this function is the only path
-- a website request can take into the table, and a column it does not name
-- would stay empty for every owner who filled the form in.
-- =============================================================================

alter table public.requests add column if not exists "view"    text;
alter table public.requests add column if not exists aspect    text;
alter table public.requests add column if not exists furnished text;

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
