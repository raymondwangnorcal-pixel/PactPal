-- Demo data: Jamie Lee and Alex Chen, the shared scenario from our Figma file.
-- First create both users in Supabase: Authentication -> Users -> Add user
-- (tick "Auto confirm user"):
--   jamie@pactpal.test  /  any password you choose
--   alex@pactpal.test   /  any password you choose
-- Then run this file in the SQL Editor. It can be re-run safely.

insert into public.profiles (id, display_name, year, major, goals, preferred_times, study_format, checkin_freq, pressure)
select id, 'Jamie Lee', 'Sophomore', 'Computer Science',
       array['Finals prep', 'Project sprints', 'Weekly review'],
       '[{"days":[1,2,3,4,5],"start":"18:00","end":"20:00"},{"days":[0],"start":"14:00","end":"16:00"}]'::jsonb,
       'virtual', 'daily', 'supportive'
from auth.users where email = 'jamie@pactpal.test'
on conflict (id) do update set
  display_name = excluded.display_name, year = excluded.year, major = excluded.major,
  goals = excluded.goals, preferred_times = excluded.preferred_times,
  study_format = excluded.study_format, checkin_freq = excluded.checkin_freq, pressure = excluded.pressure;

insert into public.profiles (id, display_name, year, major, goals, preferred_times, study_format, checkin_freq, pressure)
select id, 'Alex Chen', 'Sophomore', 'Computer Science',
       array['Finals prep', 'Weekly review'],
       '[{"days":[1,2,3,4,5],"start":"18:00","end":"20:00"}]'::jsonb,
       'either', 'before_sessions', 'supportive'
from auth.users where email = 'alex@pactpal.test'
on conflict (id) do update set
  display_name = excluded.display_name, year = excluded.year, major = excluded.major,
  goals = excluded.goals, preferred_times = excluded.preferred_times,
  study_format = excluded.study_format, checkin_freq = excluded.checkin_freq, pressure = excluded.pressure;

insert into public.partnerships (user_id, partner_id)
select j.id, a.id from auth.users j, auth.users a
where j.email = 'jamie@pactpal.test' and a.email = 'alex@pactpal.test'
union all
select a.id, j.id from auth.users j, auth.users a
where j.email = 'jamie@pactpal.test' and a.email = 'alex@pactpal.test'
on conflict do nothing;
