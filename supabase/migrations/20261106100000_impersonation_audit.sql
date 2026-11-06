create table public.impersonation_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete restrict,
  target_user_id uuid not null references auth.users (id) on delete restrict,
  token_nonce uuid not null default gen_random_uuid(),
  reason text not null check (length(trim(reason)) between 10 and 500),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  constraint impersonation_sessions_distinct_users check (admin_id <> target_user_id),
  constraint impersonation_sessions_valid_expiry check (expires_at > started_at)
);

create index impersonation_sessions_admin_active_idx
  on public.impersonation_sessions (admin_id, expires_at)
  where ended_at is null;
create unique index impersonation_sessions_one_active_per_admin_idx
  on public.impersonation_sessions (admin_id)
  where ended_at is null;

create table public.audit_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.impersonation_sessions (id) on delete restrict,
  admin_id uuid not null references auth.users (id) on delete restrict,
  target_user_id uuid not null references auth.users (id) on delete restrict,
  action text not null,
  entity_table text,
  entity_id text,
  reason text,
  occurred_at timestamptz not null default now(),
  client_ip inet
);

create index audit_events_session_time_idx
  on public.audit_events (session_id, occurred_at desc);
create index audit_events_target_time_idx
  on public.audit_events (target_user_id, occurred_at desc);
create index audit_events_admin_time_idx
  on public.audit_events (admin_id, occurred_at desc);

alter table public.impersonation_sessions enable row level security;
alter table public.audit_events enable row level security;

revoke all on public.impersonation_sessions, public.audit_events from public, anon, authenticated;
grant select on public.audit_events to authenticated;

create function public.is_current_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and exists (
      select 1
      from auth.users
      where id = (select auth.uid())
        and raw_app_meta_data ->> 'role' = 'admin'
    );
$$;

revoke all on function public.is_current_admin() from public;
grant execute on function public.is_current_admin() to authenticated;

create policy "Current admins can read audit events"
  on public.audit_events for select
  to authenticated
  using (public.is_current_admin());

create function public.request_client_ip()
returns inet
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  headers jsonb;
  raw_ip text;
begin
  raw_ip := current_setting('request.headers', true);
  if raw_ip is null or raw_ip = '' then
    return null;
  end if;

  begin
    headers := raw_ip::jsonb;
  exception when invalid_text_representation then
    return null;
  end;

  raw_ip := coalesce(
    headers ->> 'x-real-ip',
    headers ->> 'cf-connecting-ip',
    headers ->> 'x-forwarded-for'
  );
  if raw_ip is null or trim(raw_ip) = '' then
    return null;
  end if;

  begin
    return split_part(raw_ip, ',', 1)::inet;
  exception when invalid_text_representation then
    return null;
  end;
end;
$$;

revoke all on function public.request_client_ip() from public;

create function public.request_impersonation_token()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  headers jsonb;
  client_info text;
  token text;
begin
  client_info := current_setting('request.headers', true);
  if client_info is null or client_info = '' then
    return null;
  end if;

  begin
    headers := client_info::jsonb;
  exception when invalid_text_representation then
    return null;
  end;

  client_info := headers ->> 'x-client-info';
  if client_info is null or position('; impersonation=' in client_info) = 0 then
    return null;
  end if;

  token := nullif(split_part(client_info, '; impersonation=', 2), '');
  if token is null or position(';' in token) > 0 then
    raise exception 'Invalid impersonation session token.';
  end if;
  return token;
end;
$$;
revoke all on function public.request_impersonation_token() from public;

create function public.active_impersonation_session_id()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  parts text[];
  token_admin_id uuid;
  token_target_id uuid;
  token_session_id uuid;
  token_nonce_value uuid;
  session_row public.impersonation_sessions%rowtype;
