-- DRAFT: Check-in tables. NOT run on the team project yet.
-- The Check-in screen works without this (demo data in the browser). Run it
-- after the team agrees on the SHARED `sessions` table below, then move this
-- file to supabase/migrations/. Requires 0001_create_pact.sql.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run.

-- ---------------------------------------------------------------- types
create type attendance   as enum ('yes', 'partly', 'no');
create type checkin_kind as enum ('attended', 'planned_break');

-- ---------------------------------------------------------------- SHARED: sessions
-- One row per scheduled study session of a Pact. Home ("Check-in due") and
-- Check-in both read it. Nothing in the app creates sessions yet: whether
-- they are created when a Pact is accepted or generated from pacts.times is
-- still open, so for now rows come from seed data.
create table public.sessions (
  id            uuid primary key default gen_random_uuid(),
  pact_id       uuid not null references public.pacts (id) on delete cascade,
  session_date  date not null,
  start_time    time not null,
  end_time      time not null,
  location_type location_type not null,
  -- Tasks planned for this session; each person ticks their own copy.
  planned_tasks text[] not null default '{}',
  unique (pact_id, session_date, start_time),
  check (end_time > start_time),
  check (coalesce(array_length(planned_tasks, 1), 0) <= 8)
);
create index sessions_pact_idx on public.sessions (pact_id);

-- ---------------------------------------------------------------- check_ins (owned by Check-in)
-- One check-in per person per session. A planned break has no attendance.
create table public.check_ins (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       checkin_kind not null default 'attended',
  attendance attendance,
  -- [{ "title": "Review recursion notes", "done": true }]
  tasks      jsonb not null default '[]'::jsonb
             check (jsonb_typeof(tasks) = 'array' and jsonb_array_length(tasks) <= 8),
  note       text check (note is null or char_length(note) between 1 and 280),
  -- Path in Supabase Storage once photo upload exists; unused for now.
  photo_path text,
  created_at timestamptz not null default now(),
  unique (session_id, user_id),
  check ((kind = 'attended') = (attendance is not null))
);
create index check_ins_user_idx on public.check_ins (user_id);

-- ---------------------------------------------------------------- Data API access
revoke all on public.sessions, public.check_ins from anon, authenticated;

grant select                 on public.sessions  to authenticated;
grant select, insert, delete on public.check_ins to authenticated;

-- ---------------------------------------------------------------- row-level security
alter table public.sessions  enable row level security;
alter table public.check_ins enable row level security;

create policy "read sessions of my pacts" on public.sessions for select to authenticated
  using (exists (select 1 from public.pacts p where p.id = pact_id
                 and (p.creator_id = (select auth.uid()) or p.partner_id = (select auth.uid()))));

-- Both people in a Pact can read each other's check-ins for its sessions.
create policy "read check-ins of my pacts" on public.check_ins for select to authenticated
  using (exists (select 1 from public.sessions s join public.pacts p on p.id = s.pact_id
                 where s.id = session_id
                 and (p.creator_id = (select auth.uid()) or p.partner_id = (select auth.uid()))));

-- You can only check in as yourself, and only for a session of your own Pact.
create policy "check in for my sessions" on public.check_ins for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.sessions s join public.pacts p on p.id = s.pact_id
                where s.id = session_id
                and (p.creator_id = (select auth.uid()) or p.partner_id = (select auth.uid())))
  );

-- "Undo and edit" deletes your own check-in so you can send a new one.
create policy "undo my check-in" on public.check_ins for delete to authenticated
  using (user_id = (select auth.uid()));
