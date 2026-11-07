-- Security hardening migration:
-- 1. Protocol validation for links and media URLs
-- 2. Upper bounds on textual columns to prevent DoS / storage exhaustion
-- 3. Self-service account deletion RPC for POPIA/App Store compliance

-- 1. URL format constraints on posts
alter table public.posts
  add constraint posts_link_url_safe_scheme
    check (link_url is null or link_url ~* '^https?://[^\s]+$'),
  add constraint posts_media_url_safe_scheme
    check (media_url is null or media_url ~* '^https?://[^\s]+$');

-- 2. Size bounds on posts to prevent DoS and memory exhaustion
alter table public.posts
  add constraint posts_content_max_length
    check (length(content) <= 3000),
  add constraint posts_link_title_max_length
    check (link_title is null or length(link_title) <= 200),
  add constraint posts_link_url_max_length
    check (link_url is null or length(link_url) <= 2048),
  add constraint posts_media_url_max_length
    check (media_url is null or length(media_url) <= 2048),
  add constraint posts_hashtags_max_count
    check (array_length(hashtags, 1) is null or array_length(hashtags, 1) <= 20);

-- 3. Size bounds on profiles to prevent DoS and feed payload bloating
alter table public.profiles
  add constraint profiles_display_name_length
    check (length(trim(display_name)) between 1 and 60),
  add constraint profiles_bio_max_length
    check (length(bio) <= 300),
  add constraint profiles_kasi_length
    check (length(trim(kasi)) between 1 and 80),
  add constraint profiles_country_length
    check (length(trim(country)) between 1 and 80),
  add constraint profiles_avatar_url_max_length
    check (avatar_url is null or length(avatar_url) <= 2048);

-- 4. Secure Account Deletion RPC
create or replace function public.delete_user_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception 'You must be signed in to delete your account.';
  end if;

  -- 1. Remove user private information (DOB)
  delete from public.account_private_information where user_id = caller_id;

  -- 2. Clean up social relationships
  delete from public.follows where follower_id = caller_id or followed_id = caller_id;
  delete from public.user_blocks where blocker_id = caller_id or blocked_id = caller_id;

  -- 3. Clean up group memberships and groups created by the user
  delete from public.share_group_members where user_id = caller_id;
  delete from public.share_groups where created_by = caller_id;

  -- 4. Delete user posts (cascades comments, likes, reactions, views)
  delete from public.posts where author_id = caller_id;

  -- 5. Delete direct messages sent or received
  delete from public.direct_messages where sender_id = caller_id or recipient_id = caller_id;

  -- 6. Delete profile
  delete from public.profiles where id = caller_id;

  -- 7. Remove or anonymize from auth.users
  begin
    delete from auth.users where id = caller_id;
  exception when foreign_key_violation then
    update auth.users
    set email = 'deleted-' || caller_id::text || '@deleted.local',
        raw_user_meta_data = '{}'::jsonb,
        raw_app_meta_data = '{"deleted": true}'::jsonb,
        encrypted_password = ''
    where id = caller_id;
  end;
end;
$$;

revoke all on function public.delete_user_account() from public;
grant execute on function public.delete_user_account() to authenticated;
