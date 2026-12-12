-- Demo data for Check-in: an ACTIVE Pact between Jamie and Alex with a
-- session on every scheduled day, so there is always something to check in
-- for. Needed because nothing in the app accepts a Pact or creates sessions
-- yet. Run after seed.sql and migrations/0002_check_in.sql. Safe to re-run:
-- it does nothing if Jamie and Alex already have an active Pact.
--
-- Dates are fixed for the Fall 2026 demo: Mon Dec 7, 2026 to Sun Jan 3, 2027.
-- Alex has already checked in for the sessions up to Fri Dec 11; after that,
-- sign in as Alex to check in from the partner's side.

do $$
declare
  jamie   uuid := (select id from auth.users where email = 'jamie@pactpal.test');
  alex    uuid := (select id from auth.users where email = 'alex@pactpal.test');
  new_id  uuid;
begin
  if jamie is null or alex is null then
    raise exception 'Create jamie@pactpal.test and alex@pactpal.test and run seed.sql first.';
  end if;
  if exists (select 1 from public.pacts
             where creator_id = jamie and partner_id = alex and status = 'active') then
    raise notice 'Jamie and Alex already have an active Pact; nothing added.';
    return;
  end if;

  insert into public.pacts (
    creator_id, partner_id, partner_mode, status, name, goal_type,
    start_date, length_weeks, sessions_per_week, times,
    location_type, checkin_freq, pressure
  ) values (
    jamie, alex, 'current', 'active', 'CS 101 Final Prep', 'Finals prep',
    date '2026-12-07', 4, 6,
    '[{"days":[1,2,3,4,5],"start":"18:00","end":"20:00"},{"days":[0],"start":"14:00","end":"16:00"}]'::jsonb,
    'virtual', 'daily', 'supportive'
  )
  returning id into new_id;

  insert into public.pact_milestones (pact_id, week, title) values
    (new_id, 1, 'Finish recursion notes'),
    (new_id, 2, 'Finish practice set A'),
    (new_id, 3, 'Timed practice exam'),
    (new_id, 4, 'Full mock final');

  -- Weekdays 6-8 PM and Sundays 2-4 PM, as in the Pact's times.
  insert into public.sessions (pact_id, session_date, start_time, end_time, location_type, planned_tasks)
  select new_id, d::date,
         case when extract(dow from d) = 0 then time '14:00' else time '18:00' end,
         case when extract(dow from d) = 0 then time '16:00' else time '20:00' end,
         'virtual',
         array['Review recursion notes', 'Practice problems 1–10', 'Summarize key formulas']
  from generate_series(date '2026-12-07', date '2027-01-03', interval '1 day') as d
  where extract(dow from d) <> 6;

  insert into public.check_ins (session_id, user_id, kind, attendance, tasks, created_at)
  select s.id, alex, 'attended', 'yes',
         '[{"title":"Review recursion notes","done":true},{"title":"Practice problems 1–10","done":true},{"title":"Summarize key formulas","done":true}]'::jsonb,
         (s.session_date + time '20:05') at time zone 'America/New_York'
  from public.sessions s
  where s.pact_id = new_id and s.session_date <= date '2026-12-11';
end $$;