begin
  token := public.request_impersonation_token();
  if token is null then
    return null;
  end if;

  parts := string_to_array(token, '.');
  if cardinality(parts) <> 4 then
    raise exception 'Invalid impersonation session token.';
  end if;

  begin
    token_admin_id := parts[1]::uuid;
    token_target_id := parts[2]::uuid;
    token_session_id := parts[3]::uuid;
    token_nonce_value := parts[4]::uuid;
  exception when invalid_text_representation then
    raise exception 'Invalid impersonation session token.';
  end;

  if auth.uid() is null or token_admin_id <> (select auth.uid()) then
    raise exception 'Invalid impersonation session token.';
  end if;

  select *
    into session_row
  from public.impersonation_sessions
  where id = token_session_id
    and admin_id = token_admin_id
    and target_user_id = token_target_id
    and impersonation_sessions.token_nonce = token_nonce_value
  for share;

  if not found or session_row.ended_at is not null then
    raise exception 'Invalid impersonation session token.';
  end if;

  if session_row.expires_at <= now() then
    update public.impersonation_sessions
    set ended_at = now()
    where id = session_row.id
      and ended_at is null;

    insert into public.audit_events (
      session_id, admin_id, target_user_id, action, reason, client_ip
    )
    values (
      session_row.id,
      session_row.admin_id,
      session_row.target_user_id,
      'session_expired',
      session_row.reason,
      public.request_client_ip()
    );
    return null;
  end if;

  if not public.is_current_admin() then
    update public.impersonation_sessions
    set ended_at = now()
    where id = session_row.id
      and ended_at is null;

    insert into public.audit_events (
      session_id, admin_id, target_user_id, action, reason, client_ip
    )
    values (
      session_row.id,
      session_row.admin_id,
      session_row.target_user_id,
      'session_revoked',
      session_row.reason,
      public.request_client_ip()
    );
    return null;
  end if;

  return session_row.id;
end;
$$;

create function public.effective_user_id()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  session_id uuid;
  target_id uuid;
begin
  token := public.request_impersonation_token();
  if token is null then
    return auth.uid();
  end if;

  session_id := public.active_impersonation_session_id();
  if session_id is null then
    return null;
  end if;

  select target_user_id
    into target_id
  from public.impersonation_sessions
  where id = session_id;
  return target_id;
end;
$$;

revoke all on function public.active_impersonation_session_id() from public;
revoke all on function public.effective_user_id() from public;
grant execute on function public.effective_user_id() to authenticated;

