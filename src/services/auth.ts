import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import {
  AuthUser,
  Comment,
  ConversationMessage,
  DirectMessage,
  GroupSharePreview,
  Post,
  ShareGroup,
  SharedPost,
  UserProfile,
} from '../types';
import { formatTimeAgo } from '../utils/timeAgo';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  '';
const r2MediaApiUrl = process.env.EXPO_PUBLIC_R2_MEDIA_API_URL || '';
const r2PublicBaseUrl = process.env.EXPO_PUBLIC_R2_PUBLIC_BASE_URL || '';
const maxPostMediaSize = 50 * 1024 * 1024;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export async function hydrateAuthSessionFromUrl(): Promise<void> {
  if (!supabase || typeof window === 'undefined') {
    return;
  }

  const url = new URL(window.location.href);
  const hasAuthParams =
    url.searchParams.has('code') ||
    url.searchParams.has('token_hash') ||
    url.searchParams.has('access_token') ||
    url.hash.includes('access_token') ||
    url.hash.includes('refresh_token') ||
    url.hash.includes('type=');

  if (!hasAuthParams) {
    return;
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error(error.message);
  }

  if (data.session) {
    return;
  }

  const queryCode = url.searchParams.get('code');
  if (queryCode) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(queryCode);
    if (exchangeError) {
      throw new Error(exchangeError.message);
    }
  }
}

let impersonationToken: string | null = null;
let impersonationClient: ReturnType<typeof createClient> | null = null;

export interface RegistrationDetails {
  email: string;
  password: string;
  handle?: string;
  displayName: string;
  country: string;
  kasi: string;
  dateOfBirth: string;
  avatarUri?: string;
  avatarFileName?: string;
  avatarMimeType?: string;
}

export type ContentReportTargetType = 'post' | 'profile';
export type ContentReportCategory =
  | 'bullying'
  | 'hate_or_discrimination'
  | 'harassment'
  | 'impersonation'
  | 'illicit_activity'
  | 'other';

export interface RegistrationResult {
  user: AuthUser | null;
  message?: string;
  requiresEmailConfirmation?: boolean;
}

export interface NewPost {
  content: string;
  hashtags: string[];
  mediaType?: 'image' | 'video' | 'none';
  mediaUri?: string;
  existingMediaUrl?: string | null;
  mediaFileName?: string;
  mediaMimeType?: string;
  linkUrl?: string;
  linkTitle?: string;
}

interface ProfileRow {
  id: string;
  handle: string | null;
  handle_prompt_dismissed: boolean;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  kasi: string;
  country: string;
  followers_count: number;
  following_count: number;
  posts_count: number;
  message_notifications_enabled?: boolean;
  created_at: string;
}

interface PostRow {
  id: string;
  author_id: string;
  content: string;
  hashtags: string[];
  media_type: 'image' | 'video' | 'none';
  media_url: string | null;
  link_url: string | null;
  link_title: string | null;
  views_count: number;
  shares_count: number;
  sharp_count: number;
  boza_count: number;
  heart_count: number;
  comments_count: number;
  shared_post_id: string | null;
  created_at: string;
}

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  likes_count: number;
  created_at: string;
}

interface ReactionRow {
  post_id: string;
  reaction_type: 'sharp' | 'boza' | 'heart';
}

interface PostViewRow {
  post_id: string;
}

interface DirectMessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  read_at: string | null;
  created_at: string;
}

function getClient() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart the app.'
    );
  }
  return impersonationClient || supabase;
}

function getBaseClient() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart the app.'
    );
  }
  return supabase;
}

function throwIfError(error: { message: string } | null) {
  if (error) {
    throw new Error(error.message);
  }
}

export const sanitizeHandle = (raw: string): string => {
  return raw.replace(/^@/, '').trim().toLowerCase();
};

function toUserProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    handle: row.handle || '',
    handlePromptDismissed: row.handle_prompt_dismissed,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || '',
    bio: row.bio || '',
    kasi: row.kasi,
    country: row.country,
    followersCount: row.followers_count,
    followingCount: row.following_count,
    postsCount: row.posts_count,
    messageNotificationsEnabled: row.message_notifications_enabled ?? false,
    joinedDate: new Date(row.created_at).toLocaleDateString(),
  };
}

function toAuthUser(row: ProfileRow, email: string): AuthUser {
  return {
    ...toUserProfile(row),
    email,
  };
}

