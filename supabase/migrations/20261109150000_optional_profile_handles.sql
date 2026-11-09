alter table public.profiles
  alter column handle drop not null,
  add column handle_prompt_dismissed boolean not null default false,
  drop constraint profiles_handle_key,
  drop constraint profiles_handle_format,
  add constraint profiles_handle_format
    check (handle is null or handle ~ '^[a-z0-9_]{3,30}$');

create unique index profiles_handle_unique
  on public.profiles (handle)
  where handle is not null;

grant update (handle, handle_prompt_dismissed)
  on public.profiles to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_handle text;
begin
  new_handle := nullif(
    lower(trim(coalesce(new.raw_user_meta_data ->> 'handle', ''))),
    ''
  );

  if new_handle is not null and new_handle !~ '^[a-z0-9_]{3,30}$' then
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
