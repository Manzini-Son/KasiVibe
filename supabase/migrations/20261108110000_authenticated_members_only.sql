drop policy "Profiles are publicly readable" on public.profiles;
create policy "Authenticated users can read profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy "Posts are publicly readable" on public.posts;
create policy "Authenticated users can read posts"
  on public.posts for select
  to authenticated
  using (true);

drop policy "Comments are publicly readable" on public.post_comments;
create policy "Authenticated users can read comments"
  on public.post_comments for select
  to authenticated
  using (true);

drop policy "Comment likes are publicly readable" on public.comment_likes;
create policy "Authenticated users can read comment likes"
  on public.comment_likes for select
  to authenticated
  using (true);

drop policy "Reactions are publicly readable" on public.post_reactions;
create policy "Authenticated users can read reactions"
  on public.post_reactions for select
  to authenticated
  using (true);

drop policy "Follows are publicly readable" on public.follows;
create policy "Authenticated users can read follows"
  on public.follows for select
  to authenticated
  using (true);

revoke all on table
  public.profiles,
  public.posts,
  public.post_comments,
  public.comment_likes,
  public.post_reactions,
  public.follows,
  public.post_views
from public, anon;

grant select on table
  public.profiles,
  public.posts,
  public.post_comments,
  public.comment_likes,
  public.post_reactions,
  public.follows
to authenticated;
