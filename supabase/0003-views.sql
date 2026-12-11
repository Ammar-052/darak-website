-- ===========================================================================
-- 0003 — COUNTING WHO LOOKED AT A LISTING
--
-- Run this in the Supabase SQL editor. It is safe to run twice.
--
-- WHY THIS EXISTS
--   Darak pays for Featured and Premium upgrades in 7, 15 and 30 day
--   windows. The only question that matters about that money is whether
--   anybody looked at the flat while it was being paid for, and a static
--   site cannot answer it: it has no server to count on. This gives it one
--   table and two functions, and nothing else.
--
-- WHAT IT DELIBERATELY DOES NOT DO
--   It stores no IP address, no user agent, no identifier of any kind, and
--   nothing that could be joined back to a person. One row per listing per
--   day with a number on it. That is enough to answer "is this upgrade
--   working" and not enough to follow anybody around, which is the right
--   trade for a business whose customers are handing over their phone
--   number on the next screen.
--
-- HOW ACCURATE IT IS — read this before making a decision on it
--   It counts page opens, de-duplicated per browser per day in the client.
--   Somebody determined could inflate a count by calling log_view in a
--   loop. For deciding whether to renew an upgrade, that is fine. It is
--   not audited analytics and no number on the desk page claims to be.
-- ===========================================================================

create table if not exists public.listing_views (
  code    text    not null,
  seen_on date    not null default (now() at time zone 'utc')::date,
  n       integer not null default 0,
  primary key (code, seen_on)
);

-- Nothing reaches this table directly. RLS is on with NO policies, so the
-- publishable key cannot select, insert, update or delete a single row;
-- the only way in or out is the two security definer functions below,
-- which decide exactly what a caller may do.
alter table public.listing_views enable row level security;

-- ---------------------------------------------------------------------------
-- Count one open of one listing.
-- ---------------------------------------------------------------------------
create or replace function public.log_view(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- A listing code is digits, or an office code like D-455474. Anything
  -- else is somebody poking at the endpoint, and is dropped in silence:
  -- raising here would only tell them what the validation is.
  if p_code is null
     or length(p_code) > 32
     or p_code !~ '^[A-Za-z0-9_-]+$' then
    return;
  end if;

  insert into public.listing_views as v (code, seen_on, n)
  values (p_code, (now() at time zone 'utc')::date, 1)
  on conflict (code, seen_on) do update set n = v.n + 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- Read the totals. Aggregated only: the desk needs "how many", never "who",
-- and this function cannot return a single raw row even if asked.
-- ---------------------------------------------------------------------------
create or replace function public.view_stats()
returns table (code text, total bigint, last7 bigint, first_seen date)
language sql
security definer
stable
set search_path = public
as $$
  select
    code,
    sum(n)::bigint                                                   as total,
    coalesce(sum(n) filter (
      where seen_on >= (now() at time zone 'utc')::date - 6), 0)::bigint as last7,
    min(seen_on)                                                     as first_seen
  from public.listing_views
  group by code;
$$;

-- ---------------------------------------------------------------------------
-- Who may call what. Spelled out rather than left to the default, because
-- the default on a new function is EXECUTE to public, and "it worked" is
-- not the same as "only the right people can do it".
-- ---------------------------------------------------------------------------
revoke all on function public.log_view(text)  from public;
revoke all on function public.view_stats()    from public;

grant execute on function public.log_view(text) to anon, authenticated;
grant execute on function public.view_stats()   to anon, authenticated;

-- Check it, rather than assuming:
--   select public.log_view('131612743');
--   select * from public.view_stats();
-- and confirm the table itself stays shut to the publishable key:
--   select * from public.listing_views;   -- must return no rows for anon
