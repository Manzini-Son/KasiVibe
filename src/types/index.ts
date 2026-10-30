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
