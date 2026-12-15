-- ===========================================================================
-- DARAK -- THE ROLE ARRIVES BEFORE THE PERSON
-- ===========================================================================
-- Paste into Supabase -> SQL Editor -> New query -> Run. Safe to run twice.
--
-- THE PROBLEM THIS SOLVES
-- 0004 says that a signed-in person with no row in public.staff has no role,
-- and every permission check says no. That is the right way to fail, but it
-- means creating an account is two jobs in two different screens: add the
-- user in Authentication, then remember to write their row in the table. The
-- second job is the one that gets forgotten, and when it is forgotten the
-- person signs in successfully and then finds they can do nothing -- which
-- looks like a broken site, not like a missing row.
--
-- So the role is written first, against an email address, and a trigger
-- copies it across the moment that email becomes a real account. Add the
-- user, and they already are who they are.
-- ===========================================================================

create table if not exists public.staff_invites (
  email      text primary key,
  name_ar    text not null,
  name_en    text not null,
  role       text not null default 'agent'
             check (role in ('owner', 'manager', 'agent')),
  -- The exact string in each listing's `agent` field. This is what joins a
  -- person to their adverts; spelled differently, the join silently finds
  -- nothing and their numbers read as zero.
  agent_name text,
  added_at   timestamptz not null default now()
);

alter table public.staff_invites enable row level security;
drop policy if exists invites_owner on public.staff_invites;
create policy invites_owner on public.staff_invites
  for all to authenticated using (public.is_owner()) with check (public.is_owner());
grant select, insert, update, delete on public.staff_invites to authenticated;

-- ---------------------------------------------------------------------------
-- The trigger
-- ---------------------------------------------------------------------------
create or replace function public.claim_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.staff_invites%rowtype;
begin
  select * into v from public.staff_invites where lower(email) = lower(new.email);

  insert into public.staff (id, email, name_ar, name_en, role, agent_name)
  values (
    new.id,
    new.email,
    coalesce(v.name_ar, split_part(new.email, '@', 1)),
    coalesce(v.name_en, split_part(new.email, '@', 1)),
    coalesce(v.role, 'agent'),
    v.agent_name
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists claim_invite_on_signup on auth.users;
create trigger claim_invite_on_signup
  after insert on auth.users
  for each row execute function public.claim_invite();

-- ---------------------------------------------------------------------------
-- Anybody who already has an account but no staff row -- there should be
-- none today, but running this file after adding a user by hand must not
-- leave that user stranded.
-- ---------------------------------------------------------------------------
insert into public.staff (id, email, name_ar, name_en, role, agent_name)
select u.id, u.email,
       coalesce(i.name_ar, split_part(u.email, '@', 1)),
       coalesce(i.name_en, split_part(u.email, '@', 1)),
       coalesce(i.role, 'agent'),
       i.agent_name
  from auth.users u
  left join public.staff_invites i on lower(i.email) = lower(u.email)
 where not exists (select 1 from public.staff s where s.id = u.id)
   and u.email is not null
on conflict (id) do nothing;

-- ===========================================================================
-- THE TEAM, AS THE LISTINGS NAME THEM
-- ===========================================================================
-- agent_name is copied exactly from assets/js/data.js, lower-case and double
-- spaces included, because that is what the join matches on. Do not tidy the
-- spelling here without changing it there in the same breath.
--
-- Everybody starts as a consultant except the owner. That is deliberate:
-- guessing who manages whom from a list of names would be a guess, and the
-- owner's page changes a role with one select. Promote from there.
-- ===========================================================================
insert into public.staff_invites (email, name_ar, name_en, role, agent_name) values
  ('ammar@darakmadinaty.com',   'عمار وليد يونس',  'Ammar Walid Younis', 'owner', null),
  ('hisham@darakmadinaty.com',  'هشام سليم',       'Hisham Salim',       'agent', 'Hisham Salim'),
  ('osama@darakmadinaty.com',   'أسامة دارك',      'Osama Darak',        'agent', 'Osama Darak'),
  ('mohamed@darakmadinaty.com', 'محمد صلاح',       'Mohamed Salah',      'agent', 'mohamed salah'),
  ('rana@darakmadinaty.com',    'رنا دارك',        'Rana Darak',         'agent', 'Rana Darak'),
  ('mostafa@darakmadinaty.com', 'مصطفى عز',        'Mostafaa Eazz',      'agent', 'Mostafaa Eazz'),
  ('eltory@darakmadinaty.com',  'محمد الطوري',     'Mohamed El-Tory',    'agent', 'محمد   الطوري'),
  ('yasser@darakmadinaty.com',  'ياسر عبد الحميد', 'Yasser Abdelhameed', 'agent', 'Yasser Abdelhameed'),
  ('mansour@darakmadinaty.com', 'أحمد منصور',      'Ahmed Mansor',       'agent', 'Ahmed Mansor'),
  ('eslam@darakmadinaty.com',   'إسلام سلام',      'Eslam Sallam',       'agent', 'Eslam Sallam'),
  ('basmala@darakmadinaty.com', 'بسملة دارك',      'Basmala Darak',      'agent', 'Basmala Darak'),
  ('rima@darakmadinaty.com',    'ريما دارك',       'Rima Darak',         'agent', 'Rima Darak'),
  ('nasr@darakmadinaty.com',    'أحمد نصر',        'Ahmed Nasr',         'agent', 'Ahmed Nasr'),
  ('dalia@darakmadinaty.com',   'داليا دارك',      'Dalia Darak',        'agent', 'Dalia Darak')
on conflict (email) do update
  set name_ar    = excluded.name_ar,
      name_en    = excluded.name_en,
      agent_name = excluded.agent_name;
      -- role is deliberately NOT overwritten on a re-run: once the owner has
      -- promoted somebody from the page, running this file again must not
      -- quietly demote them back to what was typed here weeks earlier.

-- ===========================================================================
-- WHAT IS LEFT FOR A PERSON TO DO
-- ===========================================================================
-- Authentication -> Users -> Add user, one per address above, ticking
-- "Auto Confirm User". The password is typed by whoever owns the account.
-- The role, the name and the listings link are already waiting.
--
-- The addresses do not receive mail yet. Cloudflare -> Email -> Email
-- Routing turns that on for darakmadinaty.com in a few minutes and costs
-- nothing; until then a forgotten password has to be reset from this
-- dashboard rather than by the person themselves.
-- ===========================================================================
