import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import {
  AuthUser,
  Comment,
  ConversationMessage,
  DirectMessage,
  Post,
  UserProfile,
} from '../types';
import { formatTimeAgo } from '../utils/timeAgo';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabasePublishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export interface RegistrationDetails {
  email: string;
  password: string;
  handle: string;
  displayName: string;
  country: string;
  kasi: string;
  avatarUri?: string;
  avatarFileName?: string;
  avatarMimeType?: string;
}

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
  mediaFileName?: string;
  mediaMimeType?: string;
  linkUrl?: string;
  linkTitle?: string;
}

interface ProfileRow {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  kasi: string;
  country: string;
  followers_count: number;
  following_count: number;
  posts_count: number;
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
  comments_count: number;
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
  reaction_type: 'sharp' | 'boza';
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
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: row.avatar_url || '',
    bio: row.bio || '',
    kasi: row.kasi,
    country: row.country,
    followersCount: row.followers_count,
    followingCount: row.following_count,
    postsCount: row.posts_count,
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
  const { data, error } = await getClient()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    throw new Error(`Could not load your profile: ${error.message}`);
  }
  return data as ProfileRow;
}

export async function restoreUserProfile(userId: string, email: string): Promise<AuthUser> {
  return toAuthUser(await getProfileRow(userId), email);
}

export async function signUp(details: RegistrationDetails): Promise<RegistrationResult> {
  const client = getClient();
  const handle = sanitizeHandle(details.handle);
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) {
    throw new Error('Your handle must be 3–30 characters and use only letters, numbers, or underscores.');
  }

  const { data, error } = await client.auth.signUp({
    email: details.email.trim(),
    password: details.password,
    options: {
      data: {
        handle,
        display_name: details.displayName.trim(),
        country: details.country.trim(),
        kasi: details.kasi.trim(),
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
      message: 'A confirmation email was requested. Check your inbox and spam folder. Supabase’s default email sender only delivers to project team addresses; configure custom SMTP in Supabase to send to other addresses.',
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
  const { error } = await getClient().auth.resend({
    type: 'signup',
    email: email.trim(),
  });
  throwIfError(error);
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  const { data, error } = await getClient().auth.signInWithPassword({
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
  const { data, error } = await getClient().auth.signInAnonymously({
    options: {
      data: {
        handle,
        display_name: 'KasiVibe Test User',
        country: 'South Africa',
        kasi: 'Soweto',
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
  const { error } = await getClient().auth.signOut();
  throwIfError(error);
}

export async function loadProfiles(currentUserId?: string): Promise<UserProfile[]> {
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
  return rows.map((row) => ({
    ...toUserProfile(row),
    isFollowing: followedIds.has(row.id),
  }));
}

function toPost(
  row: PostRow,
  author: UserProfile,
  reactions: ReadonlySet<'sharp' | 'boza'> = new Set(),
  viewedPostIds: ReadonlySet<string> = new Set()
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
    commentsCount: row.comments_count,
    isSharped: reactions.has('sharp'),
    isBozaed: reactions.has('boza'),
    isFollowingAuthor: !!author.isFollowing,
    comments: [],
  };
}

export async function loadPosts(
  profiles: UserProfile[],
  currentUserId?: string
): Promise<Post[]> {
  const { data, error } = await getClient()
    .from('posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  throwIfError(error);

  const rows = (data || []) as PostRow[];
  const reactionsByPost = new Map<string, Set<'sharp' | 'boza'>>();
  const viewedPostIds = new Set<string>();
  if (currentUserId && rows.length > 0) {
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
      const reactions = reactionsByPost.get(reaction.post_id) || new Set();
      reactions.add(reaction.reaction_type);
      reactionsByPost.set(reaction.post_id, reactions);
    }
    for (const view of (viewsResult.data || []) as PostViewRow[]) {
      viewedPostIds.add(view.post_id);
    }
  }

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  return rows
    .flatMap((row) => {
      const author = profileById.get(row.author_id);
      return author
        ? [toPost(row, author, reactionsByPost.get(row.id), viewedPostIds)]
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
      .select('id, handle, avatar_url')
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
    ((profileResult.data || []) as { id: string; handle: string; avatar_url: string | null }[])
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
      authorName: author?.handle || 'Unknown user',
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
    authorName: user.handle,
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
  reactionType: 'sharp' | 'boza',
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

async function uploadMedia(
  bucket: 'avatars' | 'post-media',
  userId: string,
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(`Could not read the selected file (HTTP ${response.status}).`);
  }

  const uriExtension = getFileExtension(fileName || uri);
  const extension = uriExtension === 'bin' ? extensionFromMimeType(mimeType) : uriExtension;
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
  const { data, error } = await getClient()
    .storage
    .from(bucket)
    .upload(path, await response.arrayBuffer(), {
      contentType: mimeType || (extension === 'bin' ? 'application/octet-stream' : undefined),
      upsert: false,
    });
  throwIfError(error);
  if (!data) {
    throw new Error('Storage did not return the uploaded file path.');
  }

  return getClient().storage.from(bucket).getPublicUrl(data.path).data.publicUrl;
}

export async function updateProfile(
  user: AuthUser,
  changes: {
    bio: string;
    kasi: string;
    country?: string;
    displayName?: string;
    avatarUri?: string;
    avatarFileName?: string;
    avatarMimeType?: string;
  }
): Promise<AuthUser> {
  const avatarUrl = changes.avatarUri
    ? await uploadMedia(
        'avatars',
        user.id,
        changes.avatarUri,
        changes.avatarFileName,
        changes.avatarMimeType
      )
    : user.avatarUrl;

  const { data, error } = await getClient()
    .from('profiles')
    .update({
      bio: changes.bio,
      kasi: changes.kasi,
      country: changes.country || user.country || 'South Africa',
      display_name: changes.displayName || user.displayName,
      avatar_url: avatarUrl || null,
    })
    .eq('id', user.id)
    .select('*')
    .single();
  throwIfError(error);
  return toAuthUser(data as ProfileRow, user.email);
}

export async function createPost(user: AuthUser, post: NewPost): Promise<Post> {
  const mediaType = post.mediaType || 'none';
  const mediaUrl = post.mediaUri
    ? await uploadMedia(
        'post-media',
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
      link_url: post.linkUrl || null,
      link_title: post.linkTitle || null,
    })
    .select('*')
    .single();

  if (error) {
    if (mediaUrl) {
      const filePath = mediaUrl.split('/post-media/')[1];
      if (filePath) {
        const { error: cleanupError } = await getClient()
          .storage
          .from('post-media')
          .remove([decodeURIComponent(filePath)]);
        if (cleanupError) {
          throw new Error(`${error.message}. Uploaded media cleanup also failed: ${cleanupError.message}`);
        }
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
