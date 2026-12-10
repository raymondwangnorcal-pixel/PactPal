-- PactPal schema for Create a Pact (and the tables other screens read).
-- Run in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run once on an empty project. Sections marked SHARED need sign-off
-- from the owners of Home, Check In, Chat and Profile.

-- ---------------------------------------------------------------- types
create type study_format   as enum ('in_person', 'virtual', 'either');
create type location_type  as enum ('in_person', 'virtual');
create type checkin_freq   as enum ('daily', 'weekly', 'before_sessions');
create type pressure_level as enum ('gentle', 'supportive', 'firm');
create type partner_mode   as enum ('current', 'match', 'invite');
-- pending  = sent to a current partner, waiting for them to accept
-- matching = looking for a new partner
-- invited  = invite link created for a friend
create type pact_status    as enum ('pending', 'matching', 'invited', 'active', 'declined', 'cancelled', 'completed');

-- ---------------------------------------------------------------- SHARED: profiles (owned by Profile)
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  display_name    text not null check (char_length(display_name) between 1 and 60),
  year            text,
  major           text,
  goals           text[] not null default '{}',
  -- [{ "days": [1,2,3,4,5], "start": "18:00", "end": "20:00" }], 0 = Sunday
  preferred_times jsonb not null default '[]'::jsonb check (jsonb_typeof(preferred_times) = 'array'),
  study_format    study_format not null default 'either',
  checkin_freq    checkin_freq not null default 'daily',
  pressure        pressure_level not null default 'supportive',
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------- SHARED: partnerships
-- One row per direction (Jamie -> Alex and Alex -> Jamie) so "my current
-- partner" is a simple lookup on user_id.
create table public.partnerships (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  partner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, partner_id),
  check (user_id <> partner_id)
);

-- ---------------------------------------------------------------- SHARED: pacts
create table public.pacts (
  id                uuid primary key default gen_random_uuid(),
  creator_id        uuid not null references public.profiles (id) on delete cascade,
  partner_id        uuid references public.profiles (id) on delete set null,
  partner_mode      partner_mode not null,
  invite_contact    text check (invite_contact is null or char_length(invite_contact) <= 120),
  invite_token      uuid unique,
  status            pact_status not null,
  name              text not null check (char_length(name) between 1 and 40),
  goal_type         text not null check (char_length(goal_type) between 1 and 30),
  start_date        date not null,
  length_weeks      smallint not null check (length_weeks in (2, 4, 6)),
  end_date          date generated always as (start_date + (length_weeks * 7 - 1)) stored,
  sessions_per_week smallint not null check (sessions_per_week between 1 and 7),
  times             jsonb not null check (jsonb_typeof(times) = 'array' and jsonb_array_length(times) >= 1),
  location_type     location_type not null,
  location_text     text check (location_text is null or char_length(location_text) <= 120),
  checkin_freq      checkin_freq not null,
  pressure          pressure_level not null,
  created_at        timestamptz not null default now(),
  check (partner_mode <> 'current' or partner_id is not null),
  check (partner_mode <> 'invite' or invite_token is not null)
);
create index pacts_creator_idx on public.pacts (creator_id);
create index pacts_partner_idx on public.pacts (partner_id);

create table public.pact_milestones (
  id      uuid primary key default gen_random_uuid(),
  pact_id uuid not null references public.pacts (id) on delete cascade,
  week    smallint not null check (week between 1 and 6),
  title   text not null check (char_length(title) between 1 and 80),
  unique (pact_id, week)
);

create table public.pact_breaks (
  id         uuid primary key default gen_random_uuid(),
  pact_id    uuid not null references public.pacts (id) on delete cascade,
  start_date date not null,
  end_date   date not null,
  check (end_date >= start_date)
);

-- Foreign-key columns used by joins and the policies below.
create index partnerships_partner_idx   on public.partnerships (partner_id);
create index pact_milestones_pact_idx   on public.pact_milestones (pact_id);
create index pact_breaks_pact_idx       on public.pact_breaks (pact_id);

-- ---------------------------------------------------------------- Data API access
-- Supabase may grant every new table to anon and authenticated by default.
-- Start from nothing and grant only what the app uses. Signed-out visitors
-- (anon) get no access at all; signed-in users still pass through RLS.
revoke all on public.profiles, public.partnerships, public.pacts,
              public.pact_milestones, public.pact_breaks
  from anon, authenticated;

grant select, insert, update on public.profiles        to authenticated;
grant select                 on public.partnerships    to authenticated;
grant select, insert         on public.pacts           to authenticated;
grant select, insert         on public.pact_milestones to authenticated;
grant select, insert         on public.pact_breaks     to authenticated;

-- ---------------------------------------------------------------- row-level security
-- (select auth.uid()) is evaluated once per query instead of once per row.
alter table public.profiles        enable row level security;
alter table public.partnerships    enable row level security;
alter table public.pacts           enable row level security;
alter table public.pact_milestones enable row level security;
alter table public.pact_breaks     enable row level security;

