import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { Post, Comment } from '../types';
import { Colors } from '../theme/colors';

interface CommentsModalProps {
  visible: boolean;
  post: Post | null;
  currentUserAvatar?: string;
  currentUserId: string;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onRetry: () => void;
  onToggleLike: (commentId: string, isLiked: boolean) => Promise<void>;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
}

export const CommentsModal: React.FC<CommentsModalProps> = ({
  visible,
  post,
  currentUserAvatar,
  currentUserId,
  loading = false,
  error = '',
  onClose,
  onRetry,
  onToggleLike,
  onAddComment,
  onDeleteComment,
}) => {
  const [commentText, setCommentText] = useState('');
  const [pendingLikes, setPendingLikes] = useState<Set<string>>(new Set());
  const [pendingDeletes, setPendingDeletes] = useState<Set<string>>(new Set());
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!post) return null;

  const handleSend = async () => {
    if (!commentText.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onAddComment(post.id, commentText.trim());
      setCommentText('');
    } catch (submitError) {
      Alert.alert(
        'Could not add comment',
        submitError instanceof Error ? submitError.message : 'Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleLikeComment = async (comment: Comment) => {
    if (pendingLikes.has(comment.id)) return;
    setPendingLikes((pending) => new Set(pending).add(comment.id));
    try {
      await onToggleLike(comment.id, !comment.isLiked);
    } catch (error) {
      Alert.alert(
        'Could not update comment like',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPendingLikes((pending) => {
        const next = new Set(pending);
        next.delete(comment.id);
        return next;
      });
    }
  };

  const confirmDeleteComment = (comment: Comment) => {
    Alert.alert('Remove comment?', 'This comment will be removed from the post.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setPendingDeletes((pending) => new Set(pending).add(comment.id));
          void onDeleteComment(post.id, comment.id)
            .catch((error: unknown) => {
              Alert.alert(
                'Could not remove comment',
                error instanceof Error ? error.message : 'Please try again.'
              );
            })
            .finally(() => {
              setPendingDeletes((pending) => {
                const next = new Set(pending);
                next.delete(comment.id);
                return next;
              });
            });
        },
      },
    ]);
  };

  const renderCommentItem = ({ item }: { item: Comment }) => {
    const isLiked = !!item.isLiked;
    const likesDisplay = item.likes;
    const canDelete =
      currentUserId === item.authorId || currentUserId === post.authorId;

    return (
      <View style={styles.commentItem}>
        {item.authorAvatar ? (
          <Image source={{ uri: item.authorAvatar }} style={styles.commentAvatar} />
        ) : (
          <View style={[styles.commentAvatar, styles.avatarFallback]}>
            <Feather name="user" size={16} color={Colors.cyanPrimary} />
          </View>
        )}
        <View style={styles.commentBody}>
          <View style={styles.commentHeader}>
            <Text style={styles.commentAuthor}>{item.authorName}</Text>
            <Text style={styles.commentTime}>{item.timestamp}</Text>
          </View>
          <Text style={styles.commentTextContent}>{item.text}</Text>
        </View>

        <View style={styles.commentActions}>
          <TouchableOpacity
            style={styles.commentLikeBtn}
            onPress={() => void toggleLikeComment(item)}
            disabled={pendingLikes.has(item.id)}
          >
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={16}
              color={isLiked ? Colors.accentRed : Colors.textSecondary}
            />
            {likesDisplay > 0 && (
              <Text style={[styles.likeCountText, isLiked && styles.likedCountActive]}>
                {likesDisplay}
              </Text>
            )}
          </TouchableOpacity>
          {canDelete && (
            <TouchableOpacity
              style={styles.deleteCommentButton}
              onPress={() => confirmDeleteComment(item)}
              disabled={pendingDeletes.has(item.id)}
              accessibilityRole="button"
              accessibilityLabel="Remove comment"
            >
              <Feather name="trash-2" size={15} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={styles.sheetContainer}>
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <View style={styles.dragIndicator} />
            <View style={styles.titleRow}>
              <Text style={styles.sheetTitle}>
                Comments ({post.commentsCount})
              </Text>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Comment List */}
          <FlatList
            data={post.comments}
            keyExtractor={(item) => item.id}
            renderItem={renderCommentItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.cyanPrimary} />
                ) : error ? (
                  <>
                    <Text style={styles.errorText}>{error}</Text>
                    <TouchableOpacity onPress={onRetry} style={styles.retryButton}>
                      <Text style={styles.retryText}>Try again</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <Feather name="message-circle" size={36} color={Colors.textMuted} />
                    <Text style={styles.emptyText}>
                      {post.commentsCount > 0
                        ? 'Showing the latest comments.'
                        : 'Be the first to share a thought!'}
                    </Text>
                  </>
                )}
              </View>
            }
          />

          {/* New Comment Input Row */}
          <View style={styles.inputBar}>
            {currentUserAvatar ? (
              <Image source={{ uri: currentUserAvatar }} style={styles.inputAvatar} />
            ) : (
              <View style={[styles.inputAvatar, styles.avatarFallback]}>
                <Feather name="user" size={16} color={Colors.cyanPrimary} />
              </View>
            )}
            <TextInput
              style={styles.input}
              placeholder="Add a comment to the Kasi..."
              placeholderTextColor={Colors.textMuted}
              value={commentText}
              onChangeText={setCommentText}
              onSubmitEditing={handleSend}
              returnKeyType="send"
              maxLength={2000}
              editable={!isSubmitting}
            />
            <TouchableOpacity
              onPress={handleSend}
              disabled={!commentText.trim() || isSubmitting}
              style={[
                styles.sendBtn,
                !commentText.trim() && styles.sendBtnDisabled,
              ]}
            >
              <Ionicons name="send" size={17} color={Colors.buttonTextDark} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '75%',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderBottomWidth: 0,
  },
  sheetHeader: {
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
    alignItems: 'center',
  },
  dragIndicator: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.textMuted,
    marginBottom: 8,
  },
  titleRow: {
    width: '100%',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  listContent: {
    padding: 16,
  },
  commentItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.inputBackground,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#171C27',
  },
  commentBody: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  commentAuthor: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  commentTime: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginLeft: 8,
  },
  commentTextContent: {
    color: Colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  commentLikeBtn: {
    alignItems: 'center',
    paddingTop: 4,
    paddingHorizontal: 4,
  },
  commentActions: {
    alignItems: 'center',
    marginLeft: 8,
    gap: 12,
  },
  deleteCommentButton: {
    padding: 4,
  },
  likeCountText: {
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  likedCountActive: {
    color: Colors.accentRed,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: 8,
  },
  errorText: {
    color: Colors.accentRed,
    textAlign: 'center',
    fontSize: 13,
  },
  retryButton: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: Colors.inputBackground,
  },
  retryText: {
    color: Colors.cyanPrimary,
    fontWeight: '700',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  inputAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.inputBackground,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    color: Colors.textPrimary,
    fontSize: 13,
    maxHeight: 80,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.cyanPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
});
