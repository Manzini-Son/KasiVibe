export interface Comment {
  id: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  timestamp: string;
  likes: number;
}

export interface Post {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorKasi?: string;
  isVerified?: boolean;
  content: string;
  hashtags: string[];
  mediaType: 'image' | 'video';
  mediaUrl: string;
  viewsCount: string;
  sharesCount: string;
  timeAgo: string;
  sharpCount: number;
  bozaCount: number;
  commentsCount: number;
  isSharped: boolean;
  isBozaed: boolean;
  isFollowingAuthor?: boolean;
  comments: Comment[];
}

export interface DirectMessage {
  id: string;
  senderName: string;
  senderAvatar: string;
  message: string;
  time: string;
  unread: boolean;
}

export interface UserProfile {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  kasi: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isVerified?: boolean;
  isFollowing?: boolean;
  joinedDate: string;
}

export interface AuthUser {
  id: string;
  email: string;
  handle: string;
  displayName: string;
  avatarUrl: string;
  kasi: string;
  bio: string;
  followersCount: number;
  followingCount: number;
}