-- Profiles: you can read your own and your partners'; you can only write your own.
create policy "read own or partner profile" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (select 1 from public.partnerships p where p.user_id = (select auth.uid()) and p.partner_id = profiles.id)
  );
create policy "insert own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read own partnerships" on public.partnerships for select to authenticated
  using (user_id = (select auth.uid()) or partner_id = (select auth.uid()));

-- Pacts: both people in a Pact can read it; only the creator can create it.
-- (Accepting or declining a Pact needs an update policy for the partner;
-- that belongs to whoever builds the accept flow.)
create policy "read my pacts" on public.pacts for select to authenticated
  using (creator_id = (select auth.uid()) or partner_id = (select auth.uid()));
create policy "create my pacts" on public.pacts for insert to authenticated
  with check (creator_id = (select auth.uid()));

create policy "read milestones of my pacts" on public.pact_milestones for select to authenticated
  using (exists (select 1 from public.pacts p where p.id = pact_id
                 and (p.creator_id = (select auth.uid()) or p.partner_id = (select auth.uid()))));
create policy "add milestones to pacts I created" on public.pact_milestones for insert to authenticated
  with check (exists (select 1 from public.pacts p where p.id = pact_id and p.creator_id = (select auth.uid())));

create policy "read breaks of my pacts" on public.pact_breaks for select to authenticated
  using (exists (select 1 from public.pacts p where p.id = pact_id
                 and (p.creator_id = (select auth.uid()) or p.partner_id = (select auth.uid()))));
create policy "add breaks to pacts I created" on public.pact_breaks for insert to authenticated
  with check (exists (select 1 from public.pacts p where p.id = pact_id and p.creator_id = (select auth.uid())));

-- ---------------------------------------------------------------- create_pact
-- Called by the Create a Pact screen. Runs as the signed-in user (security
-- invoker), so the policies above still apply. A function body is one
-- transaction: if any insert fails, nothing is saved. Messages raised here
-- (code P0001) are shown to the user after "Couldn't send."
create or replace function public.create_pact(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me          uuid := (select auth.uid());
  mode        public.partner_mode := (p ->> 'partner_mode')::public.partner_mode;
  partner     uuid;
  new_status  public.pact_status;
  start_d     date := (p ->> 'start_date')::date;
  weeks       smallint := (p ->> 'length_weeks')::smallint;
  end_d       date;
  new_id      uuid;
  m           jsonb;
  b           jsonb;
begin
  if me is null then
    raise exception 'Sign in first.';
  end if;

  -- The database clock is UTC; allow one day so a user west of UTC can still
  -- start a Pact "today" in the evening.
  if start_d < current_date - 1 then
    raise exception 'The start date is in the past.';
  end if;
  end_d := start_d + (weeks * 7 - 1);

  if mode = 'current' then
    partner := (p ->> 'partner_id')::uuid;
    if not exists (select 1 from public.partnerships where user_id = me and partner_id = partner) then
      raise exception 'That person is not your current partner.';
    end if;
    new_status := 'pending';
  elsif mode = 'match' then
    new_status := 'matching';
  else
    new_status := 'invited';
  end if;

  insert into public.pacts (
    creator_id, partner_id, partner_mode, invite_contact, invite_token, status,
    name, goal_type, start_date, length_weeks, sessions_per_week, times,
    location_type, location_text, checkin_freq, pressure
  ) values (
    me, partner, mode,
    case when mode = 'invite' then nullif(trim(p ->> 'invite_contact'), '') end,
    case when mode = 'invite' then (p ->> 'invite_token')::uuid end,
    new_status,
    trim(p ->> 'name'), trim(p ->> 'goal_type'), start_d, weeks,
    (p ->> 'sessions_per_week')::smallint, p -> 'times',
    (p ->> 'location_type')::public.location_type,
    case when p ->> 'location_type' = 'in_person' then nullif(trim(p ->> 'location_text'), '') end,
    (p ->> 'checkin_freq')::public.checkin_freq, (p ->> 'pressure')::public.pressure_level
  )
  returning id into new_id;

  for m in select * from jsonb_array_elements(coalesce(p -> 'milestones', '[]'::jsonb)) loop
    if (m ->> 'week')::int > weeks then
      raise exception 'A milestone falls after the Pact ends.';
    end if;
    insert into public.pact_milestones (pact_id, week, title)
    values (new_id, (m ->> 'week')::smallint, trim(m ->> 'title'));
  end loop;

  for b in select * from jsonb_array_elements(coalesce(p -> 'breaks', '[]'::jsonb)) loop
    if (b ->> 'start_date')::date < start_d or (b ->> 'end_date')::date > end_d then
      raise exception 'A planned break falls outside the Pact''s dates.';
    end if;
    insert into public.pact_breaks (pact_id, start_date, end_date)
    values (new_id, (b ->> 'start_date')::date, (b ->> 'end_date')::date);
  end loop;

  return new_id;
end;
$$;

-- New functions are executable by PUBLIC (including anon) by default.
revoke execute on function public.create_pact(jsonb) from public, anon;
grant execute on function public.create_pact(jsonb) to authenticated;
