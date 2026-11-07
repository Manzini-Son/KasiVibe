alter table public.posts
  add column heart_count integer not null default 0
    check (heart_count >= 0);

alter table public.post_reactions
  drop constraint post_reactions_reaction_type_check,
  add constraint post_reactions_reaction_type_check
    check (reaction_type in ('sharp', 'boza', 'heart'));

create or replace function public.sync_post_reaction_count()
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
  elsif target_reaction_type = 'boza' then
    update public.posts
    set boza_count = greatest(0, boza_count + count_delta)
    where id = target_post_id;
  else
    update public.posts
    set heart_count = greatest(0, heart_count + count_delta)
    where id = target_post_id;
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;
  return old;
end;
$$;
