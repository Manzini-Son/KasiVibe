create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (
    length(trim(content)) between 1 and 2000
  ),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint direct_messages_no_self_message check (sender_id <> recipient_id)
);

create index direct_messages_sender_created_at_idx
  on public.direct_messages (sender_id, created_at desc);
create index direct_messages_recipient_created_at_idx
  on public.direct_messages (recipient_id, created_at desc);
create index direct_messages_unread_idx
  on public.direct_messages (recipient_id, created_at desc)
  where read_at is null;

alter table public.direct_messages enable row level security;

create policy "Users can read messages they sent or received"
  on public.direct_messages for select
  to authenticated
  using (
    (select auth.uid()) = sender_id
    or (select auth.uid()) = recipient_id
  );

create policy "Users can send messages as themselves"
  on public.direct_messages for insert
  to authenticated
  with check (
    (select auth.uid()) = sender_id
    and sender_id <> recipient_id
  );

create policy "Recipients can mark received messages as read"
  on public.direct_messages for update
  to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);

grant select, insert on public.direct_messages to authenticated;
grant update (read_at) on public.direct_messages to authenticated;
