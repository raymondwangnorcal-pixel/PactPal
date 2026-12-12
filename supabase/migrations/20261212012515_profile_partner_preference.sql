-- The profile preference uses the existing Pact partner modes for matching and invitations.
alter table public.profiles
  add column partner_preference public.partner_mode not null default 'match'
  check (partner_preference in ('match', 'invite'));