async function getProfileRow(userId: string): Promise<ProfileRow> {
  const [profileResult, preferenceResult] = await Promise.all([
    getClient().from('profiles').select('*').eq('id', userId).single(),
    getClient()
      .from('message_notification_preferences')
      .select('enabled')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  if (profileResult.error) {
    throw new Error(`Could not load your profile: ${profileResult.error.message}`);
  }
  throwIfError(preferenceResult.error);
  return {
    ...(profileResult.data as ProfileRow),
    message_notifications_enabled:
      (preferenceResult.data as { enabled: boolean } | null)?.enabled ?? false,
  };
}

export async function restoreUserProfile(userId: string, email: string): Promise<AuthUser> {
  const [profile, userResult] = await Promise.all([
    getProfileRow(userId),
    getBaseClient().auth.getUser(),
  ]);
  throwIfError(userResult.error);
  return {
    ...toAuthUser(profile, email),
    isAdmin:
      userResult.data.user?.id === userId &&
      userResult.data.user.app_metadata?.role === 'admin',
  };
}

export async function signUp(details: RegistrationDetails): Promise<RegistrationResult> {
  const client = getBaseClient();
  const handle = sanitizeHandle(details.handle || '');
  if (handle && !/^[a-z0-9_]{3,30}$/.test(handle)) {
    throw new Error('Your handle must be 3–30 characters and use only letters, numbers, or underscores.');
  }

  const { data, error } = await client.auth.signUp({
    email: details.email.trim(),
    password: details.password,
    options: {
      data: {
        handle: handle || null,
        display_name: details.displayName.trim(),
        country: details.country.trim(),
        kasi: details.kasi.trim(),
        date_of_birth: details.dateOfBirth,
      },
    },
  });
  throwIfError(error);

  if (!data.user) {
    throw new Error('Supabase did not return a user after registration.');
  }

  if (!data.session) {
    return {
      user: null,
      message:
        'If you already have an account with this email, switch to Sign In. Otherwise, check your inbox and spam folder for a confirmation email.',
      requiresEmailConfirmation: true,
    };
  }

  let profile = await getProfileRow(data.user.id);
  let message: string | undefined;

  if (details.avatarUri) {
    try {
      const avatarUrl = await uploadMedia(
        'avatars',
        data.user.id,
        details.avatarUri,
        details.avatarFileName,
        details.avatarMimeType
      );
      const { data: updatedProfile, error: updateError } = await client
        .from('profiles')
        .update({ avatar_url: avatarUrl })
        .eq('id', data.user.id)
        .select('*')
        .single();
      throwIfError(updateError);
      profile = updatedProfile as ProfileRow;
    } catch (uploadError) {
      message =
        uploadError instanceof Error
          ? `Your account was created, but the profile photo could not be uploaded: ${uploadError.message}`
          : 'Your account was created, but the profile photo could not be uploaded.';
    }
  }

  return {
    user: toAuthUser(profile, data.user.email || details.email),
    message,
  };
}

export async function resendSignupConfirmation(email: string): Promise<void> {
  const { error } = await getBaseClient().auth.resend({
    type: 'signup',
    email: email.trim(),
  });
  throwIfError(error);
}

export async function verifySignupOtp(email: string, token: string): Promise<AuthUser> {
  const { data, error } = await getBaseClient().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'email',
  });
  throwIfError(error);
  if (!data.user || !data.session) {
    throw new Error('Supabase did not return a session after email verification.');
  }
  return restoreUserProfile(data.user.id, data.user.email || email);
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await getBaseClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  throwIfError(error);
  if (!data.user) {
    throw new Error('Supabase did not return a user after sign in.');
  }
  return restoreUserProfile(data.user.id, data.user.email || email);
}

