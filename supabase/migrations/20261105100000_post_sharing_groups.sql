alter table public.posts
  add column shared_post_id uuid references public.posts (id) on delete cascade;

alter table public.posts
  drop constraint posts_content_or_media,
  add constraint posts_content_or_media check (
    length(trim(content)) > 0
    or media_url is not null
    or link_url is not null
    or shared_post_id is not null
  );

drop policy "Users can record views as themselves" on public.post_views;

create policy "Users can record views on other users posts"
  on public.post_views for insert
  to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (
      select 1
      from public.posts
      where posts.id = post_id
        and posts.author_id <> (select auth.uid())
    )
  );

create or replace function public.record_post_view(target_post_id uuid)
returns table (recorded boolean, views_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
  current_views integer;
  target_author_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to record a post view.';
  end if;

  select posts.author_id, posts.views_count
  into target_author_id, current_views
  from public.posts
  where posts.id = target_post_id;
  if target_author_id is null then
    raise exception 'Post not found.';
  end if;
  if target_author_id = (select auth.uid()) then
    return query select false, current_views;
    return;
  end if;

  insert into public.post_views (post_id, viewer_id)
  values (target_post_id, (select auth.uid()))
  on conflict (post_id, viewer_id) do nothing;
  get diagnostics inserted_count = row_count;

  select posts.views_count into current_views
  from public.posts
  where posts.id = target_post_id;

  return query select inserted_count = 1, current_views;
end;
$$;

create table public.share_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.share_group_members (
  group_id uuid not null references public.share_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_post_shares (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.share_groups (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  shared_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (group_id, post_id)
);

create table public.post_email_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  shared_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index share_group_members_user_id_idx on public.share_group_members (user_id);
create index group_post_shares_group_created_at_idx
  on public.group_post_shares (group_id, created_at desc);
create index group_post_shares_post_id_idx on public.group_post_shares (post_id);
create index post_email_shares_post_id_idx on public.post_email_shares (post_id);

alter table public.share_groups enable row level security;
alter table public.share_group_members enable row level security;
alter table public.group_post_shares enable row level security;
alter table public.post_email_shares enable row level security;

create function public.is_share_group_member(target_group_id uuid, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.share_group_members
    where group_id = target_group_id
      and user_id = target_user_id
  );
$$;

revoke all on function public.is_share_group_member(uuid, uuid) from public;
grant execute on function public.is_share_group_member(uuid, uuid) to authenticated;

create policy "Group members can read their groups"
  on public.share_groups for select
  to authenticated
  using (public.is_share_group_member(id, (select auth.uid())));

create policy "Users can create share groups"
  on public.share_groups for insert
  to authenticated
  with check ((select auth.uid()) = created_by);

create policy "Group members can read group membership"
  on public.share_group_members for select
  to authenticated
  using (public.is_share_group_member(group_id, (select auth.uid())));

create policy "Group owners can add members"
  on public.share_group_members for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.share_groups
      where id = group_id
        and created_by = (select auth.uid())
    )
  );

create policy "Group owners or members can remove membership"
  on public.share_group_members for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.share_groups
      where id = group_id
        and created_by = (select auth.uid())
        and user_id <> (select auth.uid())
    )
  );

create policy "Group members can read shared posts"
  on public.group_post_shares for select
  to authenticated
  using (public.is_share_group_member(group_id, (select auth.uid())));

create policy "Group members can share posts"
  on public.group_post_shares for insert
  to authenticated
  with check (
    shared_by = (select auth.uid())
    and public.is_share_group_member(group_id, (select auth.uid()))
  );

create policy "Users can read their email shares"
  on public.post_email_shares for select
  to authenticated
  using (shared_by = (select auth.uid()));

create policy "Users can record email shares as themselves"
  on public.post_email_shares for insert
  to authenticated
  with check (shared_by = (select auth.uid()));

create function public.create_share_group(group_name text)
returns table (id uuid, name text, created_by uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to create a group.';
  end if;
  if length(trim(group_name)) not between 1 and 80 then
    raise exception 'Group names must be between 1 and 80 characters.';
  end if;

  insert into public.share_groups (name, created_by)
  values (trim(group_name), (select auth.uid()))
  returning share_groups.id into new_group_id;

  insert into public.share_group_members (group_id, user_id)
  values (new_group_id, (select auth.uid()));

  return query
  select share_groups.id, share_groups.name, share_groups.created_by
  from public.share_groups
  where share_groups.id = new_group_id;
end;
$$;

revoke all on function public.create_share_group(text) from public;
grant execute on function public.create_share_group(text) to authenticated;

grant select, insert, delete on public.share_groups, public.share_group_members,
  public.group_post_shares, public.post_email_shares to authenticated;

create function public.sync_post_share_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_post_id uuid;
  count_delta integer;
begin
  if tg_op = 'INSERT' then
    target_post_id := new.post_id;
    count_delta := 1;
  else
    target_post_id := old.post_id;
    count_delta := -1;
  end if;

  update public.posts
  set shares_count = greatest(0, shares_count + count_delta)
  where id = target_post_id;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;

create trigger on_group_post_share_changed
  after insert or delete on public.group_post_shares
  for each row execute procedure public.sync_post_share_count();

create trigger on_post_email_share_changed
  after insert or delete on public.post_email_shares
  for each row execute procedure public.sync_post_share_count();

create function public.sync_wall_post_share_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_post_id uuid;
  count_delta integer;
begin
  if tg_op = 'INSERT' then
    target_post_id := new.shared_post_id;
    count_delta := 1;
  else
    target_post_id := old.shared_post_id;
    count_delta := -1;
  end if;

  if target_post_id is not null then
    update public.posts
    set shares_count = greatest(0, shares_count + count_delta)
    where id = target_post_id;
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;

create trigger on_wall_post_share_changed
  after insert or delete on public.posts
  for each row execute procedure public.sync_wall_post_share_count();
