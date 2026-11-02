create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  kasi text not null,
  country text not null,
  followers_count integer not null default 0,
  following_count integer not null default 0,
  posts_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint profiles_handle_format check (handle ~ '^[a-z0-9_]{3,30}$')
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null default '',
  hashtags text[] not null default '{}',
  media_type text not null default 'none'
    check (media_type in ('none', 'image', 'video')),
  media_url text,
  link_url text,
  link_title text,
  views_count integer not null default 0,
  shares_count integer not null default 0,
  sharp_count integer not null default 0,
  boza_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint posts_content_or_media check (
    length(trim(content)) > 0 or media_url is not null or link_url is not null
  )
);

create index posts_created_at_idx on public.posts (created_at desc);
create index posts_author_id_idx on public.posts (author_id);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;

create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Posts are publicly readable"
  on public.posts for select
  to anon, authenticated
  using (true);

create policy "Authenticated users can create their own posts"
  on public.posts for insert
  to authenticated
  with check ((select auth.uid()) = author_id);

create policy "Authors can update their own posts"
  on public.posts for update
  to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

create policy "Authors can delete their own posts"
  on public.posts for delete
  to authenticated
  using ((select auth.uid()) = author_id);

grant select on public.profiles, public.posts to anon, authenticated;
revoke update on public.profiles, public.posts from authenticated;
grant update (display_name, avatar_url, bio, kasi, country)
  on public.profiles to authenticated;
grant insert, delete on public.posts to authenticated;

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_handle text;
begin
  new_handle := lower(trim(coalesce(new.raw_user_meta_data ->> 'handle', '')));

  if new_handle !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'Handle must be 3-30 characters and use only letters, numbers, or underscores';
  end if;

  insert into public.profiles (id, handle, display_name, kasi, country)
  values (
    new.id,
    new_handle,
    trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')),
    trim(coalesce(new.raw_user_meta_data ->> 'kasi', '')),
    trim(coalesce(new.raw_user_meta_data ->> 'country', ''))
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create function public.increment_profile_post_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set posts_count = posts_count + 1
  where id = new.author_id;
  return new;
end;
$$;

create trigger on_post_created
  after insert on public.posts
  for each row execute procedure public.increment_profile_post_count();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('post-media', 'post-media', true, 52428800, array[
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'
  ])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Public media is readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('avatars', 'post-media'));

create policy "Users can upload their own avatars"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can replace their own avatars"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own post media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own post media"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
