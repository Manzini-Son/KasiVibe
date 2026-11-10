export interface Comment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  timestamp: string;
  likes: number;
  isLiked?: boolean;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorKasi?: string;
  authorCountry?: string;
  isVerified?: boolean;
  content: string;
  hashtags: string[];
  mediaType?: 'image' | 'video' | 'none';
  mediaUrl?: string;
  linkUrl?: string;
  linkTitle?: string;
  viewsCount: string;
  hasViewed: boolean;
  sharesCount: string;
  timeAgo: string;
  createdAt: string;
  sharpCount: number;
  bozaCount: number;
  heartCount: number;
  commentsCount: number;
  isSharped: boolean;
  isBozaed: boolean;
  isHearted: boolean;
  isFollowingAuthor?: boolean;
  sharedPost?: SharedPost;
  comments: Comment[];
}

export interface SharedPost {
  id: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  content: string;
  hashtags: string[];
  mediaType?: 'image' | 'video' | 'none';
  mediaUrl?: string;
  linkUrl?: string;
  linkTitle?: string;
}

export interface ShareGroup {
  id: string;
  name: string;
  createdBy: string;
}

export interface GroupSharePreview {
  id: string;
  postId: string;
  authorHandle: string;
  authorName: string;
  content: string;
  mediaType?: 'image' | 'video' | 'none';
  mediaUrl?: string;
  linkUrl?: string;
  createdAt: string;
}

export interface DirectMessage {
  id: string;
  peerId: string;
  peerHandle: string;
  senderName: string;
  senderAvatar: string;
  message: string;
  time: string;
  unread: boolean;
  unreadCount: number;
}

export interface ConversationMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  handle: string;
  handlePromptDismissed?: boolean;
  displayName: string;
  avatarUrl: string;
  bio: string;
  kasi: string;
  country?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  messageNotificationsEnabled: boolean;
  isVerified?: boolean;
  isFollowing?: boolean;
  joinedDate: string;
  engagementScore?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  isAdmin?: boolean;
  handle: string;
  handlePromptDismissed?: boolean;
  displayName: string;
  avatarUrl: string;
  kasi: string;
  country?: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  messageNotificationsEnabled: boolean;
}