export async function signInAsTestUser(): Promise<AuthUser> {
  const handle = `test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const { data, error } = await getBaseClient().auth.signInAnonymously({
    options: {
      data: {
        handle,
        display_name: 'KasiVibe Test User',
        country: 'South Africa',
        kasi: 'Soweto',
        date_of_birth: '2000-01-01',
      },
    },
  });
  throwIfError(error);
  if (!data.user || !data.session) {
    throw new Error('Supabase did not create a session for the temporary test account.');
  }
  return restoreUserProfile(data.user.id, data.user.email || '');
}

export async function signOut(): Promise<void> {
  if (impersonationToken) await stopImpersonation();
  const { error } = await getBaseClient().auth.signOut();
  throwIfError(error);
}

export async function deleteAccount(): Promise<void> {
  if (impersonationToken) await stopImpersonation();
  const { error } = await getBaseClient().rpc('delete_user_account');
  throwIfError(error);
  await getBaseClient().auth.signOut().catch(() => {});
}

export function clearImpersonationContext(): void {
  impersonationToken = null;
  impersonationClient = null;
}

export async function startImpersonation(targetUserId: string, reason: string): Promise<void> {
  if (impersonationToken) {
    throw new Error('Stop the current impersonation session before starting another.');
  }
  const baseClient = getBaseClient();
  const { data, error } = await baseClient.rpc('start_impersonation', {
    target_user_id: targetUserId,
    reason: reason.trim(),
  });
  throwIfError(error);
  if (typeof data !== 'string' || !data) {
    throw new Error('The server did not issue an impersonation session token.');
  }

  const sessionToken = data;
  impersonationClient = createClient(supabaseUrl, supabasePublishableKey, {
    accessToken: async () => {
      const { data: sessionData, error: sessionError } = await baseClient.auth.getSession();
      throwIfError(sessionError);
      if (!sessionData.session) {
        clearImpersonationContext();
        throw new Error('Your administrator session ended. Stop impersonation and sign in again.');
      }
      return sessionData.session.access_token;
    },
    global: {
      headers: {
        'X-Client-Info': `KasiVibe/1.0.0; impersonation=${sessionToken}`,
      },
    },
  });
  impersonationToken = sessionToken;
}

export async function stopImpersonation(): Promise<void> {
  if (!impersonationToken) {
    throw new Error('There is no active impersonation session to stop.');
  }
  const { error } = await getBaseClient().rpc('stop_impersonation', {
    impersonation_token: impersonationToken,
  });
  throwIfError(error);
  impersonationToken = null;
  impersonationClient = null;
}

export async function loadProfiles(currentUserId: string): Promise<UserProfile[]> {
  const { data: blockData, error: blockError } = await getClient()
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', currentUserId);
  throwIfError(blockError);
  const blockedIds = new Set(
    ((blockData || []) as { blocked_id: string }[]).map((block) => block.blocked_id)
  );

  const { data, error } = await getClient()
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  throwIfError(error);
  const rows = (data || []) as ProfileRow[];
  let followedIds = new Set<string>();
  if (currentUserId && rows.length > 0) {
    const { data: follows, error: followError } = await getClient()
      .from('follows')
      .select('followed_id')
      .eq('follower_id', currentUserId)
      .in('followed_id', rows.map((row) => row.id));
    throwIfError(followError);
    followedIds = new Set(
      ((follows || []) as { followed_id: string }[]).map((follow) => follow.followed_id)
    );
  }
  return rows
    .filter((row) => !blockedIds.has(row.id))
    .map((row) => ({
      ...toUserProfile(row),
      isFollowing: followedIds.has(row.id),
    }));
}

export interface AdminMetrics {
  totalProfiles: number;
  totalPosts: number;
  newProfilesLast7Days: number;
}

export async function loadAdminMetrics(): Promise<AdminMetrics> {
  const { data: isAdmin, error: adminError } = await getBaseClient().rpc('is_current_admin');
  throwIfError(adminError);
  if (!isAdmin) {
    throw new Error('Administrator access is required to view KasiVibe metrics.');
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [profilesResult, postsResult, recentProfilesResult] = await Promise.all([
    getBaseClient().from('profiles').select('id', { count: 'exact', head: true }),
    getBaseClient().from('posts').select('id', { count: 'exact', head: true }),
    getBaseClient()
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', sevenDaysAgo),
  ]);
  throwIfError(profilesResult.error);
  throwIfError(postsResult.error);
  throwIfError(recentProfilesResult.error);

  return {
    totalProfiles: profilesResult.count ?? 0,
    totalPosts: postsResult.count ?? 0,
    newProfilesLast7Days: recentProfilesResult.count ?? 0,
  };
}

export async function loadBlockedProfiles(userId: string): Promise<UserProfile[]> {
  const { data, error } = await getClient()
    .from('user_blocks')
    .select('blocked_id')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false });
  throwIfError(error);

  const blockedIds = ((data || []) as { blocked_id: string }[]).map((row) => row.blocked_id);
  if (blockedIds.length === 0) return [];

  const { data: profiles, error: profileError } = await getClient()
    .from('profiles')
    .select('*')
    .in('id', blockedIds);
  throwIfError(profileError);
  return ((profiles || []) as ProfileRow[]).map(toUserProfile);
}

export async function setUserBlock(
  blockerId: string,
  blockedId: string,
  isBlocked: boolean
): Promise<void> {
  if (blockerId === blockedId) {
    throw new Error('You cannot block your own profile.');
  }

  const query = getClient().from('user_blocks');
  if (isBlocked) {
    const { error } = await query.upsert(
      { blocker_id: blockerId, blocked_id: blockedId },
      { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true }
    );
    throwIfError(error);
  } else {
    const { error } = await query
      .delete()
      .eq('blocker_id', blockerId)
      .eq('blocked_id', blockedId);
    throwIfError(error);
  }
}

function toPost(
  row: PostRow,
  author: UserProfile,
  reactions: ReadonlySet<'sharp' | 'boza' | 'heart'> = new Set(),
  viewedPostIds: ReadonlySet<string> = new Set(),
  sharedPost?: SharedPost
): Post {
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: author.displayName,
    authorHandle: author.handle,
    authorAvatar: author.avatarUrl,
    authorKasi: author.kasi,
    authorCountry: author.country,
    content: row.content,
    hashtags: row.hashtags || [],
    mediaType: row.media_type,
    mediaUrl: row.media_url || undefined,
    linkUrl: row.link_url || undefined,
    linkTitle: row.link_title || undefined,
    viewsCount: String(row.views_count),
    hasViewed: viewedPostIds.has(row.id),
    sharesCount: String(row.shares_count),
    timeAgo: formatTimeAgo(row.created_at),
    createdAt: row.created_at,
    sharpCount: row.sharp_count,
    bozaCount: row.boza_count,
    heartCount: row.heart_count,
    commentsCount: row.comments_count,
    isSharped: reactions.has('sharp'),
    isBozaed: reactions.has('boza'),
    isHearted: reactions.has('heart'),
    isFollowingAuthor: !!author.isFollowing,
    sharedPost,
    comments: [],
  };
}

function toSharedPost(row: PostRow, author: UserProfile): SharedPost {
  return {
    id: row.id,
    authorName: author.displayName,
    authorHandle: author.handle,
    authorAvatar: author.avatarUrl,
    content: row.content,
    hashtags: row.hashtags || [],
    mediaType: row.media_type,
    mediaUrl: row.media_url || undefined,
    linkUrl: row.link_url || undefined,
    linkTitle: row.link_title || undefined,
  };
}

export async function loadPosts(profiles: UserProfile[], currentUserId: string): Promise<Post[]> {
  const { data, error } = await getClient()
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  throwIfError(error);

  const rows = (data || []) as PostRow[];
  const reactionsByPost = new Map<string, Set<'sharp' | 'boza' | 'heart'>>();
  const viewedPostIds = new Set<string>();
  if (rows.length > 0) {
    const [reactionResult, viewsResult] = await Promise.all([
      getClient()
        .from('post_reactions')
        .select('post_id, reaction_type')
        .eq('user_id', currentUserId)
        .in('post_id', rows.map((row) => row.id)),
      getClient()
        .from('post_views')
        .select('post_id')
        .eq('viewer_id', currentUserId)
        .in('post_id', rows.map((row) => row.id)),
    ]);
    throwIfError(reactionResult.error);
    throwIfError(viewsResult.error);
    for (const reaction of (reactionResult.data || []) as ReactionRow[]) {
      const reactions = reactionsByPost.get(reaction.post_id) || new Set<'sharp' | 'boza' | 'heart'>();
      reactions.add(reaction.reaction_type);
      reactionsByPost.set(reaction.post_id, reactions);
    }
    for (const view of (viewsResult.data || []) as PostViewRow[]) {
      viewedPostIds.add(view.post_id);
    }
  }

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const sharedPostIds = [...new Set(
    rows.flatMap((row) => row.shared_post_id ? [row.shared_post_id] : [])
  )];
  const sharedPostsById = new Map<string, SharedPost>();
  if (sharedPostIds.length > 0) {
    const { data: sharedRows, error: sharedError } = await getClient()
      .from('posts')
      .select('*')
      .in('id', sharedPostIds);
    throwIfError(sharedError);
    for (const sharedRow of (sharedRows || []) as PostRow[]) {
      const author = profileById.get(sharedRow.author_id);
      if (author) sharedPostsById.set(sharedRow.id, toSharedPost(sharedRow, author));
    }
  }
  return rows
    .flatMap((row) => {
      const author = profileById.get(row.author_id);
      return author
        ? [
            toPost(
              row,
              author,
              reactionsByPost.get(row.id),
              viewedPostIds,
              row.shared_post_id ? sharedPostsById.get(row.shared_post_id) : undefined
            ),
          ]
        : [];
    });
}

export async function recordPostView(postId: string): Promise<{ recorded: boolean; viewsCount: number }> {
  const { data, error } = await getClient().rpc('record_post_view', {
    target_post_id: postId,
  });
  throwIfError(error);
  const result = (data || [])[0] as { recorded: boolean; views_count: number } | undefined;
  if (!result) throw new Error('Could not confirm the post view.');
  return { recorded: result.recorded, viewsCount: result.views_count };
}

export async function loadPostViewState(
  postId: string,
  viewerId: string
): Promise<{ hasViewed: boolean; viewsCount: number }> {
  const [postResult, viewResult] = await Promise.all([
    getClient().from('posts').select('views_count').eq('id', postId).maybeSingle(),
    getClient()
      .from('post_views')
      .select('post_id')
      .eq('post_id', postId)
      .eq('viewer_id', viewerId)
      .maybeSingle(),
  ]);
  throwIfError(postResult.error);
  throwIfError(viewResult.error);
  if (!postResult.data) throw new Error('Post not found while refreshing its view count.');
  return {
    hasViewed: !!viewResult.data,
    viewsCount: postResult.data.views_count,
  };
}

export async function createWallPostShare(user: AuthUser, post: Post): Promise<Post> {
  const sharedPost = post.sharedPost || toSharedPost(
    {
      id: post.id,
      author_id: post.authorId,
      content: post.content,
      hashtags: post.hashtags,
      media_type: post.mediaType || 'none',
      media_url: post.mediaUrl || null,
      link_url: post.linkUrl || null,
      link_title: post.linkTitle || null,
      views_count: Number.parseInt(post.viewsCount, 10) || 0,
      shares_count: Number.parseInt(post.sharesCount, 10) || 0,
      sharp_count: post.sharpCount,
      boza_count: post.bozaCount,
      heart_count: post.heartCount,
      comments_count: post.commentsCount,
      shared_post_id: null,
      created_at: post.createdAt,
    },
    {
      id: post.authorId,
      handle: post.authorHandle,
      displayName: post.authorName,
      avatarUrl: post.authorAvatar,
      bio: '',
      kasi: post.authorKasi || '',
      country: post.authorCountry || '',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      messageNotificationsEnabled: false,
      joinedDate: '',
    }
  );
  const { data, error } = await getClient()
    .from('posts')
    .insert({
      author_id: user.id,
      content: '',
      hashtags: [],
      media_type: 'none',
      shared_post_id: sharedPost.id,
    })
    .select('*')
    .single();
  throwIfError(error);
  return {
    ...toPost(data as PostRow, {
      ...user,
      postsCount: 0,
      joinedDate: '',
    }, new Set(), new Set(), sharedPost),
    comments: [],
  };
}

export async function loadShareGroups(userId: string): Promise<ShareGroup[]> {
  const { data: memberships, error: membershipError } = await getClient()
    .from('share_group_members')
    .select('group_id')
    .eq('user_id', userId);
  throwIfError(membershipError);
  const groupIds = ((memberships || []) as { group_id: string }[]).map((row) => row.group_id);
  if (groupIds.length === 0) return [];

  const { data, error } = await getClient()
    .from('share_groups')
    .select('id, name, created_by')
    .in('id', groupIds)
    .order('created_at', { ascending: false });
  throwIfError(error);
  return ((data || []) as { id: string; name: string; created_by: string }[]).map((group) => ({
    id: group.id,
    name: group.name,
    createdBy: group.created_by,
  }));
}

export async function createShareGroup(name: string): Promise<ShareGroup> {
  const { data, error } = await getClient().rpc('create_share_group', {
    group_name: name.trim(),
  });
  throwIfError(error);
  const group = (data || [])[0] as
    | { id: string; name: string; created_by: string }
    | undefined;
  if (!group) throw new Error('Could not confirm the new group.');
  return { id: group.id, name: group.name, createdBy: group.created_by };
}

export async function addShareGroupMember(groupId: string, handle: string): Promise<void> {
  const normalizedHandle = sanitizeHandle(handle);
  if (!normalizedHandle) throw new Error('Enter the member’s handle.');
  const client = getClient();
  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('id')
    .eq('handle', normalizedHandle)
    .maybeSingle();
  throwIfError(profileError);
  if (!profile) throw new Error(`No KasiVibe profile was found for @${normalizedHandle}.`);
  const { error } = await client
    .from('share_group_members')
    .insert({ group_id: groupId, user_id: (profile as { id: string }).id });
  throwIfError(error);
}

export async function sharePostToGroup(
  userId: string,
  post: Post,
  groupId: string
): Promise<void> {
  const { error } = await getClient().from('group_post_shares').insert({
    group_id: groupId,
    post_id: post.sharedPost?.id || post.id,
    shared_by: userId,
  });
  throwIfError(error);
}

export async function loadGroupShares(groupId: string): Promise<GroupSharePreview[]> {
  const { data: shares, error: sharesError } = await getClient()
    .from('group_post_shares')
    .select('id, post_id, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(50);
  throwIfError(sharesError);
  const rows = (shares || []) as { id: string; post_id: string; created_at: string }[];
  if (rows.length === 0) return [];

  const { data: postsData, error: postsError } = await getClient()
    .from('posts')
    .select('id, author_id, content, media_type, media_url, link_url')
    .in('id', rows.map((row) => row.post_id));
  throwIfError(postsError);
  const postsById = new Map(
    ((postsData || []) as {
      id: string;
      author_id: string;
      content: string;
      media_type: 'image' | 'video' | 'none';
      media_url: string | null;
      link_url: string | null;
    }[])
      .map((post) => [post.id, post])
  );
  const authorIds = [...new Set(
    [...postsById.values()].map((post) => post.author_id)
  )];
  if (authorIds.length === 0) return [];
  const { data: profiles, error: profilesError } = await getClient()
    .from('profiles')
    .select('id, handle, display_name')
    .in('id', authorIds);
  throwIfError(profilesError);
  const handlesById = new Map(
    ((profiles || []) as { id: string; handle: string | null; display_name: string }[]).map((profile) => [
      profile.id,
      profile,
    ])
  );
  return rows.flatMap((share) => {
    const post = postsById.get(share.post_id);
    const author = post ? handlesById.get(post.author_id) : undefined;
    return post && author
      ? [{
          id: share.id,
          postId: post.id,
          authorHandle: author.handle || '',
          authorName: author.display_name,
          content: post.content,
          mediaType: post.media_type,
          mediaUrl: post.media_url || undefined,
          linkUrl: post.link_url || undefined,
          createdAt: share.created_at,
        }]
      : [];
  });
}

export async function recordEmailPostShare(userId: string, post: Post): Promise<void> {
  const { error } = await getClient().from('post_email_shares').insert({
    post_id: post.sharedPost?.id || post.id,
    shared_by: userId,
  });
  throwIfError(error);
}

export async function loadPostComments(
  postId: string,
  currentUserId?: string
): Promise<Comment[]> {
  const client = getClient();
  const { data, error } = await client
    .from('post_comments')
    .select('id, post_id, author_id, content, likes_count, created_at')
    .eq('post_id', postId)
    .order('created_at', { ascending: false })
    .limit(100);
  throwIfError(error);

  const rows = (data || []) as CommentRow[];
  if (rows.length === 0) return [];

  const [profileResult, likeResult] = await Promise.all([
    client
      .from('profiles')
      .select('id, handle, display_name, avatar_url')
      .in('id', [...new Set(rows.map((row) => row.author_id))]),
    currentUserId
      ? client
          .from('comment_likes')
          .select('comment_id')
          .eq('user_id', currentUserId)
          .in('comment_id', rows.map((row) => row.id))
      : Promise.resolve({ data: [], error: null }),
  ]);
  throwIfError(profileResult.error);
  throwIfError(likeResult.error);

  const authors = new Map(
    ((profileResult.data || []) as {
      id: string;
      handle: string | null;
      display_name: string;
      avatar_url: string | null;
    }[])
      .map((profile) => [profile.id, profile])
  );
  const likedCommentIds = new Set(
    ((likeResult.data || []) as { comment_id: string }[]).map((like) => like.comment_id)
  );
  return rows.map((row) => {
    const author = authors.get(row.author_id);
    return {
      id: row.id,
      authorId: row.author_id,
      authorName: author?.display_name || author?.handle || 'Unknown user',
      authorAvatar: author?.avatar_url || '',
      text: row.content,
      timestamp: formatTimeAgo(row.created_at),
      likes: row.likes_count,
      isLiked: likedCommentIds.has(row.id),
    };
  });
}

export async function createPostComment(
  user: AuthUser,
  postId: string,
  content: string
): Promise<Comment> {
  const trimmedContent = content.trim();
  if (!trimmedContent || trimmedContent.length > 2000) {
    throw new Error('Comments must be between 1 and 2000 characters.');
  }

  const { data, error } = await getClient()
    .from('post_comments')
    .insert({ post_id: postId, author_id: user.id, content: trimmedContent })
    .select('id, likes_count, created_at')
    .single();
  throwIfError(error);

  const row = data as { id: string; likes_count: number; created_at: string };
  return {
    id: row.id,
    authorId: user.id,
    authorName: user.displayName || user.handle,
    authorAvatar: user.avatarUrl,
    text: trimmedContent,
    timestamp: formatTimeAgo(row.created_at),
    likes: row.likes_count,
    isLiked: false,
  };
}

export async function deletePostComment(commentId: string): Promise<void> {
  const { error } = await getClient()
    .from('post_comments')
    .delete()
    .eq('id', commentId);
  throwIfError(error);
}

export async function setCommentLike(
  userId: string,
  commentId: string,
  isLiked: boolean
): Promise<void> {
  const query = getClient().from('comment_likes');
  if (isLiked) {
    const { error } = await query.upsert(
      { comment_id: commentId, user_id: userId },
      { onConflict: 'comment_id,user_id', ignoreDuplicates: true }
    );
    throwIfError(error);
  } else {
    const { error } = await query
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId);
    throwIfError(error);
  }
}

export async function setPostReaction(
  userId: string,
  postId: string,
  reactionType: 'sharp' | 'boza' | 'heart',
  isActive: boolean
): Promise<void> {
  const query = getClient().from('post_reactions');
  if (isActive) {
    const { error } = await query.upsert(
      { post_id: postId, user_id: userId, reaction_type: reactionType },
      { onConflict: 'post_id,user_id,reaction_type', ignoreDuplicates: true }
    );
    throwIfError(error);
  } else {
    const { error } = await query
      .delete()
      .eq('post_id', postId)
      .eq('user_id', userId)
      .eq('reaction_type', reactionType);
    throwIfError(error);
  }
}

export async function setFollow(
  followerId: string,
  followedId: string,
  isFollowing: boolean
): Promise<void> {
  if (followerId === followedId) {
    throw new Error('You cannot follow your own profile.');
  }
  const query = getClient().from('follows');
  if (isFollowing) {
    const { error } = await query.upsert(
      { follower_id: followerId, followed_id: followedId },
      { onConflict: 'follower_id,followed_id', ignoreDuplicates: true }
    );
    throwIfError(error);
  } else {
    const { error } = await query
      .delete()
      .eq('follower_id', followerId)
      .eq('followed_id', followedId);
    throwIfError(error);
  }
}

export async function createContentReport(
  reporterId: string,
  targetType: ContentReportTargetType,
  targetId: string,
  category: ContentReportCategory,
  details: string
): Promise<void> {
  const { error } = await getClient().from('content_reports').insert({
    reporter_id: reporterId,
    target_type: targetType,
    target_id: targetId,
    category,
    details: details.trim() || null,
  });
  if (error?.code === '23505') {
    throw new Error('You have already reported this item.');
  }
  throwIfError(error);
}

function toConversationMessage(
  row: DirectMessageRow,
  sender: UserProfile
): ConversationMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    senderName: sender.displayName,
    senderAvatar: sender.avatarUrl,
    content: row.content,
    createdAt: row.created_at,
  };
}

export async function loadMessageInbox(
  currentUserId: string
): Promise<{ conversations: DirectMessage[]; unreadCount: number }> {
  const client = getClient();
  const [messageResult, unreadResult] = await Promise.all([
    client
      .from('direct_messages')
      .select('id, sender_id, recipient_id, content, read_at, created_at')
      .or(`sender_id.eq.${currentUserId},recipient_id.eq.${currentUserId}`)
      .order('created_at', { ascending: false })
      .limit(500),
    client
      .from('direct_messages')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', currentUserId)
      .is('read_at', null),
  ]);
  throwIfError(messageResult.error);
  throwIfError(unreadResult.error);

  const rows = (messageResult.data || []) as DirectMessageRow[];
  if (rows.length === 0) {
    return { conversations: [], unreadCount: unreadResult.count || 0 };
  }

  const peerIds = [...new Set(rows.map((row) =>
    row.sender_id === currentUserId ? row.recipient_id : row.sender_id
  ))];
  const { data: profileData, error: profileError } = await client
    .from('profiles')
    .select('*')
    .in('id', peerIds);
  throwIfError(profileError);

  const profiles = new Map(
    ((profileData || []) as ProfileRow[]).map((row) => [row.id, toUserProfile(row)])
  );
  const conversations = new Map<string, DirectMessage>();
  for (const row of rows) {
    const peerId = row.sender_id === currentUserId ? row.recipient_id : row.sender_id;
    const peer = profiles.get(peerId);
    if (!peer) continue;

    let conversation = conversations.get(peerId);
    if (!conversation) {
      conversation = {
        id: row.id,
        peerId,
        peerHandle: peer.handle,
        senderName: peer.displayName,
        senderAvatar: peer.avatarUrl,
        message: row.content,
        time: formatTimeAgo(row.created_at),
        unread: false,
        unreadCount: 0,
      };
      conversations.set(peerId, conversation);
    }

    if (row.recipient_id === currentUserId && !row.read_at) {
      conversation.unread = true;
      conversation.unreadCount += 1;
    }
  }

  return {
    conversations: [...conversations.values()],
    unreadCount: unreadResult.count || 0,
  };
}

export async function loadMessageConversation(
  currentUserId: string,
  peerId: string
): Promise<{ peer: UserProfile; messages: ConversationMessage[] }> {
  const client = getClient();
  const { data: profileData, error: profileError } = await client
    .from('profiles')
    .select('*')
    .eq('id', peerId)
    .single();
  throwIfError(profileError);
  const peer = toUserProfile(profileData as ProfileRow);

  const { data, error } = await client
    .from('direct_messages')
    .select('id, sender_id, recipient_id, content, read_at, created_at')
    .or(
      `and(sender_id.eq.${currentUserId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${currentUserId})`
    )
    .order('created_at', { ascending: true })
    .limit(500);
  throwIfError(error);
  const rows = (data || []) as DirectMessageRow[];

  if (rows.some((row) => row.recipient_id === currentUserId && !row.read_at)) {
    const { error: readError } = await client
      .from('direct_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('sender_id', peerId)
      .eq('recipient_id', currentUserId)
      .is('read_at', null);
    throwIfError(readError);
  }

  const { data: senderData, error: senderError } = await client
    .from('profiles')
    .select('*')
    .in('id', [...new Set([currentUserId, peerId])]);
  throwIfError(senderError);
  const senders = new Map(
    ((senderData || []) as ProfileRow[]).map((row) => [row.id, toUserProfile(row)])
  );
  return {
    peer,
    messages: rows.flatMap((row) => {
      const sender = senders.get(row.sender_id);
      return sender ? [toConversationMessage(row, sender)] : [];
    }),
  };
}

async function insertDirectMessage(
  user: AuthUser,
  peerId: string,
  content: string
): Promise<ConversationMessage> {
  const trimmedContent = content.trim();
  if (!trimmedContent || trimmedContent.length > 2000) {
    throw new Error('Messages must be between 1 and 2000 characters.');
  }
  if (user.id === peerId) {
    throw new Error('You cannot message your own profile.');
  }

  const { data, error } = await getClient()
    .from('direct_messages')
    .insert({
      sender_id: user.id,
      recipient_id: peerId,
      content: trimmedContent,
    })
    .select('id, sender_id, recipient_id, content, read_at, created_at')
    .single();
  throwIfError(error);
  return toConversationMessage(data as DirectMessageRow, {
    ...user,
    joinedDate: '',
    postsCount: 0,
    isFollowing: false,
  });
}

export async function sendDirectMessage(
  user: AuthUser,
  peerId: string,
  content: string
): Promise<ConversationMessage> {
  return insertDirectMessage(user, peerId, content);
}

export async function startDirectMessage(
  user: AuthUser,
  recipientHandle: string,
  content: string
): Promise<{ peer: UserProfile; message: ConversationMessage }> {
  const handle = sanitizeHandle(recipientHandle);
  if (!handle) throw new Error('Enter the recipient’s handle.');
  const { data, error } = await getClient()
    .from('profiles')
    .select('*')
    .eq('handle', handle)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error(`No KasiVibe profile was found for @${handle}.`);

  const peer = toUserProfile(data as ProfileRow);
  const message = await insertDirectMessage(user, peer.id, content);
  return { peer, message };
}

function getFileExtension(uri: string): string {
  const path = uri.split(/[?#]/, 1)[0];
  return path.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || 'bin';
}

function extensionFromMimeType(mimeType?: string): string {
  const knownExtensions: Record<string, string> = {
    'image/heic': 'heic',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
    'video/x-m4v': 'm4v',
  };
  return mimeType ? knownExtensions[mimeType] || 'bin' : 'bin';
}

function mimeTypeFromExtension(extension: string): string | undefined {
  const knownMimeTypes: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    m4v: 'video/x-m4v',
  };
  return knownMimeTypes[extension];
}

async function readMediaFile(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS !== 'web') {
    return new File(uri).arrayBuffer();
  }

  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`Could not read the selected file (HTTP ${response.status}).`);
  }
  return response.arrayBuffer();
}

async function uploadMedia(
  bucket: 'avatars' | 'post-media',
  userId: string,
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<string> {
  const uriExtension = getFileExtension(fileName || uri);
  const extension = uriExtension === 'bin' ? extensionFromMimeType(mimeType) : uriExtension;
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const { data, error } = await getClient()
    .storage
    .from(bucket)
    .upload(path, await readMediaFile(uri), {
      contentType: mimeType || (extension === 'bin' ? 'application/octet-stream' : undefined),
      upsert: false,
    });
  throwIfError(error);
  if (!data) {
    throw new Error('Storage did not return the uploaded file path.');
  }

  return getClient().storage.from(bucket).getPublicUrl(data.path).data.publicUrl;
}

async function uploadPostMedia(
  userId: string,
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<string> {
  if (!r2MediaApiUrl || !r2PublicBaseUrl) {
    throw new Error(
      'Post media storage is not configured. Set EXPO_PUBLIC_R2_MEDIA_API_URL and EXPO_PUBLIC_R2_PUBLIC_BASE_URL, then restart the app.'
    );
  }

  const file = await readMediaFile(uri);
  if (file.byteLength === 0) {
    throw new Error('The selected media file is empty.');
  }
  if (file.byteLength > maxPostMediaSize) {
    throw new Error('Media files must be 50 MB or smaller.');
  }

  const uriExtension = getFileExtension(fileName || uri);
  const extension = uriExtension === 'bin' ? extensionFromMimeType(mimeType) : uriExtension;
  const contentType = mimeType?.split(';', 1)[0] || mimeTypeFromExtension(extension);
  if (!contentType) {
    throw new Error('This media format is not supported.');
  }

  const { data: sessionData, error: sessionError } = await getBaseClient().auth.getSession();
  throwIfError(sessionError);
  if (!sessionData.session) {
    throw new Error('Sign in again before uploading post media.');
  }

  const response = await fetch(r2MediaApiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionData.session.access_token}`,
      'Content-Type': contentType,
      'X-KasiVibe-Owner-Id': userId,
    },
    body: file,
  });
  const result = (await response.json()) as { url?: unknown; error?: unknown };
  if (!response.ok) {
    throw new Error(
      typeof result.error === 'string'
        ? result.error
        : `Could not upload post media (HTTP ${response.status}).`
    );
  }
  if (typeof result.url !== 'string' || !result.url) {
    throw new Error('R2 did not return a public media URL.');
  }
  return result.url;
}

