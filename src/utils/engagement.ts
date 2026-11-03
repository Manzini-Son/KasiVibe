import { Post, UserProfile, AuthUser } from '../types';

/**
 * Calculates total engagement score for a user based on their followers, posts,
 * and total reactions received on all their posts (Sharp, Boza, Comments).
 */
export function calculateUserEngagement(user: UserProfile | AuthUser, posts: Post[]): number {
  const userPosts = posts.filter(
    (p) => p.authorHandle.toLowerCase() === user.handle.toLowerCase()
  );

  let reactionScore = 0;
  for (const post of userPosts) {
    // Boza is higher intensity township praise (weight 3), Sharp is 2, Comments 2
    reactionScore += (post.sharpCount * 2) + (post.bozaCount * 3) + (post.commentsCount * 2);
  }

  const followersWeight = (user.followersCount || 0) * 1;
  const postFrequencyWeight = (userPosts.length || ('postsCount' in user ? user.postsCount : 0) || 0) * 5;

  return reactionScore + followersWeight + postFrequencyWeight;
}

/**
 * Computes suggested profiles by sorting creators dynamically by engagement score.
 * Filters out the current user so they don't see themselves as a suggested profile to follow.
 */
export function getSuggestedProfilesByEngagement(
  allProfiles: UserProfile[],
  posts: Post[],
  currentUserIdOrHandle?: string,
  limit = 5
): UserProfile[] {
  // Merge and attach dynamic engagement score
  const scored = allProfiles
    .filter((profile) => {
      if (profile.displayName.trim().toLowerCase() === 'andile danse') return false;
      if (!currentUserIdOrHandle) return true;
      const lower = currentUserIdOrHandle.toLowerCase();
      return profile.id.toLowerCase() !== lower && profile.handle.toLowerCase() !== lower;
    })
    .map((profile) => {
      const score = calculateUserEngagement(profile, posts);
      return {
        ...profile,
        engagementScore: score,
      };
    });

  // Sort descending by highest engagement score
  scored.sort((a, b) => (b.engagementScore || 0) - (a.engagementScore || 0));

  return scored.slice(0, limit);
}
