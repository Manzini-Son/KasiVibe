import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  FlatList,
  RefreshControl,
  Text,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from './src/theme/colors';
import { INITIAL_POSTS, MOCK_MESSAGES } from './src/data/mockPosts';
import { Post, DirectMessage } from './src/types';
import { Header } from './src/components/Header';
import { PostCard } from './src/components/PostCard';
import { CreatePostModal } from './src/components/CreatePostModal';
import { CommentsModal } from './src/components/CommentsModal';
import { MessagesModal } from './src/components/MessagesModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_LARGE_SCREEN = Platform.OS === 'web' && SCREEN_WIDTH > 600;

export default function App() {
  const [posts, setPosts] = useState<Post[]>(INITIAL_POSTS);
  const [messages, setMessages] = useState<DirectMessage[]>(MOCK_MESSAGES);
  const [activeTab, setActiveTab] = useState<'HOME' | 'TRENDING' | 'EXPLORE'>('HOME');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isMessagesModalOpen, setIsMessagesModalOpen] = useState(false);
  const [activeCommentPost, setActiveCommentPost] = useState<Post | null>(null);

  // Unread messages count for header badge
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

  // Add Comment
  const handleAddComment = (postId: string, text: string) => {
    const newComment = {
      id: `c_${Date.now()}`,
      authorName: 'Thabo_Artisan',
      authorAvatar:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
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
          // Also update active comment modal view
          if (activeCommentPost && activeCommentPost.id === postId) {
            setActiveCommentPost(updatedPost);
          }
          return updatedPost;
        }
        return post;
      })
    );
  };

  // Create New Post
  const handleCreatePost = (
    content: string,
    hashtags: string[],
    mediaUrl: string,
    mediaType: 'image' | 'video'
  ) => {
    const newPost: Post = {
      id: `post_${Date.now()}`,
      authorName: 'Thabo Mthembu',
      authorHandle: 'Thabo_Artisan',
      authorAvatar:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
      isVerified: true,
      content,
      hashtags,
      mediaType,
      mediaUrl,
      viewsCount: '1',
      sharesCount: '0',
      timeAgo: 'Just now',
      sharpCount: 0,
      bozaCount: 0,
      commentsCount: 0,
      isSharped: false,
      isBozaed: false,
      comments: [],
    };

    setPosts([newPost, ...posts]);
  };

  // Mark all messages as read
  const handleMarkAllMessagesRead = () => {
    setMessages((prev) => prev.map((m) => ({ ...m, unread: false })));
  };

  // Filter posts if hashtag selected
  const filteredPosts = useMemo(() => {
    if (!selectedTagFilter) return posts;
    return posts.filter((p) => p.hashtags.includes(selectedTagFilter));
  }, [posts, selectedTagFilter]);

  return (
    <SafeAreaProvider>
      <View style={styles.outerBackground}>
        <StatusBar style="light" />
        <SafeAreaView style={styles.safeContainer} edges={['top', 'left', 'right']}>
          {/* Header with Add Button, KasiConnect Logo, and Paper Plane */}
          <Header
            unreadMessagesCount={unreadCount}
            onOpenCreatePost={() => setIsCreateModalOpen(true)}
            onOpenMessages={() => setIsMessagesModalOpen(true)}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
          />

          {/* Active Tag Filter Pill */}
          {selectedTagFilter && (
            <View style={styles.filterBar}>
              <Text style={styles.filterText}>Filtering: {selectedTagFilter}</Text>
              <TouchableOpacity onPress={() => setSelectedTagFilter(null)}>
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
            showsVerticalScrollIndicator={false}
          />

          {/* Modals */}
          <CreatePostModal
            visible={isCreateModalOpen}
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
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outerBackground: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
  },
  safeContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    width: '100%',
    maxWidth: IS_LARGE_SCREEN ? 440 : '100%',
    borderLeftWidth: IS_LARGE_SCREEN ? 1 : 0,
    borderRightWidth: IS_LARGE_SCREEN ? 1 : 0,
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
  clearFilterText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
