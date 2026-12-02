import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAudioPlayer } from 'expo-audio';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors } from './src/theme/colors';
import {
  AuthUser,
  ConversationMessage,
  DirectMessage,
  Post,
  UserProfile,
} from './src/types';
import { Header } from './src/components/Header';
import { PostCard } from './src/components/PostCard';
import { SearchBar } from './src/components/SearchBar';
import { CreatePostModal, NewPostData } from './src/components/CreatePostModal';
import { CommentsModal } from './src/components/CommentsModal';
import { ShareDestination, SharePostModal } from './src/components/SharePostModal';
import { MessagesModal } from './src/components/MessagesModal';
import { AuthModal } from './src/components/AuthModal';
import { ProfileModal } from './src/components/ProfileModal';
import { AboutModal } from './src/components/AboutModal';
import { ImpersonationModal } from './src/components/ImpersonationModal';
import { ReportModal } from './src/components/ReportModal';
import { DesktopSidebar } from './src/components/DesktopSidebar';
import { DesktopWidgets } from './src/components/DesktopWidgets';
import { ApplicationInstallButton } from './src/components/ApplicationInstallButton';
import { AdminDashboard } from './src/components/AdminDashboard';
import { getSuggestedProfilesByEngagement } from './src/utils/engagement';
import { formatTimeAgo } from './src/utils/timeAgo';
import {
  createPost,
  createPostComment,
  createWallPostShare,
  deleteAccount,
  deletePost,
  deletePostComment,
  isSupabaseConfigured,
  loadPosts,
  loadPostComments,
  loadPostViewState,
  loadProfiles,
  loadBlockedProfiles,
  loadMessageConversation,
  loadMessageInbox,
  RegistrationDetails,
  RegistrationResult,
  ContentReportCategory,
  ContentReportTargetType,
  createContentReport,
  recordPostView,
  hydrateAuthSessionFromUrl,
  restoreUserProfile,
  resendSignupConfirmation,
  signIn,
  signInAsTestUser,
  signUp,
  verifySignupOtp,
  signOut,
  clearImpersonationContext,
  startImpersonation,
  stopImpersonation,
  setFollow,
  setUserBlock,
  setCommentLike,
  setPostReaction,
  sharePostToGroup,
  recordEmailPostShare,
  sendDirectMessage,
  startDirectMessage,
  updateMessageNotificationPreference,
  saveMessagePushSubscription,
  removeMessagePushSubscriptions,
  supabase,
  updateProfile,
  updatePost,
} from './src/services/auth';
import {
  addMessageNotificationResponseListener,
  registerMessagePushNotifications,
  setForegroundMessageNotificationUser,
} from './src/services/messageNotifications';