function isR2MediaUrl(mediaUrl: string): boolean {
  if (!r2PublicBaseUrl) return false;
  try {
    const media = new URL(mediaUrl);
    const base = new URL(r2PublicBaseUrl);
    const basePath = base.pathname.replace(/\/+$/, '');
    return (
      media.origin === base.origin &&
      media.pathname.startsWith(`${basePath}/posts/`)
    );
  } catch {
    return false;
  }
}

async function removeR2PostMedia(mediaUrl: string): Promise<void> {
  if (!r2MediaApiUrl) {
    throw new Error('Post media storage is not configured; cannot remove the uploaded R2 file.');
  }
  const { data: sessionData, error: sessionError } = await getBaseClient().auth.getSession();
  throwIfError(sessionError);
  if (!sessionData.session) {
    throw new Error('Sign in again before removing post media.');
  }

  const response = await fetch(r2MediaApiUrl, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${sessionData.session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url: mediaUrl }),
  });
  const result = (await response.json()) as { error?: unknown };
  if (!response.ok) {
    throw new Error(
      typeof result.error === 'string'
        ? result.error
        : `Could not remove post media (HTTP ${response.status}).`
    );
  }
}

async function removeUploadedPostMedia(mediaUrl: string): Promise<void> {
  if (isR2MediaUrl(mediaUrl)) {
    await removeR2PostMedia(mediaUrl);
    return;
  }

  const marker = '/post-media/';
  const markerIndex = mediaUrl.indexOf(marker);
  if (markerIndex < 0) return;

  const filePath = decodeURIComponent(mediaUrl.slice(markerIndex + marker.length));
  const { error } = await getClient().storage.from('post-media').remove([filePath]);
  throwIfError(error);
}

