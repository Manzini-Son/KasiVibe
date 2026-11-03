create table public.post_views (
  post_id uuid not null references public.posts (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);

create index post_views_viewer_id_idx on public.post_views (viewer_id);

alter table public.post_views enable row level security;

create policy "Users can read their own post views"
  on public.post_views for select
  to authenticated
  using ((select auth.uid()) = viewer_id);

create policy "Users can record views as themselves"
  on public.post_views for insert
  to authenticated
  with check ((select auth.uid()) = viewer_id);

grant select, insert on public.post_views to authenticated;

create function public.sync_post_view_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.posts
  set views_count = views_count + 1
  where id = new.post_id;
  return new;
end;
$$;

create trigger on_post_view_recorded
  after insert on public.post_views
  for each row execute procedure public.sync_post_view_count();

create function public.record_post_view(target_post_id uuid)
returns table (recorded boolean, views_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
  current_views integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in to record a post view.';
  end if;

  insert into public.post_views (post_id, viewer_id)
  values (target_post_id, (select auth.uid()))
  on conflict (post_id, viewer_id) do nothing;
  get diagnostics inserted_count = row_count;

  select posts.views_count into current_views
  from public.posts
  where posts.id = target_post_id;
  if current_views is null then
    raise exception 'Post not found.';
  end if;

  return query select inserted_count = 1, current_views;
end;
$$;

revoke all on function public.record_post_view(uuid) from public;
grant execute on function public.record_post_view(uuid) to authenticated;

create policy "Post authors can delete comments on their posts"
  on public.post_comments for delete
  to authenticated
  using (
    exists (
      select 1
      from public.posts
      where posts.id = post_comments.post_id
        and posts.author_id = (select auth.uid())
    )
  );

alter table public.post_comments replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'posts'
    ) then
      execute 'alter publication supabase_realtime add table public.posts';
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'post_comments'
    ) then
      execute 'alter publication supabase_realtime add table public.post_comments';
    end if;
  end if;
end;
$$;