create function public.start_impersonation(target_user_id uuid, reason text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  new_session public.impersonation_sessions%rowtype;
  previous_session record;
begin
  if actor_id is null or not public.is_current_admin() then
    raise exception 'Only an authorized administrator can impersonate users.';
  end if;
  if target_user_id is null or target_user_id = actor_id then
    raise exception 'Choose another user to impersonate.';
  end if;
  if not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The target user does not exist.';
  end if;
  if reason is null or length(trim(reason)) not between 10 and 500 then
    raise exception 'An audit reason of 10 to 500 characters is required.';
  end if;

  for previous_session in
    update public.impersonation_sessions
    set ended_at = now()
    where admin_id = actor_id
      and ended_at is null
    returning id, target_user_id, reason, expires_at
  loop
    insert into public.audit_events (
      session_id, admin_id, target_user_id, action, reason, client_ip
    )
    values (
      previous_session.id,
      actor_id,
      previous_session.target_user_id,
      case
        when previous_session.expires_at <= now() then 'session_expired'
        else 'session_replaced'
      end,
      previous_session.reason,
      public.request_client_ip()
    );
  end loop;

  insert into public.impersonation_sessions (
    admin_id, target_user_id, reason, started_at, expires_at
  )
  values (
    actor_id, target_user_id, trim(reason), now(), now() + interval '30 minutes'
  )
  returning * into new_session;

  insert into public.audit_events (
    session_id, admin_id, target_user_id, action, reason, client_ip
  )
  values (
    new_session.id,
    actor_id,
    target_user_id,
    'session_start',
    new_session.reason,
    public.request_client_ip()
  );

  return format(
    '%s.%s.%s.%s',
    new_session.admin_id,
    new_session.target_user_id,
    new_session.id,
    new_session.token_nonce
  );
end;
$$;

create function public.stop_impersonation(impersonation_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  parts text[];
  token_admin_id uuid;
  token_target_id uuid;
  token_session_id uuid;
  token_nonce_value uuid;
  session_row public.impersonation_sessions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in as the administrator who started this session.';
  end if;

  parts := string_to_array(coalesce(impersonation_token, ''), '.');
  if cardinality(parts) <> 4 then
    raise exception 'Invalid impersonation session token.';
  end if;
  begin
    token_admin_id := parts[1]::uuid;
    token_target_id := parts[2]::uuid;
    token_session_id := parts[3]::uuid;
    token_nonce_value := parts[4]::uuid;
  exception when invalid_text_representation then
    raise exception 'Invalid impersonation session token.';
  end;

  if token_admin_id <> (select auth.uid()) then
    raise exception 'Only the administrator who started this session can stop it.';
  end if;

  select *
    into session_row
  from public.impersonation_sessions
  where id = token_session_id
    and admin_id = token_admin_id
    and target_user_id = token_target_id
    and impersonation_sessions.token_nonce = token_nonce_value
  for update;
  if not found then
    raise exception 'The impersonation session token is invalid.';
  end if;

  if session_row.ended_at is null then
    update public.impersonation_sessions
    set ended_at = now()
    where id = session_row.id;
  end if;

  insert into public.audit_events (
    session_id, admin_id, target_user_id, action, reason, client_ip
  )
  values (
    session_row.id,
    session_row.admin_id,
    session_row.target_user_id,
    'session_stop',
    session_row.reason,
    public.request_client_ip()
  );
end;
$$;

revoke all on function public.start_impersonation(uuid, text) from public;
revoke all on function public.stop_impersonation(text) from public;
grant execute on function public.start_impersonation(uuid, text) to authenticated;
grant execute on function public.stop_impersonation(text) to authenticated;

create function public.prevent_audit_event_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Audit events are append-only.';
end;
$$;

create trigger audit_events_are_immutable
  before update or delete on public.audit_events
  for each row execute procedure public.prevent_audit_event_changes();
create trigger audit_events_cannot_be_truncated
  before truncate on public.audit_events
  for each statement execute procedure public.prevent_audit_event_changes();
revoke all on function public.prevent_audit_event_changes() from public;

create function public.audit_impersonated_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  session_id uuid;
  session_row public.impersonation_sessions%rowtype;
  row_data jsonb;
  entity_id text;
begin
  session_id := public.active_impersonation_session_id();
  if session_id is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  select *
    into session_row
  from public.impersonation_sessions
  where id = session_id;

  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  entity_id := case tg_table_name
    when 'follows' then (row_data ->> 'follower_id') || ':' || (row_data ->> 'followed_id')
    when 'comment_likes' then (row_data ->> 'comment_id') || ':' || (row_data ->> 'user_id')
    when 'post_reactions' then
      (row_data ->> 'post_id') || ':' || (row_data ->> 'user_id') || ':' || (row_data ->> 'reaction_type')
    when 'post_views' then (row_data ->> 'post_id') || ':' || (row_data ->> 'viewer_id')
    when 'share_group_members' then (row_data ->> 'group_id') || ':' || (row_data ->> 'user_id')
    else coalesce(
      row_data ->> 'id',
      row_data ->> 'user_id',
      row_data ->> 'post_id',
      row_data ->> 'comment_id',
      row_data ->> 'group_id',
      row_data ->> 'follower_id',
      row_data ->> 'sender_id'
    )
  end;

  insert into public.audit_events (
    session_id, admin_id, target_user_id, action, entity_table, entity_id, reason, client_ip
  )
  values (
    session_row.id,
    session_row.admin_id,
    session_row.target_user_id,
    lower(tg_op),
    tg_table_schema || '.' || tg_table_name,
    entity_id,
    session_row.reason,
    public.request_client_ip()
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.audit_impersonated_mutation() from public;

create trigger audit_profiles_mutations
  after insert or update or delete on public.profiles
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_posts_mutations
  after insert or update or delete on public.posts
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_post_comments_mutations
  after insert or update or delete on public.post_comments
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_comment_likes_mutations
  after insert or update or delete on public.comment_likes
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_post_reactions_mutations
  after insert or update or delete on public.post_reactions
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_follows_mutations
  after insert or update or delete on public.follows
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_post_views_mutations
  after insert or update or delete on public.post_views
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_direct_messages_mutations
  after insert or update or delete on public.direct_messages
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_share_groups_mutations
  after insert or update or delete on public.share_groups
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_share_group_members_mutations
  after insert or update or delete on public.share_group_members
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_group_post_shares_mutations
  after insert or update or delete on public.group_post_shares
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_post_email_shares_mutations
  after insert or update or delete on public.post_email_shares
  for each row execute procedure public.audit_impersonated_mutation();
create trigger audit_storage_object_mutations
  after insert or update or delete on storage.objects
  for each row execute procedure public.audit_impersonated_mutation();

drop policy "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select public.effective_user_id()) = id)
  with check ((select public.effective_user_id()) = id);

drop policy "Authenticated users can create their own posts" on public.posts;
drop policy "Authors can update their own posts" on public.posts;
drop policy "Authors can delete their own posts" on public.posts;
create policy "Authenticated users can create their own posts"
  on public.posts for insert to authenticated
  with check ((select public.effective_user_id()) = author_id);
create policy "Authors can update their own posts"
  on public.posts for update to authenticated
  using ((select public.effective_user_id()) = author_id)
  with check ((select public.effective_user_id()) = author_id);
create policy "Authors can delete their own posts"
  on public.posts for delete to authenticated
  using ((select public.effective_user_id()) = author_id);

drop policy "Users can create comments as themselves" on public.post_comments;
drop policy "Users can delete their own comments" on public.post_comments;
drop policy "Post authors can delete comments on their posts" on public.post_comments;
create policy "Users can create comments as themselves"
  on public.post_comments for insert to authenticated
  with check ((select public.effective_user_id()) = author_id);
create policy "Users can delete their own comments"
  on public.post_comments for delete to authenticated
  using (
    author_id = (select public.effective_user_id())
    or exists (
      select 1
      from public.posts
      where posts.id = post_comments.post_id
        and posts.author_id = (select public.effective_user_id())
    )
  );

drop policy "Users can like comments as themselves" on public.comment_likes;
drop policy "Users can remove their own comment likes" on public.comment_likes;
create policy "Users can like comments as themselves"
  on public.comment_likes for insert to authenticated
  with check ((select public.effective_user_id()) = user_id);
create policy "Users can remove their own comment likes"
  on public.comment_likes for delete to authenticated
  using ((select public.effective_user_id()) = user_id);

drop policy "Users can create reactions as themselves" on public.post_reactions;
drop policy "Users can remove their own reactions" on public.post_reactions;
create policy "Users can create reactions as themselves"
  on public.post_reactions for insert to authenticated
  with check ((select public.effective_user_id()) = user_id);
create policy "Users can remove their own reactions"
  on public.post_reactions for delete to authenticated
  using ((select public.effective_user_id()) = user_id);

drop policy "Users can follow as themselves" on public.follows;
drop policy "Users can unfollow as themselves" on public.follows;
create policy "Users can follow as themselves"
  on public.follows for insert to authenticated
  with check ((select public.effective_user_id()) = follower_id);
create policy "Users can unfollow as themselves"
  on public.follows for delete to authenticated
  using ((select public.effective_user_id()) = follower_id);

drop policy "Users can read their own post views" on public.post_views;
drop policy "Users can record views on other users posts" on public.post_views;
create policy "Users can read their own post views"
  on public.post_views for select to authenticated
  using ((select public.effective_user_id()) = viewer_id);
create policy "Users can record views on other users posts"
  on public.post_views for insert to authenticated
  with check (
    viewer_id = (select public.effective_user_id())
    and exists (
      select 1 from public.posts
      where posts.id = post_id
        and posts.author_id <> (select public.effective_user_id())
    )
  );

drop policy "Users can read messages they sent or received" on public.direct_messages;
drop policy "Users can send messages as themselves" on public.direct_messages;
drop policy "Recipients can mark received messages as read" on public.direct_messages;
create policy "Users can read messages they sent or received"
  on public.direct_messages for select to authenticated
  using (
    (select public.effective_user_id()) = sender_id
    or (select public.effective_user_id()) = recipient_id
  );
create policy "Users can send messages as themselves"
  on public.direct_messages for insert to authenticated
  with check (
    (select public.effective_user_id()) = sender_id
    and sender_id <> recipient_id
  );
create policy "Recipients can mark received messages as read"
  on public.direct_messages for update to authenticated
  using ((select public.effective_user_id()) = recipient_id)
  with check ((select public.effective_user_id()) = recipient_id);

drop policy "Group members can read their groups" on public.share_groups;
drop policy "Users can create share groups" on public.share_groups;
create policy "Group members can read their groups"
  on public.share_groups for select to authenticated
  using (public.is_share_group_member(id, (select public.effective_user_id())));
create policy "Users can create share groups"
  on public.share_groups for insert to authenticated
  with check ((select public.effective_user_id()) = created_by);

drop policy "Group members can read group membership" on public.share_group_members;
drop policy "Group owners can add members" on public.share_group_members;
drop policy "Group owners or members can remove membership" on public.share_group_members;
create policy "Group members can read group membership"
  on public.share_group_members for select to authenticated
  using (public.is_share_group_member(group_id, (select public.effective_user_id())));
create policy "Group owners can add members"
  on public.share_group_members for insert to authenticated
  with check (
    exists (
      select 1
      from public.share_groups
      where id = group_id
        and created_by = (select public.effective_user_id())
    )
  );
create policy "Group owners or members can remove membership"
  on public.share_group_members for delete to authenticated
  using (
    user_id = (select public.effective_user_id())
    or exists (
      select 1
      from public.share_groups
      where id = group_id
        and created_by = (select public.effective_user_id())
        and user_id <> (select public.effective_user_id())
    )
  );

drop policy "Group members can read shared posts" on public.group_post_shares;
drop policy "Group members can share posts" on public.group_post_shares;
create policy "Group members can read shared posts"
  on public.group_post_shares for select to authenticated
  using (public.is_share_group_member(group_id, (select public.effective_user_id())));
create policy "Group members can share posts"
  on public.group_post_shares for insert to authenticated
  with check (
    shared_by = (select public.effective_user_id())
    and public.is_share_group_member(group_id, (select public.effective_user_id()))
  );

drop policy "Users can read their email shares" on public.post_email_shares;
drop policy "Users can record email shares as themselves" on public.post_email_shares;
create policy "Users can read their email shares"
  on public.post_email_shares for select to authenticated
  using (shared_by = (select public.effective_user_id()));
create policy "Users can record email shares as themselves"
  on public.post_email_shares for insert to authenticated
  with check (shared_by = (select public.effective_user_id()));

create or replace function public.record_post_view(target_post_id uuid)
returns table (recorded boolean, views_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := public.effective_user_id();
  inserted_count integer;
  current_views integer;
  target_author_id uuid;
begin
  if viewer_id is null then
    raise exception 'Sign in to record a post view.';
  end if;

  select posts.author_id, posts.views_count
    into target_author_id, current_views
  from public.posts
  where posts.id = target_post_id;
  if target_author_id is null then
    raise exception 'Post not found.';
  end if;
  if target_author_id = viewer_id then
    return query select false, current_views;
    return;
  end if;

  insert into public.post_views (post_id, viewer_id)
  values (target_post_id, viewer_id)
  on conflict (post_id, viewer_id) do nothing;
  get diagnostics inserted_count = row_count;

  select posts.views_count into current_views
  from public.posts
  where posts.id = target_post_id;

  return query select inserted_count = 1, current_views;
end;
$$;

create or replace function public.create_share_group(group_name text)
returns table (id uuid, name text, created_by uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := public.effective_user_id();
  new_group_id uuid;
begin
  if actor_id is null then
    raise exception 'Sign in to create a group.';
  end if;
  if length(trim(group_name)) not between 1 and 80 then
    raise exception 'Group names must be between 1 and 80 characters.';
  end if;

  insert into public.share_groups (name, created_by)
  values (trim(group_name), actor_id)
  returning share_groups.id into new_group_id;

  insert into public.share_group_members (group_id, user_id)
  values (new_group_id, actor_id);

  return query
  select share_groups.id, share_groups.name, share_groups.created_by
  from public.share_groups
  where share_groups.id = new_group_id;
end;
$$;

drop policy "Users can upload their own avatars" on storage.objects;
drop policy "Users can replace their own avatars" on storage.objects;
drop policy "Users can upload their own post media" on storage.objects;
drop policy "Users can delete their own post media" on storage.objects;
create policy "Users can upload their own avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.effective_user_id())::text
  );
create policy "Users can replace their own avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.effective_user_id())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select public.effective_user_id())::text
  );
create policy "Users can upload their own post media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = (select public.effective_user_id())::text
  );
create policy "Users can delete their own post media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = (select public.effective_user_id())::text
  );
