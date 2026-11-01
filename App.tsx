import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Colors } from './src/theme/colors';
import {
  INITIAL_POSTS,
  MOCK_MESSAGES,
  CURRENT_USER,
  SUGGESTED_CREATORS,
} from './src/data/mockPosts';
import { Post, DirectMessage, UserProfile, AuthUser } from './src/types';
import { Header } from './src/components/Header';
import { PostCard } from './src/components/PostCard';
import { CreatePostModal, NewPostData } from './src/components/CreatePostModal';
import { CommentsModal } from './src/components/CommentsModal';
import { MessagesModal } from './src/components/MessagesModal';
import { AuthModal } from './src/components/AuthModal';
import { ProfileModal } from './src/components/ProfileModal';
import { DesktopSidebar } from './src/components/DesktopSidebar';
import { DesktopWidgets } from './src/components/DesktopWidgets';
import { PWAInstallButton } from './src/components/PWAInstallButton';
import { getSuggestedProfilesByEngagement } from './src/utils/engagement';

export default function App() {
  const { width: windowWidth } = useWindowDimensions();

  // Responsive Breakpoints: adjusts dynamically when window is shrunk or expanded
  const isDesktop = windowWidth >= 1024;
  const isTablet = windowWidth >= 768 && windowWidth < 1024;
  const isMobile = windowWidth < 768;

  // App State
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(CURRENT_USER);
  const [posts, setPosts] = useState<Post[]>(INITIAL_POSTS);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>(SUGGESTED_CREATORS);
  const [messages, setMessages] = useState<DirectMessage[]>(MOCK_MESSAGES);
  const [activeTab, setActiveTab] = useState<'HOME' | 'TRENDING' | 'EXPLORE'>('HOME');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isMessagesModalOpen, setIsMessagesModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState<Post | null>(null);
  const [viewedProfile, setViewedProfile] = useState<UserProfile | AuthUser | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Dynamic Suggested Profiles: Ranked strictly by engagement (reactions, followers, posts)
  const dynamicallySuggestedCreators = useMemo(() => {
    return getSuggestedProfilesByEngagement(
      allProfiles,
      posts,
      currentUser ? currentUser.handle : undefined,
      5
    );
  }, [allProfiles, posts, currentUser]);

  // Unread messages count for badges
  const unreadCount = useMemo(() => {
    return messages.filter((m) => m.unread).length;
  }, [messages]);

  // Pull to refresh simulation
  const onRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 1200);
  };

  // Toggle "Sharp" reaction
  const handleToggleSharp = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          const newStatus = !post.isSharped;
          return {
            ...post,
            isSharped: newStatus,
            sharpCount: newStatus ? post.sharpCount + 1 : Math.max(0, post.sharpCount - 1),
          };
        }
        return post;
      })
    );
  };

  // Toggle "Boza" reaction
  const handleToggleBoza = (postId: string) => {
    setPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          const newStatus = !post.isBozaed;
          return {
            ...post,
            isBozaed: newStatus,
            bozaCount: newStatus ? post.bozaCount + 1 : Math.max(0, post.bozaCount - 1),
          };
        }
        return post;
      })
    );
  };

  // Toggle "Mlandele" / "Umlandele" (Follow/Unfollow)
  const handleToggleFollow = (identifier: string) => {
    // 1. Update posts
    setPosts((prevPosts) =>
      prevPosts.map((p) => {
        if (p.authorHandle === identifier || p.id === identifier) {
          return { ...p, isFollowingAuthor: !p.isFollowingAuthor };
        }
        return p;
      })
    );

    // 2. Update creator profiles list
    setAllProfiles((prevCreators) =>
      prevCreators.map((c) => {
        if (c.handle === identifier || c.id === identifier) {
          const nextState = !c.isFollowing;
          return {
            ...c,
            isFollowing: nextState,
            followersCount: nextState ? c.followersCount + 1 : Math.max(0, c.followersCount - 1),
          };
        }
        return c;
      })
    );

    // 3. Update viewed profile if modal is open
    if (viewedProfile && ('handle' in viewedProfile) && viewedProfile.handle === identifier) {
      const isFollowingCurrent = 'isFollowing' in viewedProfile ? !viewedProfile.isFollowing : true;
      setViewedProfile({
        ...viewedProfile,
        isFollowing: isFollowingCurrent,
        followersCount: isFollowingCurrent
          ? viewedProfile.followersCount + 1
          : Math.max(0, viewedProfile.followersCount - 1),
      });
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

  // Open Author Profile from PostCard
  const handleOpenAuthorProfile = (authorHandle: string) => {
    if (currentUser && currentUser.handle === authorHandle) {
      handleOpenProfile(currentUser);
      return;
    }

    const creator = allProfiles.find((c) => c.handle === authorHandle);
    if (creator) {
      handleOpenProfile(creator);
      return;
    }

    // Fallback: construct profile from post
    const post = posts.find((p) => p.authorHandle === authorHandle);
    if (post) {
      const syntheticProfile: UserProfile = {
        id: `usr_${authorHandle}`,
        handle: post.authorHandle,
        displayName: post.authorName,
        avatarUrl: post.authorAvatar,
        bio: `Township creator sharing moments on KasiConnect 📍🇿🇦`,
        kasi: post.authorKasi || 'South Africa',
        country: post.authorCountry || 'South Africa',
        followersCount: 820,
        followingCount: 190,
        postsCount: 12,
        isVerified: post.isVerified,
        isFollowing: !!post.isFollowingAuthor,
        joinedDate: '2024',
      };
      handleOpenProfile(syntheticProfile);
    }
  };

  // Update Profile (Bio, Kasi, Country, Display Name, Avatar)
  const handleUpdateProfile = (updatedData: {
    bio: string;
    kasi: string;
    country?: string;
    displayName?: string;
    avatarUrl?: string;
  }) => {
    if (currentUser) {
      const updatedUser: AuthUser = {
        ...currentUser,
        bio: updatedData.bio,
        kasi: updatedData.kasi,
        country: updatedData.country || currentUser.country,
        displayName: updatedData.displayName || currentUser.displayName,
        avatarUrl: updatedData.avatarUrl || currentUser.avatarUrl,
      };

      setCurrentUser(updatedUser);
      setViewedProfile(updatedUser);

      // Update in allProfiles
      setAllProfiles((prev) =>
        prev.map((p) => (p.handle === currentUser.handle ? { ...p, ...updatedUser } : p))
      );

      // Update any posts created by currentUser
      if (updatedData.avatarUrl || updatedData.displayName || updatedData.kasi) {
        setPosts((prevPosts) =>
          prevPosts.map((p) => {
            if (p.authorHandle === currentUser.handle) {
              return {
                ...p,
                authorAvatar: updatedData.avatarUrl || p.authorAvatar,
                authorName: updatedData.displayName || p.authorName,
                authorKasi: updatedData.kasi || p.authorKasi,
                authorCountry: updatedData.country || p.authorCountry,
              };
            }
            return p;
          })
        );
      }
    }
  };

  // Sign out
  const handleSignOut = () => {
    setCurrentUser(null);
    setIsProfileModalOpen(false);
  };

  // Auth Success: register new user and display profile
  const handleAuthSuccess = (newUser: AuthUser) => {
    setCurrentUser(newUser);
    setViewedProfile(newUser);

    // Register user profile into allProfiles
    setAllProfiles((prev) => {
      if (prev.some((p) => p.handle.toLowerCase() === newUser.handle.toLowerCase())) {
        return prev;
      }
      return [
        {
          id: newUser.id,
          handle: newUser.handle,
          displayName: newUser.displayName,
          avatarUrl: newUser.avatarUrl,
          bio: newUser.bio,
          kasi: newUser.kasi,
          country: newUser.country,
          followersCount: newUser.followersCount,
          followingCount: newUser.followingCount,
          postsCount: 0,
          joinedDate: 'Just now',
        },
        ...prev,
      ];
    });

    setIsProfileModalOpen(true);
  };

  // Add Comment
  const handleAddComment = (postId: string, text: string) => {
    const newComment = {
      id: `c_${Date.now()}`,
      authorName: currentUser ? currentUser.handle : 'Kasi_Guest',
      authorAvatar: currentUser
        ? currentUser.avatarUrl
        : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
      text,
      timestamp: 'Just now',
      likes: 0,
    };

    setPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          const updatedComments = [newComment, ...post.comments];
          const updatedPost = {
            ...post,
            comments: updatedComments,
            commentsCount: updatedComments.length,
          };
          if (activeCommentPost && activeCommentPost.id === postId) {
            setActiveCommentPost(updatedPost);
          }
          return updatedPost;
        }
        return post;
      })
    );
  };

  // Create New Post supporting multi-format combinations: Text, Images, Videos, Links
  const handleCreatePost = (postData: NewPostData) => {
    const newPost: Post = {
      id: `post_${Date.now()}`,
      authorName: currentUser ? currentUser.displayName : 'Community Creator',
      authorHandle: currentUser ? currentUser.handle : 'kasi_creator',
      authorAvatar: currentUser
        ? currentUser.avatarUrl
        : 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
      authorKasi: currentUser ? currentUser.kasi : 'Soweto',
      authorCountry: currentUser?.country || 'South Africa',
      isVerified: true,
      content: postData.content,
      hashtags: postData.hashtags,
      mediaType: postData.mediaType || 'none',
      mediaUrl: postData.mediaUrl,
      linkUrl: postData.linkUrl,
      linkTitle: postData.linkTitle,
      viewsCount: '1',
      sharesCount: '0',
      timeAgo: 'Just now',
      sharpCount: 0,
      bozaCount: 0,
      commentsCount: 0,
      isSharped: false,
      isBozaed: false,
      isFollowingAuthor: false,
      comments: [],
    };

    setPosts([newPost, ...posts]);
  };

  // Mark all messages as read
  const handleMarkAllMessagesRead = () => {
    setMessages((prev) => prev.map((m) => ({ ...m, unread: false })));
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
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.content?.toLowerCase().includes(q) ||
          p.authorName.toLowerCase().includes(q) ||
          p.authorHandle.toLowerCase().includes(q) ||
          p.hashtags.some((t) => t.toLowerCase().includes(q)) ||
          p.linkUrl?.toLowerCase().includes(q) ||
          p.linkTitle?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [posts, activeTab, selectedTagFilter, searchQuery]);

  // Posts belonging to currently viewed profile in modal
  const viewedUserPosts = useMemo(() => {
    if (!viewedProfile) return [];
    return posts.filter((p) => p.authorHandle === viewedProfile.handle);
  }, [posts, viewedProfile]);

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
                onSelectTab={setActiveTab}
                unreadMessagesCount={unreadCount}
                onOpenMessages={() => setIsMessagesModalOpen(true)}
                onOpenCreatePost={() => setIsCreateModalOpen(true)}
                currentUser={currentUser}
                onOpenProfile={() => handleOpenProfile()}
                onOpenAuth={() => setIsAuthModalOpen(true)}
              />
            )}

            {/* Center Feed Column */}
            <View style={styles.feedColumn}>
              {/* Mobile Top Header */}
              {isMobile && (
                <Header
                  unreadMessagesCount={unreadCount}
                  onOpenCreatePost={() => setIsCreateModalOpen(true)}
                  onOpenMessages={() => setIsMessagesModalOpen(true)}
                  activeTab={activeTab}
                  onSelectTab={setActiveTab}
                  onOpenProfile={() => handleOpenProfile()}
                  currentUserAvatar={currentUser?.avatarUrl}
                />
              )}

              {Platform.OS === 'web' && <PWAInstallButton />}

              {/* Active Filter Indicators */}
              {!!(selectedTagFilter || searchQuery) && (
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

              {/* Feed List */}
              <FlatList
                data={filteredPosts}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <PostCard
                    post={item}
                    onToggleSharp={handleToggleSharp}
                    onToggleBoza={handleToggleBoza}
                    onOpenComments={(p) => setActiveCommentPost(p)}
                    onSelectHashtag={(tag) => setSelectedTagFilter(tag)}
                    onToggleFollow={handleToggleFollow}
                    onOpenAuthorProfile={handleOpenAuthorProfile}
                  />
                )}
                contentContainerStyle={styles.feedContent}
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
            </View>

            {/* Desktop Right Widgets Column */}
            {isDesktop && (
              <DesktopWidgets
                suggestedUsers={dynamicallySuggestedCreators}
                onToggleFollow={handleToggleFollow}
                onOpenUserProfile={handleOpenProfile}
                selectedTagFilter={selectedTagFilter}
                onSelectTag={setSelectedTagFilter}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            )}
          </View>

          {/* Modals */}
          <CreatePostModal
            visible={isCreateModalOpen}
            currentUser={currentUser}
            onClose={() => setIsCreateModalOpen(false)}
            onSubmitPost={handleCreatePost}
          />

          <CommentsModal
            visible={!!activeCommentPost}
            post={activeCommentPost}
            onClose={() => setActiveCommentPost(null)}
            onAddComment={handleAddComment}
          />

          <MessagesModal
            visible={isMessagesModalOpen}
            messages={messages}
            onClose={() => setIsMessagesModalOpen(false)}
            onMarkAllAsRead={handleMarkAllMessagesRead}
          />

          <AuthModal
            visible={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            onSuccess={handleAuthSuccess}
          />

          <ProfileModal
            visible={isProfileModalOpen}
            user={viewedProfile}
            isCurrentUser={!!(currentUser && viewedProfile && currentUser.id === viewedProfile.id)}
            userPosts={viewedUserPosts}
            onClose={() => setIsProfileModalOpen(false)}
            onToggleFollow={handleToggleFollow}
            onUpdateProfile={handleUpdateProfile}
            onSignOut={handleSignOut}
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
