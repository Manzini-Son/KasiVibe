create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self_block check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_id_idx on public.user_blocks (blocked_id);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from public, anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;

create policy "Users can read their own blocks"
  on public.user_blocks for select to authenticated
  using (blocker_id = (select public.effective_user_id()));
create policy "Users can block other users as themselves"
  on public.user_blocks for insert to authenticated
  with check (
    blocker_id = (select public.effective_user_id())
    and blocker_id <> blocked_id
  );
create policy "Users can unblock users they blocked"
  on public.user_blocks for delete to authenticated
  using (blocker_id = (select public.effective_user_id()));

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.is_user_blocked(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_blocks
    where (
      blocker_id = public.effective_user_id()
      and blocked_id = target_user_id
    ) or (
      blocker_id = target_user_id
      and blocked_id = public.effective_user_id()
    )
  );
$$;
revoke all on function private.is_user_blocked(uuid) from public, anon, authenticated;
grant execute on function private.is_user_blocked(uuid) to authenticated;

create policy "Users cannot see profiles that blocked them"
  on public.profiles as restrictive for select to authenticated
  using (
    id = (select public.effective_user_id())
    or not private.is_user_blocked(id)
    or exists (
      select 1
      from public.user_blocks
      where blocker_id = (select public.effective_user_id())
        and blocked_id = profiles.id
    )
  );

create policy "Users cannot see posts from blocked accounts"
  on public.posts as restrictive for select to authenticated
  using (
    author_id = (select public.effective_user_id())
    or not private.is_user_blocked(author_id)
  );

create policy "Users cannot see comments from blocked accounts"
  on public.post_comments as restrictive for select to authenticated
  using (
    not private.is_user_blocked(author_id)
    and exists (
      select 1
      from public.posts
      where posts.id = post_comments.post_id
        and not private.is_user_blocked(posts.author_id)
    )
  );

create policy "Users cannot see reactions from blocked accounts"
  on public.post_reactions as restrictive for select to authenticated
  using (
    not private.is_user_blocked(user_id)
    and exists (
      select 1
      from public.posts
      where posts.id = post_reactions.post_id
        and not private.is_user_blocked(posts.author_id)
    )
  );

create policy "Users cannot see likes from blocked accounts"
  on public.comment_likes as restrictive for select to authenticated
  using (
    not private.is_user_blocked(user_id)
    and exists (
      select 1
      from public.post_comments
      where post_comments.id = comment_likes.comment_id
        and not private.is_user_blocked(post_comments.author_id)
    )
  );

create policy "Users cannot see follows involving blocked accounts"
  on public.follows as restrictive for select to authenticated
  using (
    not private.is_user_blocked(follower_id)
    and not private.is_user_blocked(followed_id)
  );

drop policy "Users can create comments as themselves" on public.post_comments;
create policy "Users can create comments as themselves"
  on public.post_comments for insert to authenticated
  with check (
    (select public.effective_user_id()) = author_id
    and exists (
      select 1
      from public.posts
      where posts.id = post_comments.post_id
        and not private.is_user_blocked(posts.author_id)
    )
  );

drop policy "Users can like comments as themselves" on public.comment_likes;
create policy "Users can like comments as themselves"
  on public.comment_likes for insert to authenticated
  with check (
    (select public.effective_user_id()) = user_id
    and exists (
      select 1
      from public.post_comments
      join public.posts on posts.id = post_comments.post_id
      where post_comments.id = comment_likes.comment_id
        and not private.is_user_blocked(post_comments.author_id)
        and not private.is_user_blocked(posts.author_id)
    )
  );

drop policy "Users can create reactions as themselves" on public.post_reactions;
create policy "Users can create reactions as themselves"
  on public.post_reactions for insert to authenticated
  with check (
    (select public.effective_user_id()) = user_id
    and exists (
      select 1
      from public.posts
      where posts.id = post_reactions.post_id
        and not private.is_user_blocked(posts.author_id)
    )
  );

drop policy "Users can follow as themselves" on public.follows;
create policy "Users can follow as themselves"
  on public.follows for insert to authenticated
  with check (
    (select public.effective_user_id()) = follower_id
    and not private.is_user_blocked(followed_id)
  );

drop policy "Users can read messages they sent or received" on public.direct_messages;
drop policy "Users can send messages as themselves" on public.direct_messages;
drop policy "Recipients can mark received messages as read" on public.direct_messages;
create policy "Users can read messages they sent or received"
  on public.direct_messages for select to authenticated
  using (
    (
      (select public.effective_user_id()) = sender_id
      or (select public.effective_user_id()) = recipient_id
    )
    and not private.is_user_blocked(
      case
        when (select public.effective_user_id()) = sender_id then recipient_id
        else sender_id
      end
    )
  );
create policy "Users can send messages as themselves"
  on public.direct_messages for insert to authenticated
  with check (
    (select public.effective_user_id()) = sender_id
    and sender_id <> recipient_id
    and not private.is_user_blocked(recipient_id)
  );
create policy "Recipients can mark received messages as read"
  on public.direct_messages for update to authenticated
  using (
    (select public.effective_user_id()) = recipient_id
    and not private.is_user_blocked(sender_id)
  )
  with check (
    (select public.effective_user_id()) = recipient_id
    and not private.is_user_blocked(sender_id)
  );

create function public.remove_follows_between_blocked_users()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followed_id = new.blocked_id)
     or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  return new;
end;
$$;
revoke all on function public.remove_follows_between_blocked_users() from public;

create trigger remove_follows_after_user_block
  after insert on public.user_blocks
  for each row execute procedure public.remove_follows_between_blocked_users();

create function public.reject_views_of_blocked_users()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author_id uuid;
begin
  select author_id into post_author_id
  from public.posts
  where id = new.post_id;

  if post_author_id is null or private.is_user_blocked(post_author_id) then
    raise exception 'This post is unavailable.';
  end if;
  return new;
end;
$$;
revoke all on function public.reject_views_of_blocked_users() from public;

create trigger reject_views_of_blocked_users_before_insert
  before insert on public.post_views
  for each row execute procedure public.reject_views_of_blocked_users();
