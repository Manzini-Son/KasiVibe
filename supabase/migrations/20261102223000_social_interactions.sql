alter table public.posts
  add column comments_count integer not null default 0
    check (comments_count >= 0);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (
    length(trim(content)) between 1 and 2000
  ),
  likes_count integer not null default 0 check (likes_count >= 0),
  created_at timestamptz not null default now()
);

create index post_comments_post_created_at_idx
  on public.post_comments (post_id, created_at desc);

create table public.comment_likes (
  comment_id uuid not null references public.post_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table public.post_reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  reaction_type text not null check (reaction_type in ('sharp', 'boza')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, reaction_type)
);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followed_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint follows_no_self_follow check (follower_id <> followed_id)
);

create index follows_followed_id_idx on public.follows (followed_id);

alter table public.post_comments enable row level security;
alter table public.comment_likes enable row level security;
alter table public.post_reactions enable row level security;
alter table public.follows enable row level security;

create policy "Comments are publicly readable"
  on public.post_comments for select
  to anon, authenticated
  using (true);

create policy "Users can create comments as themselves"
  on public.post_comments for insert
  to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Users can delete their own comments"
  on public.post_comments for delete
  to authenticated
  using ((select auth.uid()) = author_id);

create policy "Comment likes are publicly readable"
  on public.comment_likes for select
  to anon, authenticated
  using (true);

create policy "Users can like comments as themselves"
  on public.comment_likes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can remove their own comment likes"
  on public.comment_likes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Reactions are publicly readable"
  on public.post_reactions for select
  to anon, authenticated
  using (true);

create policy "Users can create reactions as themselves"
  on public.post_reactions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can remove their own reactions"
  on public.post_reactions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Follows are publicly readable"
  on public.follows for select
  to anon, authenticated
  using (true);

create policy "Users can follow as themselves"
  on public.follows for insert
  to authenticated
  with check ((select auth.uid()) = follower_id);

create policy "Users can unfollow as themselves"
  on public.follows for delete
  to authenticated
  using ((select auth.uid()) = follower_id);

grant select on public.post_comments, public.comment_likes, public.post_reactions, public.follows
  to anon, authenticated;
grant insert, delete on public.post_comments, public.comment_likes, public.post_reactions, public.follows
  to authenticated;

create function public.sync_post_comment_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.posts
    set comments_count = comments_count + 1
    where id = new.post_id;
    return new;
  end if;

  update public.posts
  set comments_count = greatest(0, comments_count - 1)
  where id = old.post_id;
  return old;
end;
$$;

create trigger on_post_comment_changed
  after insert or delete on public.post_comments
  for each row execute procedure public.sync_post_comment_count();

create function public.sync_comment_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_comment_id uuid;
  count_delta integer;
begin
  if tg_op = 'INSERT' then
    target_comment_id := new.comment_id;
    count_delta := 1;
  else
    target_comment_id := old.comment_id;
    count_delta := -1;
  end if;

  update public.post_comments
  set likes_count = greatest(0, likes_count + count_delta)
  where id = target_comment_id;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;

create trigger on_comment_like_changed
  after insert or delete on public.comment_likes
  for each row execute procedure public.sync_comment_like_count();

create function public.sync_post_reaction_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_post_id uuid;
  target_reaction_type text;
  count_delta integer;
begin
  if tg_op = 'INSERT' then
    target_post_id := new.post_id;
    target_reaction_type := new.reaction_type;
    count_delta := 1;
  else
    target_post_id := old.post_id;
    target_reaction_type := old.reaction_type;
    count_delta := -1;
  end if;

  if target_reaction_type = 'sharp' then
    update public.posts
    set sharp_count = greatest(0, sharp_count + count_delta)
    where id = target_post_id;
  else
    update public.posts
    set boza_count = greatest(0, boza_count + count_delta)
    where id = target_post_id;
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;

create trigger on_post_reaction_changed
  after insert or delete on public.post_reactions
  for each row execute procedure public.sync_post_reaction_count();

create function public.sync_follow_counts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  follower_profile_id uuid;
  followed_profile_id uuid;
  count_delta integer;
begin
  if tg_op = 'INSERT' then
    follower_profile_id := new.follower_id;
    followed_profile_id := new.followed_id;
    count_delta := 1;
  else
    follower_profile_id := old.follower_id;
    followed_profile_id := old.followed_id;
    count_delta := -1;
  end if;

  update public.profiles
  set following_count = greatest(0, following_count + count_delta)
  where id = follower_profile_id;

  update public.profiles
  set followers_count = greatest(0, followers_count + count_delta)
  where id = followed_profile_id;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;

create trigger on_follow_changed
  after insert or delete on public.follows
  for each row execute procedure public.sync_follow_counts();
