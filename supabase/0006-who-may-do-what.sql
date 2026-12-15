-- ===========================================================================
-- DARAK -- THE ROLES START MEANING SOMETHING
-- ===========================================================================
-- Paste into Supabase -> SQL Editor -> New query -> Run. Safe to run twice.
--
-- WHAT WAS WRONG
-- 0004 created three roles. Nothing enforced them. The policies on requests,
-- messages and enquiries still read
--
--     for all to authenticated using (true) with check (true)
--
-- which says: anybody who can sign in can read every phone number in the
-- database, edit anybody's request, and delete the lot. A role column that
-- no policy consults is a label, not a permission.
--
-- WHAT THIS DOES
--   agent    their own work, plus the unclaimed queue everybody picks from.
--   manager  everything, except managing people.
--   owner    everything.
--   nobody   deletes except the owner.
--
-- WHY AN AGENT SEES THE UNCLAIMED QUEUE
-- Because a request nobody has taken is not private, it is waiting. If
-- agents could only see what was already assigned to them, somebody would
-- have to hand out every request by hand before anyone could start, and on
-- the evening nobody does that the queue stops. Unassigned is the shared
-- pile; taking one makes it yours and takes it off everybody else's screen.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The join between an account and the work
-- ---------------------------------------------------------------------------
-- requests.assigned_to and enquiries.assigned_to are text -- a consultant's
-- name, written by whoever took the job, not a foreign key. So the account
-- side has to produce the same string, which is what staff.agent_name is
-- for. Spelled differently, this returns nothing and the agent sees only
-- the unclaimed pile, which is a visible failure rather than a silent one.
create or replace function public.my_agent()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select agent_name from public.staff where id = auth.uid() and active;
$$;

-- Mine, or nobody's. The two cases an agent may touch.
create or replace function public.mine_or_free(p_assigned text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_assigned is null
      or btrim(p_assigned) = ''
      or (public.my_agent() is not null
          and lower(btrim(p_assigned)) = lower(btrim(public.my_agent())));
$$;

-- A NOTE ON HANDING WORK OVER
-- USING is checked against the row as it was; WITH CHECK against the row as
-- it will be. So an agent cannot take a job that is somebody else's (the
-- old row fails USING) and cannot give their own job to somebody else (the
-- new row fails WITH CHECK). Reassigning is a manager's job, which is what
-- you would want anyway: a consultant quietly moving a lead off their own
-- name is the thing the assignment column exists to prevent.

-- ---------------------------------------------------------------------------
-- 2. Requests
-- ---------------------------------------------------------------------------
drop policy if exists requests_staff_all on public.requests;
drop policy if exists requests_read      on public.requests;
drop policy if exists requests_update    on public.requests;
drop policy if exists requests_delete    on public.requests;

create policy requests_read on public.requests
  for select to authenticated
  using (public.is_boss() or public.mine_or_free(assigned_to));

create policy requests_update on public.requests
  for update to authenticated
  using      (public.is_boss() or public.mine_or_free(assigned_to))
  with check (public.is_boss() or public.mine_or_free(assigned_to));

-- Deleting an owner's request destroys the only record that they ever asked.
-- One person may do that.
create policy requests_delete on public.requests
  for delete to authenticated
  using (public.is_owner());

-- There is still no insert policy for staff. An owner's request arrives
-- through create_request(); a request invented at the desk would be a row
-- nobody asked for, carrying somebody's phone number.

-- ---------------------------------------------------------------------------
-- 3. Messages -- visible exactly as far as their request is
-- ---------------------------------------------------------------------------
drop policy if exists messages_staff_all on public.messages;
drop policy if exists messages_read      on public.messages;
drop policy if exists messages_insert    on public.messages;
drop policy if exists messages_delete    on public.messages;

create policy messages_read on public.messages
  for select to authenticated
  using (exists (select 1 from public.requests r
                  where r.id = request_id
                    and (public.is_boss() or public.mine_or_free(r.assigned_to))));

create policy messages_insert on public.messages
  for insert to authenticated
  with check (exists (select 1 from public.requests r
                       where r.id = request_id
                         and (public.is_boss() or public.mine_or_free(r.assigned_to))));

-- A thread is a record of what was said. Nobody edits it; the owner may
-- remove one, and that removal is itself in the log.
create policy messages_delete on public.messages
  for delete to authenticated
  using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 4. Enquiries
-- ---------------------------------------------------------------------------
drop policy if exists enquiries_staff_all on public.enquiries;
drop policy if exists enquiries_read      on public.enquiries;
drop policy if exists enquiries_update    on public.enquiries;
drop policy if exists enquiries_delete    on public.enquiries;

create policy enquiries_read on public.enquiries
  for select to authenticated
  using (public.is_boss() or public.mine_or_free(assigned_to));

create policy enquiries_update on public.enquiries
  for update to authenticated
  using      (public.is_boss() or public.mine_or_free(assigned_to))
  with check (public.is_boss() or public.mine_or_free(assigned_to));

create policy enquiries_delete on public.enquiries
  for delete to authenticated
  using (public.is_owner());

-- enquiries_anon_insert from schema.sql is untouched: a visitor hands in an
-- enquiry and cannot read one back. Check it survived a re-run of this file.

-- ---------------------------------------------------------------------------
-- 5. Taking a job marks it taken
-- ---------------------------------------------------------------------------
-- Without this, an agent decides on an unclaimed request and it stays
-- unclaimed -- still on everybody's screen, and with nobody's name on the
-- decision. Doing it in a trigger rather than in the page means it is true
-- however the row was updated.
create or replace function public.stamp_owner_of_work()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.assigned_to is null or btrim(new.assigned_to) = '')
     and public.my_agent() is not null then
    new.assigned_to := public.my_agent();
  end if;
  return new;
end;
$$;

drop trigger if exists requests_claim  on public.requests;
create trigger requests_claim
  before update on public.requests
  for each row execute function public.stamp_owner_of_work();

drop trigger if exists enquiries_claim on public.enquiries;
create trigger enquiries_claim
  before update on public.enquiries
  for each row execute function public.stamp_owner_of_work();

-- ---------------------------------------------------------------------------
-- 6. Grants
-- ---------------------------------------------------------------------------
-- A grant is the outer door and the policy is the inner one. Both have to
-- open. Delete is granted to authenticated here and then allowed to exactly
-- one role by the policies above.
grant select, update, delete on public.requests  to authenticated;
grant select, insert, delete on public.messages  to authenticated;
grant select, update, delete on public.enquiries to authenticated;

revoke all on function public.my_agent()           from public, anon;
revoke all on function public.mine_or_free(text)   from public, anon;
grant execute on function public.my_agent()        to authenticated;
grant execute on function public.mine_or_free(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Check it, rather than assuming
-- ---------------------------------------------------------------------------
--   select polname, polcmd from pg_policy
--    where polrelid = 'public.requests'::regclass order by polname;
-- and from a signed-in browser, as an agent:
--   select count(*) from requests;        -- theirs and the free ones
--   delete from requests where id = ...;  -- must affect 0 rows
-- ===========================================================================