export async function updateProfile(
  user: AuthUser,
  changes: {
    handle?: string;
    handlePromptDismissed?: boolean;
    bio: string;
    kasi: string;
    country?: string;
    displayName?: string;
    avatarUri?: string;
    avatarFileName?: string;
    avatarMimeType?: string;
  }
): Promise<AuthUser> {
  const handle = changes.handle === undefined ? undefined : sanitizeHandle(changes.handle);
  if (handle && !/^[a-z0-9_]{3,30}$/.test(handle)) {
    throw new Error('Your handle must be 3–30 characters and use only letters, numbers, or underscores.');
  }

  const avatarUrl = changes.avatarUri
    ? await uploadMedia(
        'avatars',
        user.id,
        changes.avatarUri,
        changes.avatarFileName,
        changes.avatarMimeType
      )
    : user.avatarUrl;

  const profileChanges: {
    handle?: string | null;
    handle_prompt_dismissed?: boolean;
    bio: string;
    kasi: string;
    country: string;
    display_name: string;
    avatar_url: string | null;
  } = {
    bio: changes.bio,
    kasi: changes.kasi,
    country: changes.country || user.country || 'South Africa',
    display_name: changes.displayName || user.displayName,
    avatar_url: avatarUrl || null,
  };
  if (handle !== undefined) profileChanges.handle = handle || null;
  if (changes.handlePromptDismissed !== undefined) {
    profileChanges.handle_prompt_dismissed = changes.handlePromptDismissed;
  }

  const { data, error } = await getClient()
    .from('profiles')
    .update(profileChanges)
    .eq('id', user.id)
    .select('*')
    .single();
  throwIfError(error);
  return {
    ...toAuthUser(
      { ...(data as ProfileRow), message_notifications_enabled: user.messageNotificationsEnabled },
      user.email
    ),
    isAdmin: user.isAdmin,
  };
}