export default function App() {
  const { width: windowWidth } = useWindowDimensions();
  const incomingMessagePlayer = useAudioPlayer(require('./assets/message-notification.wav'));

  // Responsive Breakpoints: adjusts dynamically when window is shrunk or expanded
  const isDesktop = windowWidth >= 1024;
  const isTablet = windowWidth >= 768 && windowWidth < 1024;
  const isMobile = windowWidth < 768;

  // App State
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [impersonatingAdmin, setImpersonatingAdmin] = useState<AuthUser | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);
  const [blockedProfiles, setBlockedProfiles] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [threadMessages, setThreadMessages] = useState<ConversationMessage[]>([]);
  const [selectedMessagePeer, setSelectedMessagePeer] = useState<UserProfile | null>(null);
  const [isMessagesLoading, setIsMessagesLoading] = useState(false);
  const [isThreadLoading, setIsThreadLoading] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [activeTab, setActiveTab] = useState<'HOME' | 'TRENDING' | 'EXPLORE'>('HOME');
  const [isAdminDashboard, setIsAdminDashboard] = useState(false);
  const [onlineProfiles, setOnlineProfiles] = useState(0);
  const [onlinePresenceError, setOnlinePresenceError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [testAccountError, setTestAccountError] = useState('');
  const [isCreatingTestAccount, setIsCreatingTestAccount] = useState(false);
  const [pendingInteractions, setPendingInteractions] = useState<Set<string>>(new Set());
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const showAdminDashboard =
    isAdminDashboard && !!currentUser?.isAdmin && !impersonatingAdmin;

  useEffect(() => {
    setForegroundMessageNotificationUser(currentUser?.id || null);
  }, [currentUser?.id]);

  const openMessagesFromNotification = useCallback(() => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    setIsMessagesModalOpen(true);
    void loadMessageInbox(currentUser.id)
      .then((inbox) => {
        setMessages(inbox.conversations);
        setUnreadCount(inbox.unreadCount);
        setMessagesError('');
      })
      .catch((error: unknown) => {
        setMessagesError(
          error instanceof Error ? error.message : 'Could not load messages.'
        );
      });
  }, [currentUser]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleServiceWorkerMessage = (event: MessageEvent) => {
        if (event.data?.type === 'OPEN_MESSAGES') {
          openMessagesFromNotification();
        }
      };
      navigator.serviceWorker?.addEventListener('message', handleServiceWorkerMessage);

      const url = new URL(window.location.href);
      if (url.searchParams.get('openMessages') === '1' && !isLoading) {
        url.searchParams.delete('openMessages');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        openMessagesFromNotification();
      }

      return () => {
        navigator.serviceWorker?.removeEventListener('message', handleServiceWorkerMessage);
      };
    }

    return addMessageNotificationResponseListener(openMessagesFromNotification);
  }, [isLoading, openMessagesFromNotification]);

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [sharingPost, setSharingPost] = useState<Post | null>(null);
  const [shareDestination, setShareDestination] = useState<ShareDestination>('wall');
  const [isMessagesModalOpen, setIsMessagesModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState<Post | null>(null);
  const [areCommentsLoading, setAreCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [viewedProfile, setViewedProfile] = useState<UserProfile | AuthUser | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [impersonationTarget, setImpersonationTarget] = useState<UserProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: ContentReportTargetType;
    id: string;
    label: string;
  } | null>(null);
  const activeCommentPostId = useRef<string | null>(null);
  const messageViewRequestId = useRef(0);
  const pendingPostViews = useRef(new Set<string>());
  const authGeneration = useRef(0);

  useEffect(() => {
    const client = supabase;
    const presenceUserId = impersonatingAdmin?.id || currentUser?.id;
    const canViewPresence = !!currentUser?.isAdmin && !impersonatingAdmin;
    if (!client || !presenceUserId) {
      setOnlineProfiles(0);
      setOnlinePresenceError('');
      return;
    }

    const channel = client.channel('admin-dashboard-presence', {
      config: {
        private: true,
        presence: { key: presenceUserId },
      },
    });

    if (canViewPresence) {
      channel.on('presence', { event: 'sync' }, () => {
        setOnlineProfiles(Object.keys(channel.presenceState()).length);
      });
    }

    channel.subscribe(async (status, error) => {
      if (status === 'SUBSCRIBED') {
        try {
          await channel.track({ user_id: presenceUserId });
          if (canViewPresence) setOnlinePresenceError('');
        } catch (trackError) {
          console.error('Could not publish online presence.', trackError);
          if (canViewPresence) {
            setOnlineProfiles(0);
            setOnlinePresenceError('Live online counts are unavailable right now.');
          }
        }
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.error('Could not connect to online presence.', error);
        if (canViewPresence) {
          setOnlineProfiles(0);
          setOnlinePresenceError('Live online counts are unavailable right now.');
        }
      }
    });

    return () => {
      void client.removeChannel(channel);
    };
  }, [currentUser?.id, currentUser?.isAdmin, impersonatingAdmin?.id]);

  useEffect(() => {
    let isMounted = true;

    const hydrateAuthSession = async () => {
      try {
        await hydrateAuthSessionFromUrl();
      } catch (error) {
        console.warn('Could not hydrate Supabase auth session from the current URL.', error);
      }
    };

    void hydrateAuthSession();

    const loadAppData = async () => {
      const loadGeneration = authGeneration.current;
      if (!supabase) {
        setFeedError(
          'Connect your Supabase project to enable accounts, profiles, and the live feed.'
        );
        setIsLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        const restoredUser = data.session
          ? await restoreUserProfile(
              data.session.user.id,
              data.session.user.email || ''
            )
          : null;
        if (!restoredUser) {
          if (isMounted && loadGeneration === authGeneration.current) {
            setCurrentUser(null);
            setAllProfiles([]);
            setBlockedProfiles([]);
            setPosts([]);
            setFeedError('');
          }
          return;
        }

        const [profiles, initialBlockedProfiles] = await Promise.all([
          loadProfiles(restoredUser.id),
          loadBlockedProfiles(restoredUser.id),
        ]);
        const loadedPosts = await loadPosts(profiles, restoredUser.id);

        if (isMounted && loadGeneration === authGeneration.current) {
          setCurrentUser(restoredUser);
          setAllProfiles(profiles);
          setBlockedProfiles(initialBlockedProfiles);
          setPosts(loadedPosts);
          setFeedError('');
        }
        if (restoredUser) {
          try {
            const inbox = await loadMessageInbox(restoredUser.id);
            if (isMounted && loadGeneration === authGeneration.current) {
              setMessages(inbox.conversations);
              setUnreadCount(inbox.unreadCount);
              setMessagesError('');
            }
          } catch (error) {
            if (isMounted && loadGeneration === authGeneration.current) {
              setMessagesError(error instanceof Error ? error.message : 'Could not load messages.');
            }
          }
        }
      } catch (error) {
        if (isMounted && loadGeneration === authGeneration.current) {
          setFeedError(error instanceof Error ? error.message : 'Could not load KasiVibe data.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadAppData();
    const subscription = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && isMounted) {
        authGeneration.current += 1;
        messageViewRequestId.current += 1;
        clearImpersonationContext();
        setCurrentUser(null);
        setImpersonatingAdmin(null);
        setPosts([]);
        setAllProfiles([]);
        setBlockedProfiles([]);
        setMessages([]);
        setUnreadCount(0);
        setThreadMessages([]);
        setSelectedMessagePeer(null);
        setIsMessagesModalOpen(false);
        setViewedProfile(null);
        setIsProfileModalOpen(false);
        setActiveCommentPost(null);
        activeCommentPostId.current = null;
        setIsCreateModalOpen(false);
        setEditingPost(null);
        setSharingPost(null);
        setImpersonationTarget(null);
        setIsAdminDashboard(false);
        setReportTarget(null);
      }
    }).data.subscription;

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setPosts((previous) =>
        previous.map((post) => {
          const timeAgo = formatTimeAgo(post.createdAt);
          return post.timeAgo === timeAgo ? post : { ...post, timeAgo };
        })
      );
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client || !currentUser) return;

    let isActive = true;
    let isRefreshingMessages = false;
    let refreshRequested = false;
    const refreshMessages = async () => {
      if (isRefreshingMessages) {
        refreshRequested = true;
        return;
      }

      isRefreshingMessages = true;
      do {
        refreshRequested = false;
        const requestId = messageViewRequestId.current;
        try {
          if (currentUser && selectedMessagePeer) {
            const conversation = await loadMessageConversation(
              currentUser.id,
              selectedMessagePeer.id
            );
            if (!isActive || requestId !== messageViewRequestId.current) continue;
            setThreadMessages(conversation.messages);
          }

          if (!currentUser) continue;
          const inbox = await loadMessageInbox(currentUser.id);
          if (!isActive || requestId !== messageViewRequestId.current) continue;
          setMessages(inbox.conversations);
          setUnreadCount(inbox.unreadCount);
          setMessagesError('');
        } catch (error) {
          if (isActive && requestId === messageViewRequestId.current) {
            setMessagesError(
              error instanceof Error ? error.message : 'Could not refresh messages.'
            );
          }
        }
      } while (isActive && refreshRequested);
      isRefreshingMessages = false;
    };

    const channel = client
      .channel('kasivibe-live-feed', { config: { private: true } })
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'posts' },
        (payload) => {
          const updatedPost = payload.new as {
            id: string;
            views_count: number;
            shares_count: number;
            sharp_count: number;
            boza_count: number;
            heart_count: number;
            comments_count: number;
          };
          setPosts((previous) =>
            previous.map((post) =>
              post.id === updatedPost.id
                ? {
                    ...post,
                    viewsCount: String(
                      Math.max(Number.parseInt(post.viewsCount, 10) || 0, updatedPost.views_count)
                    ),
                    sharesCount: String(updatedPost.shares_count),
                    sharpCount: updatedPost.sharp_count,
                    bozaCount: updatedPost.boza_count,
                    heartCount: updatedPost.heart_count,
                    commentsCount: updatedPost.comments_count,
                  }
                : post
            )
          );
          setActiveCommentPost((active) =>
            active?.id === updatedPost.id
              ? {
                  ...active,
                  viewsCount: String(
                    Math.max(Number.parseInt(active.viewsCount, 10) || 0, updatedPost.views_count)
                  ),
                  sharesCount: String(updatedPost.shares_count),
                  sharpCount: updatedPost.sharp_count,
                  bozaCount: updatedPost.boza_count,
                  heartCount: updatedPost.heart_count,
                  commentsCount: updatedPost.comments_count,
                }
              : active
          );
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'post_comments' },
        (payload) => {
          const newPostId = (payload.new as { post_id?: string }).post_id;
          const oldPostId = (payload.old as { post_id?: string }).post_id;
          const postId = newPostId || oldPostId;
          if (!postId || activeCommentPostId.current !== postId) return;

          void loadPostComments(postId, currentUser?.id)
            .then((comments) => {
              if (activeCommentPostId.current !== postId) return;
              setActiveCommentPost((active) =>
                active?.id === postId ? { ...active, comments } : active
              );
              setPosts((previous) =>
                previous.map((post) => (post.id === postId ? { ...post, comments } : post))
              );
            })
            .catch((error: unknown) => {
              if (activeCommentPostId.current === postId) {
                setCommentsError(
                  error instanceof Error ? error.message : 'Could not refresh comments.'
                );
              }
            });
        }
      );
    if (currentUser) {
      const userId = currentUser.id;
      channel.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `recipient_id=eq.${userId}`,
        },
        () => {
          if (currentUser?.messageNotificationsEnabled && Platform.OS !== 'web') {
            incomingMessagePlayer.seekTo(0);
            incomingMessagePlayer.play();
          }
          void refreshMessages();
        }
      );
    }

    const refreshInterval = setInterval(() => {
      void refreshMessages();
    }, 15_000);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void refreshMessages();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setMessagesError('Live messaging is temporarily unavailable. Messages will keep refreshing.');
      }
    });

    return () => {
      isActive = false;
      clearInterval(refreshInterval);
      void client.removeChannel(channel);
    };
  }, [currentUser?.id, currentUser?.messageNotificationsEnabled, selectedMessagePeer?.id]);

  // Dynamic Suggested Profiles: Ranked strictly by engagement (reactions, followers, posts)
  const dynamicallySuggestedCreators = useMemo(() => {
    return getSuggestedProfilesByEngagement(
      allProfiles,
      posts,
      currentUser ? currentUser.id : undefined,
      5
    );
  }, [allProfiles, posts, currentUser]);

  const trendingTopics = useMemo(() => {
    const topicCounts = new Map<string, number>();
    posts.forEach((post) => {
      post.hashtags.forEach((tag) => {
        const topic = tag.trim();
        if (topic) topicCounts.set(topic, (topicCounts.get(topic) || 0) + 1);
      });
    });

    return Array.from(topicCounts, ([tag, postCount]) => ({ tag, postCount })).sort(
      (a, b) => b.postCount - a.postCount || a.tag.localeCompare(b.tag)
    );
  }, [posts]);

  const onRefresh = async () => {
    if (!currentUser) return;
    setIsRefreshing(true);
    try {
      const [profiles, updatedBlockedProfiles] = await Promise.all([
        loadProfiles(currentUser.id),
        loadBlockedProfiles(currentUser.id),
      ]);
      const loadedPosts = await loadPosts(profiles, currentUser.id);
      setAllProfiles(profiles);
      setBlockedProfiles(updatedBlockedProfiles);
      setPosts(loadedPosts);
      setFeedError('');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Could not refresh the feed.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const refreshMessageInbox = async () => {
    if (!currentUser) return;
    setIsMessagesLoading(true);
    setMessagesError('');
    try {
      const inbox = await loadMessageInbox(currentUser.id);
      setMessages(inbox.conversations);
      setUnreadCount(inbox.unreadCount);
    } catch (error) {
      setMessagesError(error instanceof Error ? error.message : 'Could not load messages.');
    } finally {
      setIsMessagesLoading(false);
    }
  };

  const handleOpenMessages = () => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    messageViewRequestId.current += 1;
    setSelectedMessagePeer(null);
    setThreadMessages([]);
    setIsThreadLoading(false);
    setIsMessagesModalOpen(true);
    void refreshMessageInbox();
  };

  const handleOpenMessageConversation = async (peerId: string) => {
    if (!currentUser) return;
    const requestId = ++messageViewRequestId.current;
    const knownPeer = allProfiles.find((profile) => profile.id === peerId);
    setSelectedMessagePeer(knownPeer || null);
    setThreadMessages([]);
    setIsThreadLoading(true);
    setMessagesError('');
    try {
      const conversation = await loadMessageConversation(currentUser.id, peerId);
      if (requestId !== messageViewRequestId.current) return;
      setSelectedMessagePeer(conversation.peer);
      setThreadMessages(conversation.messages);
      const inbox = await loadMessageInbox(currentUser.id);
      if (requestId !== messageViewRequestId.current) return;
      setMessages(inbox.conversations);
      setUnreadCount(inbox.unreadCount);
    } catch (error) {
      if (requestId === messageViewRequestId.current) {
        setMessagesError(
          error instanceof Error ? error.message : 'Could not open this conversation.'
        );
      }
    } finally {
      if (requestId === messageViewRequestId.current) setIsThreadLoading(false);
    }
  };

  const handleCloseMessageConversation = () => {
    messageViewRequestId.current += 1;
    setSelectedMessagePeer(null);
    setThreadMessages([]);
    setIsThreadLoading(false);
    void refreshMessageInbox();
  };

  const handleSendDirectMessage = async (peerId: string, content: string) => {
    if (!currentUser) throw new Error('Sign in to send a message.');
    const requestId = messageViewRequestId.current;
    const message = await sendDirectMessage(currentUser, peerId, content);
    if (requestId === messageViewRequestId.current) {
      setThreadMessages((previous) => [...previous, message]);
    }
    await refreshMessageInbox();
  };

  const handleStartDirectMessage = async (handle: string, content: string) => {
    if (!currentUser) throw new Error('Sign in to send a message.');
    const requestId = messageViewRequestId.current;
    const result = await startDirectMessage(currentUser, handle, content);
    if (requestId !== messageViewRequestId.current) return;
    setSelectedMessagePeer(result.peer);
    setThreadMessages([result.message]);
    await refreshMessageInbox();
  };

  const handleCloseMessages = () => {
    messageViewRequestId.current += 1;
    setIsMessagesModalOpen(false);
    setSelectedMessagePeer(null);
    setThreadMessages([]);
    setIsThreadLoading(false);
  };

  const handleToggleBoza = async (postId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }

    const post = posts.find((item) => item.id === postId);
    if (!post) return;
    const actionKey = `${postId}:boza`;
    if (pendingInteractions.has(actionKey)) return;
    const isActive = post.isBozaed;
    const countDelta = Math.max(0, post.bozaCount + (isActive ? -1 : 1)) - post.bozaCount;
    const nextIsBozaed = !isActive;

    setPendingInteractions((pending) => new Set(pending).add(actionKey));
    setPosts((previousPosts) =>
      previousPosts.map((item) =>
        item.id === postId
          ? {
              ...item,
              isBozaed: nextIsBozaed,
              bozaCount: Math.max(0, item.bozaCount + countDelta),
            }
          : item
      )
    );
    try {
      await setPostReaction(currentUser.id, postId, 'boza', nextIsBozaed);
    } catch (error) {
      setPosts((previousPosts) =>
        previousPosts.map((item) =>
          item.id === postId
            ? {
                ...item,
                isBozaed: item.isBozaed === nextIsBozaed ? isActive : item.isBozaed,
                bozaCount: Math.max(0, item.bozaCount - countDelta),
              }
            : item
        )
      );
      Alert.alert(
        'Could not save reaction',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPendingInteractions((pending) => {
        const next = new Set(pending);
        next.delete(actionKey);
        return next;
      });
    }
  };

  const handleToggleHeart = async (postId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }

    const post = posts.find((item) => item.id === postId);
    if (!post) return;
    const actionKey = `${postId}:heart`;
    if (pendingInteractions.has(actionKey)) return;
    const isActive = post.isHearted;
    const countDelta = Math.max(0, post.heartCount + (isActive ? -1 : 1)) - post.heartCount;
    const nextIsHearted = !isActive;

    setPendingInteractions((pending) => new Set(pending).add(actionKey));
    setPosts((previousPosts) =>
      previousPosts.map((item) =>
        item.id === postId
          ? {
              ...item,
              isHearted: nextIsHearted,
              heartCount: Math.max(0, item.heartCount + countDelta),
            }
          : item
      )
    );
    try {
      await setPostReaction(currentUser.id, postId, 'heart', nextIsHearted);
    } catch (error) {
      setPosts((previousPosts) =>
        previousPosts.map((item) =>
          item.id === postId
            ? {
                ...item,
                isHearted: item.isHearted === nextIsHearted ? isActive : item.isHearted,
                heartCount: Math.max(0, item.heartCount - countDelta),
              }
            : item
        )
      );
      Alert.alert(
        'Could not save like',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPendingInteractions((pending) => {
        const next = new Set(pending);
        next.delete(actionKey);
        return next;
      });
    }
  };

  const handleViewPost = (postId: string) => {
    if (!currentUser) return;
    const post = posts.find((item) => item.id === postId);
    if (
      !post ||
      post.authorId === currentUser.id ||
      post.hasViewed ||
      pendingPostViews.current.has(postId)
    ) return;

    pendingPostViews.current.add(postId);
    setPosts((previous) =>
      previous.map((item) =>
        item.id === postId
          ? {
              ...item,
              hasViewed: true,
              viewsCount: String((Number.parseInt(item.viewsCount, 10) || 0) + 1),
            }
          : item
      )
    );
    void recordPostView(postId)
      .then(({ viewsCount }) => {
        setPosts((previous) =>
          previous.map((item) =>
            item.id === postId
              ? {
                  ...item,
                  hasViewed: true,
                  viewsCount: String(
                    Math.max(Number.parseInt(item.viewsCount, 10) || 0, viewsCount)
                  ),
                }
              : item
          )
        );
      })
      .catch(async (error: unknown) => {
        let reconciliationError: unknown;
        try {
          const viewState = await loadPostViewState(postId, currentUser.id);
          setPosts((previous) =>
            previous.map((item) =>
              item.id === postId
                ? {
                    ...item,
                    hasViewed: viewState.hasViewed,
                    viewsCount: String(viewState.viewsCount),
                  }
                : item
            )
          );
          if (viewState.hasViewed) return;
        } catch (refreshError) {
          reconciliationError = refreshError;
          setPosts((previous) =>
            previous.map((item) =>
              item.id === postId
                ? {
                    ...item,
                    hasViewed: false,
                    viewsCount: String(
                      Math.max(0, (Number.parseInt(item.viewsCount, 10) || 0) - 1)
                    ),
                  }
                : item
            )
          );
        }
        Alert.alert(
          'Could not record post view',
          [
            error instanceof Error ? error.message : 'Please try again.',
            reconciliationError instanceof Error
              ? `Could not refresh the saved view count: ${reconciliationError.message}`
              : null,
          ]
            .filter(Boolean)
            .join('\n')
        );
      })
      .finally(() => pendingPostViews.current.delete(postId));
  };

  const handleOpenShare = (post: Post, destination: ShareDestination) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    setSharingPost(post);
    setShareDestination(destination);
  };

  const handleShareToWall = async (post: Post) => {
    if (!currentUser) throw new Error('Sign in before sharing a post.');
    const sharedPost = await createWallPostShare(currentUser, post);
    setPosts((previous) => [sharedPost, ...previous.filter((item) => item.id !== sharedPost.id)]);
    setAllProfiles((previous) =>
      previous.map((profile) =>
        profile.id === currentUser.id
          ? { ...profile, postsCount: profile.postsCount + 1 }
          : profile
      )
    );
    setViewedProfile((previous) =>
      previous?.id === currentUser.id && 'postsCount' in previous
        ? { ...previous, postsCount: previous.postsCount + 1 }
        : previous
    );
  };

  const handleShareToGroup = async (post: Post, groupId: string) => {
    if (!currentUser) throw new Error('Sign in before sharing a post.');
    await sharePostToGroup(currentUser.id, post, groupId);
  };

  const handleShareByEmail = async (post: Post, recipient: string) => {
    if (!currentUser) throw new Error('Sign in before sharing a post.');
    const originalPost = post.sharedPost;
    const postUrl = `https://www.kasivibe.co.za/post/${originalPost?.id || post.id}`;
    const authorHandle = originalPost ? originalPost.authorHandle : post.authorHandle;
    const authorLabel = authorHandle
      ? `@${authorHandle}`
      : originalPost?.authorName || post.authorName;
    const body = [
      `Check out ${authorLabel}'s post on KasiVibe:`,
      originalPost?.content || post.content || '',
      postUrl,
    ].filter(Boolean).join('\n\n');
    const mailto = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
      `Post by ${authorLabel} on KasiVibe`
    )}&body=${encodeURIComponent(body)}`;
    await Linking.openURL(mailto);
    await recordEmailPostShare(currentUser.id, post);
  };

  const handleToggleFollow = async (identifier: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }

    const profile = allProfiles.find(
      (candidate) => candidate.id === identifier || candidate.handle === identifier
    );
    if (!profile || profile.id === currentUser.id) return;
    const actionKey = `follow:${profile.id}`;
    if (pendingInteractions.has(actionKey)) return;
    const isFollowing = !!profile.isFollowing;

    setPendingInteractions((pending) => new Set(pending).add(actionKey));
    try {
      await setFollow(currentUser.id, profile.id, !isFollowing);
      const updatedProfile = {
        ...profile,
        isFollowing: !isFollowing,
        followersCount: Math.max(0, profile.followersCount + (isFollowing ? -1 : 1)),
      };
      setAllProfiles((previous) =>
        previous.map((item) => item.id === profile.id ? updatedProfile : item)
      );
      setPosts((previous) =>
        previous.map((item) => item.authorId === profile.id
          ? { ...item, isFollowingAuthor: !isFollowing }
          : item)
      );
      setViewedProfile((previous) =>
        previous?.id === profile.id ? { ...previous, ...updatedProfile } : previous
      );
    } catch (error) {
      Alert.alert(
        'Could not update follow',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPendingInteractions((pending) => {
        const next = new Set(pending);
        next.delete(actionKey);
        return next;
      });
    }
  };

  const showBlockNotice = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const refreshAfterBlockChange = async (userId: string) => {
    const [profiles, updatedBlockedProfiles] = await Promise.all([
      loadProfiles(userId),
      loadBlockedProfiles(userId),
    ]);
    const [loadedPosts, inbox] = await Promise.all([
      loadPosts(profiles, userId),
      loadMessageInbox(userId),
    ]);
    setAllProfiles(profiles);
    setBlockedProfiles(updatedBlockedProfiles);
    setPosts(loadedPosts);
    setMessages(inbox.conversations);
    setUnreadCount(inbox.unreadCount);
    setMessagesError('');

    const ownProfile = profiles.find((profile) => profile.id === userId);
    if (ownProfile) {
      setCurrentUser((previous) =>
        previous?.id === userId ? { ...previous, ...ownProfile } : previous
      );
      setViewedProfile((previous) =>
        previous?.id === userId ? { ...previous, ...ownProfile } : previous
      );
    }
  };

  const handleBlockUser = (userId: string, handle: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    if (impersonatingAdmin) {
      showBlockNotice('Blocking unavailable', 'Stop impersonation before blocking an account.');
      return;
    }
    if (userId === currentUser.id || blockedProfiles.some((profile) => profile.id === userId)) {
      return;
    }

    const blockUser = async () => {
      const actionKey = `block:${userId}`;
      if (pendingInteractions.has(actionKey)) return;
      setPendingInteractions((pending) => new Set(pending).add(actionKey));
      let blockSaved = false;
      try {
        await setUserBlock(currentUser.id, userId, true);
        blockSaved = true;
        const targetProfile: UserProfile | undefined =
          allProfiles.find((profile) => profile.id === userId) ||
          (viewedProfile?.id === userId
            ? {
                ...viewedProfile,
                postsCount:
                  'postsCount' in viewedProfile ? viewedProfile.postsCount : 0,
                joinedDate:
                  'joinedDate' in viewedProfile ? viewedProfile.joinedDate : '',
              }
            : undefined);
        if (targetProfile) {
          setBlockedProfiles((previous) => [
            targetProfile,
            ...previous.filter((profile) => profile.id !== userId),
          ]);
        }
        setAllProfiles((previous) => previous.filter((profile) => profile.id !== userId));
        setPosts((previous) =>
          previous.filter(
            (post) =>
              post.authorId !== userId &&
              post.sharedPost?.authorHandle !== handle
          )
        );
        const blockedConversation = messages.find((conversation) => conversation.peerId === userId);
        setMessages((previous) =>
          previous.filter((conversation) => conversation.peerId !== userId)
        );
        if (blockedConversation?.unreadCount) {
          setUnreadCount((previous) =>
            Math.max(0, previous - blockedConversation.unreadCount)
          );
        }
        if (activeCommentPostId.current) {
          setActiveCommentPost((previous) => {
            if (!previous || previous.authorId === userId) {
              activeCommentPostId.current = null;
              return null;
            }
            return {
              ...previous,
              comments: previous.comments.filter((comment) => comment.authorId !== userId),
            };
          });
        }
        if (selectedMessagePeer?.id === userId) {
          messageViewRequestId.current += 1;
          setSelectedMessagePeer(null);
          setThreadMessages([]);
          setIsThreadLoading(false);
        }
        if (viewedProfile?.id === userId) {
          setViewedProfile(null);
          setIsProfileModalOpen(false);
        }

        try {
          await refreshAfterBlockChange(currentUser.id);
        } catch (error) {
          showBlockNotice(
            `Blocked @${handle}`,
            `The account is blocked, but your feed could not be refreshed. ${
              error instanceof Error ? error.message : 'Try refreshing the app.'
            }`
          );
        }
      } catch (error) {
        showBlockNotice(
          blockSaved ? `Blocked @${handle}` : 'Could not block account',
          error instanceof Error ? error.message : 'Please try again.'
        );
      } finally {
        setPendingInteractions((pending) => {
          const next = new Set(pending);
          next.delete(actionKey);
          return next;
        });
      }
    };

    const confirmation =
      `Block @${handle}? You will no longer see each other’s posts or messages, ` +
      'and existing follows will be removed.';
    if (Platform.OS === 'web') {
      if (window.confirm(confirmation)) void blockUser();
      return;
    }
    Alert.alert(`Block @${handle}?`, confirmation, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: () => void blockUser() },
    ]);
  };

  const handleUnblockUser = async (userId: string) => {
    if (!currentUser || impersonatingAdmin) return;
    const blockedProfile = blockedProfiles.find((profile) => profile.id === userId);
    try {
      await setUserBlock(currentUser.id, userId, false);
      setBlockedProfiles((previous) => previous.filter((profile) => profile.id !== userId));
      try {
        await refreshAfterBlockChange(currentUser.id);
      } catch (error) {
        showBlockNotice(
          'Account unblocked',
          `Your feed could not be refreshed. ${
            error instanceof Error ? error.message : 'Try refreshing the app.'
          }`
        );
      }
    } catch (error) {
      showBlockNotice(
        'Could not unblock account',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
    if (blockedProfile && viewedProfile?.id === userId) {
      setViewedProfile(blockedProfile);
    }
  };

  // Open User Profile
  const handleOpenProfile = (user?: UserProfile | AuthUser) => {
    if (user) {
      setViewedProfile(user);
    } else if (currentUser) {
      setViewedProfile(currentUser);
    } else {
      setIsAuthModalOpen(true);
      return;
    }
    setIsProfileModalOpen(true);
  };

  const handleMessageProfile = (peer: UserProfile | AuthUser) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    if (peer.id === currentUser.id) return;

    setIsProfileModalOpen(false);
    setIsMessagesModalOpen(true);
    void handleOpenMessageConversation(peer.id);
  };

  const handleOpenAbout = () => {
    setIsProfileModalOpen(false);
    setIsAboutModalOpen(true);
  };

  const handleOpenTerms = () => {
    setIsAboutModalOpen(true);
  };

  // Open Author Profile from PostCard
  const handleOpenAuthorProfile = (authorId: string) => {
    if (currentUser && currentUser.id === authorId) {
      handleOpenProfile(currentUser);
      return;
    }

    const creator = allProfiles.find((c) => c.id === authorId);
    if (creator) {
      handleOpenProfile(creator);
    }
  };

  // Update Profile (Handle, Bio, Kasi, Country, Display Name, Avatar)
  const handleUpdateProfile = async (updatedData: {
    handle?: string;
    handlePromptDismissed?: boolean;
    bio: string;
    kasi: string;
    country?: string;
    displayName?: string;
    avatarUri?: string;
  }) => {
    if (!currentUser) return;
    const updatedUser = await updateProfile(currentUser, updatedData);

    setCurrentUser(updatedUser);
    setViewedProfile(updatedUser);
    setAllProfiles((prev) =>
      prev.map((profile) => (profile.id === updatedUser.id ? { ...profile, ...updatedUser } : profile))
    );
    setPosts((prevPosts) =>
      prevPosts.map((post) =>
        post.authorId === updatedUser.id
          ? {
              ...post,
              authorAvatar: updatedUser.avatarUrl,
              authorName: updatedUser.displayName,
              authorKasi: updatedUser.kasi,
              authorCountry: updatedUser.country,
            }
          : post
      )
    );
  };

  const handleToggleMessageNotifications = async (enabled: boolean) => {
    if (!currentUser || impersonatingAdmin) return;

    if (enabled) {
      const subscription = await registerMessagePushNotifications();
      await saveMessagePushSubscription(subscription);
    }

    const updatedUser = await updateMessageNotificationPreference(currentUser, enabled);
    setCurrentUser(updatedUser);
    setViewedProfile(updatedUser);
    setAllProfiles((profiles) =>
      profiles.map((profile) =>
        profile.id === updatedUser.id ? { ...profile, ...updatedUser } : profile
      )
    );

    if (!enabled) {
      await removeMessagePushSubscriptions();
    }
  };

  const handleOpenCreatePost = () => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    setEditingPost(null);
    setIsCreateModalOpen(true);
  };

  const handleUpdatePost = async (postData: NewPostData) => {
    if (!currentUser || !editingPost) {
      throw new Error('You must be signed in to edit this post.');
    }

    const updatedPost = await updatePost(currentUser, editingPost.id, postData);
    setPosts((previousPosts) =>
      previousPosts.map((post) =>
        post.id === updatedPost.id
          ? {
              ...post,
              ...updatedPost,
              hasViewed: post.hasViewed,
              isSharped: post.isSharped,
              isBozaed: post.isBozaed,
              isHearted: post.isHearted,
              isFollowingAuthor: post.isFollowingAuthor,
              sharedPost: post.sharedPost,
              comments: post.comments,
            }
          : post
      )
    );
    setActiveCommentPost((active) =>
      active?.id === updatedPost.id
        ? { ...active, ...updatedPost, comments: active.comments }
        : active
    );
  };

  const handleEditPost = (post: Post) => {
    if (!currentUser || post.authorId !== currentUser.id) return;
    setEditingPost(post);
    setIsCreateModalOpen(true);
  };

  const handleOpenImpersonation = (post: Post) => {
    if (!currentUser?.isAdmin || impersonatingAdmin || post.authorId === currentUser.id) return;
    const target = allProfiles.find((profile) => profile.id === post.authorId);
    if (!target) {
      Alert.alert('Could not start impersonation', 'The post author profile is not available.');
      return;
    }
    setImpersonationTarget(target);
  };

  const handleOpenReport = (
    type: ContentReportTargetType,
    id: string,
    label: string
  ) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      return;
    }
    if (impersonatingAdmin) {
      Alert.alert('Reporting unavailable', 'Stop impersonation before submitting a report.');
      return;
    }
    setReportTarget({ type, id, label });
  };

  const handleSubmitReport = async (
    category: ContentReportCategory,
    details: string
  ) => {
    if (!currentUser || !reportTarget || impersonatingAdmin) {
      throw new Error('Sign in to your own account before submitting a report.');
    }
    await createContentReport(
      currentUser.id,
      reportTarget.type,
      reportTarget.id,
      category,
      details
    );
    setReportTarget(null);
    const message = 'Thank you. We will review the report.';
    if (Platform.OS === 'web') {
      window.alert(`Report submitted: ${message}`);
    } else {
      Alert.alert('Report submitted', message);
    }
  };

  const handleRequestStopImpersonation = () => {
    void handleStopImpersonation().catch((error: unknown) => {
      Alert.alert(
        'Could not stop impersonation',
        error instanceof Error ? error.message : 'Please try again.'
      );
    });
  };

  const handleRemovePost = (post: Post) => {
    if (!currentUser || post.authorId !== currentUser.id) return;

    const removePost = async () => {
      try {
        await deletePost(currentUser.id, post.id);
        setPosts((previousPosts) =>
          previousPosts.filter((currentPost) => currentPost.id !== post.id)
        );
        setAllProfiles((profiles) =>
          profiles.map((profile) =>
            profile.id === currentUser.id
              ? { ...profile, postsCount: Math.max(0, profile.postsCount - 1) }
              : profile
          )
        );
        if (activeCommentPostId.current === post.id) {
          activeCommentPostId.current = null;
          setActiveCommentPost(null);
          setAreCommentsLoading(false);
          setCommentsError('');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Please try again.';
        if (Platform.OS === 'web') {
          window.alert(`Could not remove post: ${message}`);
        } else {
          Alert.alert('Could not remove post', message);
        }
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Remove post? This post will be permanently removed.')) {
        void removePost();
      }
      return;
    }

    Alert.alert('Remove post?', 'This post will be permanently removed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void removePost() },
    ]);
  };

  // Sign out
  const handleSignOut = async () => {
    try {
      await signOut();
      setCurrentUser(null);
      setImpersonatingAdmin(null);
      setPosts((previous) => previous.map((post) => ({ ...post, hasViewed: false })));
      setIsProfileModalOpen(false);
    } catch (error) {
      Alert.alert(
        'Could not sign out',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  // Delete account
  const handleDeleteAccount = () => {
    if (!currentUser) return;
    if (impersonatingAdmin) {
      if (Platform.OS === 'web') {
        window.alert('Stop the impersonation session before deleting an account.');
      } else {
        Alert.alert('Unavailable', 'Stop the impersonation session before deleting an account.');
      }
      return;
    }

    const confirmDelete = async () => {
      try {
        await deleteAccount();
        // Auth state listener will clear local state on SIGNED_OUT
        setIsProfileModalOpen(false);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Please try again.';
        if (Platform.OS === 'web') {
          window.alert(`Could not delete account: ${message}`);
        } else {
          Alert.alert('Could not delete account', message);
        }
      }
    };

    const confirmMessage =
      'This will permanently delete your account, profile, all posts, and all associated data. This cannot be undone.';

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete Account?\n\n${confirmMessage}`)) {
        void confirmDelete();
      }
      return;
    }

    Alert.alert('Delete Account?', confirmMessage, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete Account',
        style: 'destructive',
        onPress: () => void confirmDelete(),
      },
    ]);
  };

  const handleStartImpersonation = async (reason: string) => {
    if (!currentUser?.isAdmin || impersonatingAdmin || !impersonationTarget) {
      throw new Error('An active administrator session and a target profile are required.');
    }

    const admin = currentUser;
    const target = impersonationTarget;
    await startImpersonation(target.id, reason);
    try {
      const profiles = await loadProfiles(target.id);
      const loadedPosts = await loadPosts(profiles, target.id);
      const targetUser: AuthUser = { ...target, email: '', isAdmin: false };
      setImpersonatingAdmin(admin);
      setCurrentUser(targetUser);
      setAllProfiles(profiles);
      setPosts(loadedPosts);
      setViewedProfile(null);
      setIsProfileModalOpen(false);
      setFeedError('');
      setMessages([]);
      setUnreadCount(0);
    } catch (error) {
      try {
        await stopImpersonation();
      } catch (stopError) {
        const targetUser: AuthUser = { ...target, email: '', isAdmin: false };
        setImpersonatingAdmin(admin);
        setCurrentUser(targetUser);
        throw new Error(
          `Could not load the target account (${error instanceof Error ? error.message : 'unknown error'}), and the session could not be stopped (${stopError instanceof Error ? stopError.message : 'unknown error'}). Use the Stop impersonation control immediately.`
        );
      }
      throw error;
    }
  };

  const handleStopImpersonation = async () => {
    if (!impersonatingAdmin) return;
    await stopImpersonation();
    const admin = impersonatingAdmin;
    setImpersonatingAdmin(null);
    setCurrentUser(admin);
    setViewedProfile(null);
    setMessages([]);
    setUnreadCount(0);
    setAllProfiles([]);
    setPosts([]);
    try {
      const profiles = await loadProfiles(admin.id);
      const restoredBlockedProfiles = await loadBlockedProfiles(admin.id);
      const loadedPosts = await loadPosts(profiles, admin.id);
      setAllProfiles(profiles);
      setBlockedProfiles(restoredBlockedProfiles);
      setPosts(loadedPosts);
      setFeedError('');
    } catch (error) {
      setFeedError(error instanceof Error ? error.message : 'Could not restore the admin feed.');
      throw error;
    }
  };

  const handleAuthSubmit = async (
    details: RegistrationDetails & { mode: 'SIGN_UP' | 'SIGN_IN' }
  ): Promise<RegistrationResult> => {
    if (details.mode === 'SIGN_IN') {
      return { user: await signIn(details.email, details.password) };
    }
    return signUp(details);
  };

  const handleAuthSuccess = (newUser: AuthUser, openProfile = true) => {
    setCurrentUser(newUser);
    setViewedProfile(newUser);
    setAllProfiles((prev) => {
      const existingProfile = prev.find((profile) => profile.id === newUser.id);
      const newProfile: UserProfile = {
        ...newUser,
        postsCount: existingProfile?.postsCount || 0,
        joinedDate: existingProfile?.joinedDate || new Date().toLocaleDateString(),
      };
      return [newProfile, ...prev.filter((profile) => profile.id !== newUser.id)];
    });
    setIsProfileModalOpen(openProfile);
    void (async () => {
      try {
        const [profiles, newBlockedProfiles] = await Promise.all([
          loadProfiles(newUser.id),
          loadBlockedProfiles(newUser.id),
        ]);
        const loadedPosts = await loadPosts(profiles, newUser.id);
        setAllProfiles(profiles);
        setBlockedProfiles(newBlockedProfiles);
        setPosts(loadedPosts);
        const inbox = await loadMessageInbox(newUser.id);
        setMessages(inbox.conversations);
        setUnreadCount(inbox.unreadCount);
        setMessagesError('');
      } catch (error) {
        setMessagesError(
          error instanceof Error ? error.message : 'Could not refresh your data.'
        );
      }
    })();
  };

  const handleCreateTestAccount = async () => {
    setIsCreatingTestAccount(true);
    setTestAccountError('');
    try {
      const testUser = await signInAsTestUser();
      handleAuthSuccess(testUser, false);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not create the temporary test account.';
      setTestAccountError(
        message.toLowerCase().includes('anonymous sign-ins are disabled')
          ? 'Enable Anonymous Sign-Ins in Auth settings for this non-production Supabase project, then retry.'
          : message
      );
    } finally {
      setIsCreatingTestAccount(false);
    }
  };

  const handleOpenComments = async (post: Post) => {
    handleViewPost(post.id);
    activeCommentPostId.current = post.id;
    setActiveCommentPost({ ...post, comments: [] });
    setAreCommentsLoading(true);
    setCommentsError('');
    try {
      const comments = await loadPostComments(post.id, currentUser?.id);
      if (activeCommentPostId.current !== post.id) return;
      setActiveCommentPost((active) => active?.id === post.id ? { ...active, comments } : active);
      setPosts((previous) =>
        previous.map((item) => item.id === post.id ? { ...item, comments } : item)
      );
    } catch (error) {
      if (activeCommentPostId.current === post.id) {
        setCommentsError(error instanceof Error ? error.message : 'Could not load comments.');
      }
    } finally {
      if (activeCommentPostId.current === post.id) setAreCommentsLoading(false);
    }
  };

  const handleAddComment = async (postId: string, text: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      throw new Error('Sign in to add a comment.');
    }

    const countBeforeRequest = posts.find((post) => post.id === postId)?.commentsCount || 0;
    const newComment = await createPostComment(currentUser, postId, text);

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          const updatedComments = [newComment, ...post.comments.filter((comment) => comment.id !== newComment.id)];
          const updatedPost = {
            ...post,
            comments: updatedComments,
            commentsCount:
              post.commentsCount === countBeforeRequest
                ? countBeforeRequest + 1
                : post.commentsCount,
          };
          return updatedPost;
        }
        return post;
      })
    );
    setActiveCommentPost((active) => {
      if (!active || active.id !== postId) return active;
      return {
        ...active,
        comments: [newComment, ...active.comments.filter((comment) => comment.id !== newComment.id)],
        commentsCount:
          active.commentsCount === countBeforeRequest
            ? countBeforeRequest + 1
            : active.commentsCount,
      };
    });
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      throw new Error('Sign in to remove a comment.');
    }

    const countBeforeRequest = posts.find((post) => post.id === postId)?.commentsCount || 0;
    await deletePostComment(commentId);
    const removeComment = (post: Post): Post => {
      const hadComment = post.comments.some((comment) => comment.id === commentId);
      return {
        ...post,
        comments: post.comments.filter((comment) => comment.id !== commentId),
        commentsCount:
          hadComment && post.commentsCount === countBeforeRequest
            ? Math.max(0, countBeforeRequest - 1)
            : post.commentsCount,
      };
    };
    setPosts((previous) =>
      previous.map((post) => (post.id === postId ? removeComment(post) : post))
    );
    setActiveCommentPost((active) =>
      active?.id === postId ? removeComment(active) : active
    );
  };

  const handleToggleCommentLike = async (commentId: string, isLiked: boolean) => {
    if (!currentUser) {
      setIsAuthModalOpen(true);
      throw new Error('Sign in to like a comment.');
    }
    await setCommentLike(currentUser.id, commentId, isLiked);
    const updateComments = (comments: Post['comments']) =>
      comments.map((comment) => comment.id === commentId
        ? {
            ...comment,
            isLiked,
            likes: Math.max(0, comment.likes + (isLiked ? 1 : -1)),
          }
        : comment);
    setPosts((previous) =>
      previous.map((post) => ({ ...post, comments: updateComments(post.comments) }))
    );
    setActiveCommentPost((active) =>
      active ? { ...active, comments: updateComments(active.comments) } : active
    );
  };

  const handleCreatePost = async (postData: NewPostData) => {
    if (!currentUser) {
      throw new Error('Sign in before publishing a post.');
    }
    const newPost = await createPost(currentUser, postData);
    setPosts((previousPosts) => [newPost, ...previousPosts]);
    setAllProfiles((profiles) =>
      profiles.map((profile) =>
        profile.id === currentUser.id
          ? { ...profile, postsCount: profile.postsCount + 1 }
          : profile
      )
    );
  };

  // Filter posts based on active tab, hashtag filter, and search query
  const filteredPosts = useMemo(() => {
    let result = posts;

    if (activeTab === 'TRENDING') {
      result = [...posts].sort((a, b) => b.sharpCount + b.bozaCount - (a.sharpCount + a.bozaCount));
    } else if (activeTab === 'EXPLORE') {
      result = [...posts].filter((p) => p.mediaType === 'image' || p.mediaType === 'video');
    }

    if (selectedTagFilter) {
      result = result.filter((p) => p.hashtags.includes(selectedTagFilter));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLocaleLowerCase();
      const terms = [q, q.replace(/^[@#]/, '')].filter(Boolean);
      result = result.filter(
        (p) => {
          const searchableText = [
            p.content,
            p.authorName,
            p.authorHandle,
            ...p.hashtags.map((tag) => tag.replace(/^#/, '')),
            p.linkUrl,
            p.linkTitle,
          ]
            .filter(Boolean)
            .join(' ')
            .toLocaleLowerCase();
          return terms.some((term) => searchableText.includes(term));
        }
      );
    }

    return result;
  }, [posts, activeTab, selectedTagFilter, searchQuery]);

  // Posts belonging to currently viewed profile in modal
  const viewedUserPosts = useMemo(() => {
    if (!viewedProfile) return [];
    return posts.filter((p) => p.authorId === viewedProfile.id);
  }, [posts, viewedProfile]);

  if (!currentUser) {
    return (
      <SafeAreaProvider>
        <View style={[styles.outerBackground, styles.accessScreen]}>
          <StatusBar style="light" />
          {isLoading ? (
            <ActivityIndicator
              size="large"
              color={Colors.cyanPrimary}
              accessibilityLabel="Checking sign-in status"
            />
          ) : (
            <>
              <Text style={styles.accessBrand}>KasiVibe</Text>
              <Text style={styles.accessTitle}>Sign in to join the conversation</Text>
              <Text style={styles.accessDescription}>
                Posts, profiles, and interactions are available to signed-in members only.
              </Text>
              {!isSupabaseConfigured && (
                <Text style={styles.accessError}>
                  Connect your Supabase project to enable KasiVibe accounts.
                </Text>
              )}
              <TouchableOpacity
                style={styles.accessButton}
                onPress={() => setIsAuthModalOpen(true)}
                accessibilityRole="button"
              >
                <Text style={styles.accessButtonText}>Sign in or create an account</Text>
              </TouchableOpacity>
              {Platform.OS === 'web' && <ApplicationInstallButton />}
              {__DEV__ && (
                <View style={styles.testAccountBanner}>
                  <View style={styles.testAccountCopy}>
                    <Text style={styles.testAccountTitle}>Pre-launch testing</Text>
                    <Text style={styles.testAccountDescription}>
                      Enter with a temporary account to explore the app and test its features.
                    </Text>
                    {testAccountError ? (
                      <Text style={styles.testAccountError}>{testAccountError}</Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isCreatingTestAccount}
                    onPress={() => void handleCreateTestAccount()}
                    style={[
                      styles.testAccountButton,
                      isCreatingTestAccount && styles.testAccountButtonDisabled,
                    ]}
                  >
                    {isCreatingTestAccount ? (
                      <ActivityIndicator size="small" color={Colors.buttonTextDark} />
                    ) : (
                      <Text style={styles.testAccountButtonText}>Use test account</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
          {isAuthModalOpen && (
            <AuthModal
              visible={isAuthModalOpen}
              onClose={() => setIsAuthModalOpen(false)}
              onOpenTerms={handleOpenTerms}
              onSuccess={handleAuthSuccess}
              onResendConfirmation={resendSignupConfirmation}
              onVerifyConfirmation={verifySignupOtp}
              onSubmit={handleAuthSubmit}
            />
          )}
          <AboutModal
            visible={isAboutModalOpen}
            onClose={() => setIsAboutModalOpen(false)}
          />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={styles.outerBackground}>
        <StatusBar style="light" />

        <SafeAreaView
          style={styles.safeContainer}
          edges={isMobile ? ['top', 'left', 'right'] : ['left', 'right']}
        >
          {/* Main App Container */}
          <View style={styles.appShell}>
            {/* Desktop / Tablet Left Navigation Sidebar */}
            {(isDesktop || isTablet) && (
              <DesktopSidebar
                activeTab={activeTab}
                isAdminDashboard={showAdminDashboard}
                onSelectTab={(tab) => {
                  setIsAdminDashboard(false);
                  setActiveTab(tab);
                }}
                onOpenAdminDashboard={() => setIsAdminDashboard(true)}
                unreadMessagesCount={unreadCount}
                onOpenMessages={handleOpenMessages}
                onOpenCreatePost={handleOpenCreatePost}
                currentUser={currentUser}
                onOpenProfile={() => handleOpenProfile()}
                onOpenAbout={handleOpenAbout}
                onOpenAuth={() => setIsAuthModalOpen(true)}
              />
            )}

            {/* Center Feed Column */}
            <View style={styles.feedColumn}>
              {impersonatingAdmin && currentUser && (
                <View style={styles.impersonationBanner}>
                  <View style={styles.impersonationBannerCopy}>
                    <Text style={styles.impersonationBannerTitle}>
                      Impersonating {currentUser.handle ? `@${currentUser.handle}` : currentUser.displayName}
                    </Text>
                    <Text style={styles.impersonationBannerDescription}>
                      Admin {impersonatingAdmin.handle ? `@${impersonatingAdmin.handle}` : impersonatingAdmin.displayName} — actions are audited.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.stopImpersonationButton}
                    onPress={handleRequestStopImpersonation}
                    accessibilityRole="button"
                    accessibilityLabel="Stop impersonation"
                  >
                    <Text style={styles.stopImpersonationText}>Stop</Text>
                  </TouchableOpacity>
                </View>
              )}
              {/* Mobile Top Header */}
              {isMobile && (
                <Header
                  unreadMessagesCount={unreadCount}
                  onOpenCreatePost={handleOpenCreatePost}
                  onOpenMessages={handleOpenMessages}
                  activeTab={activeTab}
                  onSelectTab={(tab) => {
                    setIsAdminDashboard(false);
                    setActiveTab(tab);
                  }}
                  onOpenAdminDashboard={
                    currentUser?.isAdmin && !impersonatingAdmin
                      ? () => setIsAdminDashboard(true)
                      : undefined
                  }
                  hideSearch={showAdminDashboard}
                  onOpenProfile={() => handleOpenProfile()}
                  currentUserAvatar={currentUser?.avatarUrl}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  profiles={allProfiles}
                  currentUserId={currentUser?.id}
                  onOpenUserProfile={handleOpenProfile}
                />
              )}

              {isTablet && (
                !showAdminDashboard && <SearchBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  profiles={allProfiles}
                  currentUserId={currentUser?.id}
                  onOpenProfile={handleOpenProfile}
                />
              )}

              {Platform.OS === 'web' && <ApplicationInstallButton />}

              {/* Active Filter Indicators */}
              {!showAdminDashboard && !!(selectedTagFilter || searchQuery) && (
                <View style={styles.filterBar}>
                  <Text style={styles.filterText}>
                    {selectedTagFilter ? `Tag: ${selectedTagFilter}` : ''}
                    {selectedTagFilter && searchQuery ? ' • ' : ''}
                    {searchQuery ? `Search: "${searchQuery}"` : ''}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedTagFilter(null);
                      setSearchQuery('');
                    }}
                    style={styles.clearFilterBtn}
                  >
                    <Feather name="x" size={14} color="#FFF" style={{ marginRight: 4 }} />
                    <Text style={styles.clearFilterText}>Clear</Text>
                  </TouchableOpacity>
                </View>
              )}

              {showAdminDashboard ? (
                <AdminDashboard
                  onlineProfiles={onlineProfiles}
                  onlineError={onlinePresenceError}
                />
              ) : (
                <FlatList
                  data={filteredPosts}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item }) => (
                    <PostCard
                      post={item}
                      onToggleBoza={handleToggleBoza}
                      onToggleHeart={handleToggleHeart}
                      onOpenComments={handleOpenComments}
                      onView={handleViewPost}
                      onSelectHashtag={(tag) => setSelectedTagFilter(tag)}
                      onToggleFollow={handleToggleFollow}
                      onBlockUser={handleBlockUser}
                      onOpenAuthorProfile={handleOpenAuthorProfile}
                      currentUserId={currentUser?.id}
                      canImpersonate={!!currentUser?.isAdmin && !impersonatingAdmin}
                      onImpersonate={handleOpenImpersonation}
                      onReport={handleOpenReport}
                      onEditPost={handleEditPost}
                      onRemovePost={handleRemovePost}
                      onSharePost={handleOpenShare}
                      pendingInteractions={pendingInteractions}
                    />
                  )}
                  contentContainerStyle={styles.feedContent}
                  ListEmptyComponent={
                    <View style={styles.emptyState}>
                      {isLoading ? (
                        <ActivityIndicator size="large" color={Colors.cyanPrimary} />
                      ) : (
                        <>
                          <Text style={styles.emptyTitle}>
                            {feedError
                              ? isSupabaseConfigured
                                ? 'Could not load KasiVibe'
                                : 'KasiVibe is not connected yet'
                              : posts.length > 0
                                ? 'No posts match your filters'
                                : 'Your feed starts here'}
                          </Text>
                          <Text style={styles.emptyMessage}>
                            {feedError ||
                              (posts.length > 0
                                ? 'Try clearing the active filters or search.'
                                : 'Share a moment from your community, or come back when someone posts.')}
                          </Text>
                          {feedError ? (
                            isSupabaseConfigured && (
                              <TouchableOpacity style={styles.emptyAction} onPress={onRefresh}>
                                <Text style={styles.emptyActionText}>Try again</Text>
                              </TouchableOpacity>
                            )
                          ) : (
                            <TouchableOpacity
                              style={styles.emptyAction}
                              onPress={currentUser ? handleOpenCreatePost : () => setIsAuthModalOpen(true)}
                            >
                              <Text style={styles.emptyActionText}>
                                {currentUser ? 'Create a post' : 'Create your profile'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </View>
                  }
                  refreshControl={
                    <RefreshControl
                      refreshing={isRefreshing}
                      onRefresh={onRefresh}
                      tintColor={Colors.cyanPrimary}
                      colors={[Colors.cyanPrimary]}
                    />
                  }
                  showsVerticalScrollIndicator={true}
                  persistentScrollbar={true}
                />
              )}
            </View>

            {/* Desktop Right Widgets Column */}
            {isDesktop && !showAdminDashboard && (
              <DesktopWidgets
                suggestedUsers={dynamicallySuggestedCreators}
                trendingTopics={trendingTopics}
                onToggleFollow={handleToggleFollow}
                onOpenUserProfile={handleOpenProfile}
                onSelectTrendingTopic={setSelectedTagFilter}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                profiles={allProfiles}
                currentUserId={currentUser?.id}
              />
            )}
          </View>

          {/* Modals */}
          <CreatePostModal
            key={`${isCreateModalOpen ? editingPost?.id ?? 'new' : 'closed'}`}
            visible={isCreateModalOpen}
            currentUser={currentUser}
            initialPost={editingPost}
            onClose={() => {
              setIsCreateModalOpen(false);
              setEditingPost(null);
            }}
            onSubmitPost={editingPost ? handleUpdatePost : handleCreatePost}
          />

          <SharePostModal
            key={`${sharingPost?.id || 'closed'}:${shareDestination}`}
            visible={!!sharingPost}
            destination={shareDestination}
            post={sharingPost}
            currentUser={currentUser}
            onClose={() => setSharingPost(null)}
            onShareToWall={handleShareToWall}
            onShareToGroup={handleShareToGroup}
            onSendEmail={handleShareByEmail}
          />

          <CommentsModal
            visible={!!activeCommentPost}
            post={activeCommentPost}
            currentUserAvatar={currentUser?.avatarUrl}
            loading={areCommentsLoading}
            error={commentsError}
            onClose={() => {
              activeCommentPostId.current = null;
              setActiveCommentPost(null);
              setAreCommentsLoading(false);
              setCommentsError('');
            }}
            onAddComment={handleAddComment}
            currentUserId={currentUser?.id || ''}
            onDeleteComment={handleDeleteComment}
            onRetry={() => activeCommentPost && void handleOpenComments(activeCommentPost)}
            onToggleLike={handleToggleCommentLike}
          />

          <MessagesModal
            visible={isMessagesModalOpen}
            currentUserId={currentUser?.id || ''}
            conversations={messages}
            threadMessages={threadMessages}
            selectedPeer={selectedMessagePeer}
            isLoading={isMessagesLoading}
            isThreadLoading={isThreadLoading}
            error={messagesError}
            onClose={handleCloseMessages}
            onBack={handleCloseMessageConversation}
            onRefresh={() => void refreshMessageInbox()}
            onOpenConversation={(peerId) => void handleOpenMessageConversation(peerId)}
            onSendMessage={handleSendDirectMessage}
            onStartConversation={handleStartDirectMessage}
          />

          {isAuthModalOpen && (
            <AuthModal
              visible={isAuthModalOpen}
              onClose={() => setIsAuthModalOpen(false)}
              onOpenTerms={handleOpenTerms}
              onSuccess={handleAuthSuccess}
              onResendConfirmation={resendSignupConfirmation}
              onVerifyConfirmation={verifySignupOtp}
              onSubmit={handleAuthSubmit}
            />
          )}

          {isProfileModalOpen && (
            <ProfileModal
              visible={isProfileModalOpen}
              user={viewedProfile}
              isCurrentUser={!!(currentUser && viewedProfile && currentUser.id === viewedProfile.id)}
              userPosts={viewedUserPosts}
              onClose={() => setIsProfileModalOpen(false)}
              onToggleFollow={handleToggleFollow}
              isBlocked={
                !impersonatingAdmin &&
                !!blockedProfiles.some((profile) => profile.id === viewedProfile?.id)
              }
              blockedProfiles={impersonatingAdmin ? [] : blockedProfiles}
              onBlockUser={handleBlockUser}
              onUnblockUser={handleUnblockUser}
              onUpdateProfile={handleUpdateProfile}
              onToggleMessageNotifications={
                impersonatingAdmin ? undefined : handleToggleMessageNotifications
              }
              onSendMessage={handleMessageProfile}
              onSignOut={handleSignOut}
              onOpenAbout={handleOpenAbout}
              onDeleteAccount={handleDeleteAccount}
            />
          )}

          <AboutModal
            visible={isAboutModalOpen}
            onClose={() => setIsAboutModalOpen(false)}
          />

          <ImpersonationModal
            visible={!!impersonationTarget}
            target={impersonationTarget}
            onClose={() => setImpersonationTarget(null)}
            onStart={handleStartImpersonation}
          />

          <ReportModal
            visible={!!reportTarget}
            targetType={reportTarget?.type || null}
            targetLabel={reportTarget?.label || ''}
            onClose={() => setReportTarget(null)}
            onSubmit={handleSubmitReport}
          />
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outerBackground: {
    flex: 1,
    backgroundColor: Colors.background,
    width: '100%',
    height: '100%',
  },
  safeContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    width: '100%',
    height: '100%',
  },
  appShell: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    height: '100%',
    justifyContent: 'center',
  },
  impersonationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 12,
    marginTop: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 190, 80, 0.55)',
    borderRadius: 12,
    backgroundColor: 'rgba(255, 190, 80, 0.1)',
  },
  impersonationBannerCopy: {
    flex: 1,
    gap: 3,
  },
  impersonationBannerTitle: {
    color: Colors.accentGold,
    fontSize: 13,
    fontWeight: '800',
  },
  impersonationBannerDescription: {
    color: Colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  stopImpersonationButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: Colors.accentGold,
  },
  stopImpersonationText: {
    color: Colors.buttonTextDark,
    fontSize: 12,
    fontWeight: '800',
  },
  feedColumn: {
    flex: 1,
    maxWidth: 680,
    width: '100%',
    height: '100%',
    borderLeftWidth: Platform.OS === 'web' ? 1 : 0,
    borderRightWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  feedContent: {
    paddingTop: 10,
    paddingBottom: 40,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 72,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 18,
  },
  emptyMessage: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  emptyAction: {
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 20,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  emptyActionText: {
    color: Colors.buttonTextDark,
    fontSize: 13,
    fontWeight: '800',
  },
  testAccountBanner: {
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
    borderColor: 'rgba(0, 229, 255, 0.35)',
    borderRadius: 12,
    borderWidth: 1,
    marginHorizontal: 12,
    marginTop: 12,
    marginBottom: 8,
    padding: 14,
    gap: 12,
  },
  testAccountCopy: {
    gap: 4,
  },
  testAccountTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  testAccountDescription: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  testAccountError: {
    color: '#FF6B6B',
    fontSize: 12,
    lineHeight: 18,
  },
  testAccountButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 20,
    justifyContent: 'center',
    minHeight: 38,
    paddingHorizontal: 16,
  },
  testAccountButtonDisabled: {
    opacity: 0.6,
  },
  testAccountButtonText: {
    color: Colors.buttonTextDark,
    fontSize: 13,
    fontWeight: '800',
  },
  accessScreen: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  accessBrand: {
    color: Colors.cyanPrimary,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  accessTitle: {
    color: Colors.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 20,
    textAlign: 'center',
  },
  accessDescription: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
    maxWidth: 420,
    textAlign: 'center',
  },
  accessError: {
    color: '#FF6B6B',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
    textAlign: 'center',
  },
  accessButton: {
    alignItems: 'center',
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 24,
    justifyContent: 'center',
    marginTop: 24,
    minHeight: 48,
    paddingHorizontal: 24,
  },
  accessButtonText: {
    color: Colors.buttonTextDark,
    fontSize: 14,
    fontWeight: '800',
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
  },
  filterText: {
    color: Colors.cyanPrimary,
    fontWeight: '700',
    fontSize: 13,
  },
  clearFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  clearFilterText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
