create table public.chat_messages (
  id           uuid primary key,
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body         text not null
    check (char_length(body) <= 2000 and body ~ U&'[^[:space:]\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]'),
  created_at   timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index chat_messages_pair_time_idx
  on public.chat_messages (sender_id, recipient_id, created_at, id);
create index chat_messages_recipient_idx on public.chat_messages (recipient_id);

revoke all on public.chat_messages from public, anon, authenticated;
grant select on public.chat_messages to authenticated;
grant insert (id, sender_id, recipient_id, body) on public.chat_messages to authenticated;

alter table public.chat_messages enable row level security;

create policy "partners read their messages" on public.chat_messages
  for select to authenticated
  using (
    (select auth.uid()) in (sender_id, recipient_id)
    and exists (
      select 1 from public.partnerships p
      where (p.user_id = sender_id and p.partner_id = recipient_id)
         or (p.user_id = recipient_id and p.partner_id = sender_id)
    )
  );

create policy "partners send as themselves" on public.chat_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.partnerships p
      where p.user_id = sender_id and p.partner_id = recipient_id
    )
  );