export async function updateMessageNotificationPreference(
  user: AuthUser,
  enabled: boolean
): Promise<AuthUser> {
  const { error } = await getBaseClient().rpc('set_message_notification_preference', {
    p_enabled: enabled,
  });
  throwIfError(error);
  return { ...user, messageNotificationsEnabled: enabled };
}

export async function saveMessagePushSubscription(
  subscription: {
    endpoint: string;
    platform: 'web' | 'expo';
    subscription: Record<string, unknown>;
  }
): Promise<void> {
  const { error } = await getBaseClient().rpc('register_message_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_platform: subscription.platform,
    p_subscription: subscription.subscription,
  });
  throwIfError(error);
}

export async function removeMessagePushSubscriptions(): Promise<void> {
  const { error } = await getBaseClient().rpc('remove_message_push_subscriptions');
  throwIfError(error);
}

function sanitizeLinkUrl(url?: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Only valid http:// or https:// links are supported.');
  }
  return trimmed;
}

export async function createPost(user: AuthUser, post: NewPost): Promise<Post> {
  const mediaType = post.mediaType || 'none';
  const mediaUrl = post.mediaUri
    ? await uploadPostMedia(
        user.id,
        post.mediaUri,
        post.mediaFileName,
        post.mediaMimeType
      )
    : null;
  const { data, error } = await getClient()
    .from('posts')
    .insert({
      author_id: user.id,
      content: post.content,
      hashtags: post.hashtags,
      media_type: mediaType,
      media_url: mediaUrl,
      link_url: sanitizeLinkUrl(post.linkUrl),
      link_title: post.linkTitle || null,
    })
    .select('*')
    .single();

  if (error) {
    if (mediaUrl) {
      try {
        await removeUploadedPostMedia(mediaUrl);
      } catch (cleanupError) {
        throw new Error(
          `${error.message}. Uploaded media cleanup also failed: ${
            cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error'
          }`
        );
      }
    }
    throw new Error(`Could not publish the post: ${error.message}`);
  }

  const row = data as PostRow;
  return toPost(row, {
    ...user,
    postsCount: 0,
    joinedDate: new Date().toLocaleDateString(),
  });
}

