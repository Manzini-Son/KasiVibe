create table public.message_notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.message_notification_preferences enable row level security;

create policy "Users can read their own message notification preference"
  on public.message_notification_preferences for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.message_notification_preferences from anon, authenticated;
grant select on public.message_notification_preferences to authenticated;

create function public.set_message_notification_preference(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in to update message notification preferences.';
  end if;

  insert into public.message_notification_preferences (user_id, enabled, updated_at)
  values (current_user_id, p_enabled, now())
  on conflict (user_id) do update
  set enabled = excluded.enabled,
      updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.set_message_notification_preference(boolean)
  from public, anon;
grant execute on function public.set_message_notification_preference(boolean)
  to authenticated;

create table public.message_push_subscriptions (
  push_endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('web', 'expo')),
  subscription jsonb not null,
  created_at timestamptz not null default now()
);

create index message_push_subscriptions_user_id_idx
  on public.message_push_subscriptions (user_id);

alter table public.message_push_subscriptions enable row level security;

revoke all on public.message_push_subscriptions from anon, authenticated;

create function public.register_message_push_subscription(
  p_endpoint text,
  p_platform text,
  p_subscription jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in to enable message notifications.';
  end if;

  if p_platform not in ('web', 'expo') then
    raise exception 'Unsupported message notification platform.';
  end if;

  if length(trim(coalesce(p_endpoint, ''))) not between 1 and 2048 then
    raise exception 'Invalid message notification endpoint.';
  end if;

  if p_subscription is null or jsonb_typeof(p_subscription) <> 'object' then
    raise exception 'Invalid message notification subscription.';
  end if;

  delete from public.message_push_subscriptions
  where push_endpoint = p_endpoint;

  insert into public.message_push_subscriptions (
    push_endpoint,
    user_id,
    platform,
    subscription
  )
  values (
    p_endpoint,
    current_user_id,
    p_platform,
    p_subscription
  );
end;
$$;

revoke all on function public.register_message_push_subscription(text, text, jsonb)
  from public, anon;
grant execute on function public.register_message_push_subscription(text, text, jsonb)
  to authenticated;

create function public.remove_message_push_subscriptions()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.message_push_subscriptions
  where user_id = auth.uid();
$$;

revoke all on function public.remove_message_push_subscriptions()
  from public, anon;
grant execute on function public.remove_message_push_subscriptions()
  to authenticated;