export async function updatePost(user: AuthUser, postId: string, post: NewPost): Promise<Post> {
  const uploadedMediaUrl = post.mediaUri
    ? await uploadPostMedia(
        user.id,
        post.mediaUri,
        post.mediaFileName,
        post.mediaMimeType
      )
    : null;
  const mediaUrl = uploadedMediaUrl || post.existingMediaUrl || null;

  try {
    const { data, error } = await getClient()
      .from('posts')
      .update({
        content: post.content,
        hashtags: post.hashtags,
        media_type: mediaUrl ? post.mediaType || 'none' : 'none',
        media_url: mediaUrl,
        link_url: sanitizeLinkUrl(post.linkUrl),
        link_title: post.linkTitle || null,
      })
      .eq('id', postId)
      .eq('author_id', user.id)
      .select('*')
      .single();
    throwIfError(error);

    return toPost(data as PostRow, {
      ...user,
      postsCount: 0,
      joinedDate: new Date().toLocaleDateString(),
    });
  } catch (error) {
    if (uploadedMediaUrl) {
      try {
        await removeUploadedPostMedia(uploadedMediaUrl);
      } catch (cleanupError) {
        throw new Error(
          `${error instanceof Error ? error.message : 'Could not update the post'}. Uploaded media cleanup also failed: ${
            cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error'
          }`
        );
      }
    }
    throw error;
  }
}

export async function deletePost(userId: string, postId: string): Promise<void> {
  const { error } = await getClient()
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('author_id', userId)
    .select('id')
    .single();
  throwIfError(error);
}
