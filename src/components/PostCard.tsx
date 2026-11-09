import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  Linking,
  TextLayoutEvent,
  Animated,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Post } from '../types';
import { Colors } from '../theme/colors';
import { VideoAttachment } from './VideoAttachment';
import { ShareDestination } from './SharePostModal';
import { ContentReportTargetType } from '../services/auth';

interface PostCardProps {
  post: Post;
  onToggleBoza: (postId: string) => void;
  onToggleHeart: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onView: (postId: string) => void;
  onSelectHashtag?: (tag: string) => void;
  onToggleFollow?: (authorId: string) => void;
  onBlockUser?: (userId: string, handle: string) => void;
  onOpenAuthorProfile?: (authorId: string) => void;
  currentUserId?: string;
  onEditPost?: (post: Post) => void;
  onRemovePost?: (post: Post) => void;
  canImpersonate?: boolean;
  onImpersonate?: (post: Post) => void;
  onReport?: (targetType: ContentReportTargetType, targetId: string, label: string) => void;
  onSharePost?: (post: Post, destination: ShareDestination) => void;
  pendingInteractions?: ReadonlySet<string>;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onToggleBoza,
  onToggleHeart,
  onOpenComments,
  onView,
  onSelectHashtag,
  onToggleFollow,
  onBlockUser,
  onOpenAuthorProfile,
  currentUserId,
  onEditPost,
  onRemovePost,
  canImpersonate,
  onImpersonate,
  onReport,
  onSharePost,
  pendingInteractions,
}) => {
  const [isCaptionExpanded, setIsCaptionExpanded] = React.useState(false);
  const [captionHasMore, setCaptionHasMore] = React.useState(false);
  const [isOptionsOpen, setIsOptionsOpen] = React.useState(false);
  const [bozaScale] = React.useState(() => new Animated.Value(1));
  const [heartScale] = React.useState(() => new Animated.Value(1));
  const isOwner = !!currentUserId && post.authorId === currentUserId;
  const authorLabel = post.authorHandle ? `@${post.authorHandle}` : post.authorName;

  const handleCaptionLayout = (event: TextLayoutEvent) => {
    const hasMore = event.nativeEvent.lines.length > 3;
    setCaptionHasMore((current) => (current === hasMore ? current : hasMore));
  };

  const handleOpenLink = () => {
    if (!post.linkUrl) return;
    const trimmed = post.linkUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      Alert.alert('Invalid Link', 'This link cannot be opened safely.');
      return;
    }
    Linking.openURL(trimmed).catch(() => {
      Alert.alert('Unable to Open Link', post.linkUrl);
    });
  };

  const handleShare = (destination: ShareDestination) => {
    setIsOptionsOpen(false);
    onSharePost?.(post, destination);
  };

  const hasMedia = !!post.mediaUrl && post.mediaType !== 'none';
  const hasLink = !!post.linkUrl;
  const hasContent = !!post.content;
  const captionContent = (
    <>
      {post.content}{' '}
      {post.hashtags.map((tag, idx) => (
        <Text
          key={idx}
          style={styles.hashtagText}
          onPress={() => onSelectHashtag && onSelectHashtag(tag)}
        >
          {tag}{' '}
        </Text>
      ))}
    </>
  );

  return (
    <View
      style={[styles.cardContainer, isOptionsOpen && styles.cardContainerMenuOpen]}
      onTouchStart={() => onView(post.id)}
    >
      {/* Post Author Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.authorInfo}
          onPress={() => {
            onView(post.id);
            onOpenAuthorProfile?.(post.authorId);
          }}
          activeOpacity={0.8}
        >
          {/* Cyan Ring Avatar */}
          <View style={styles.avatarBorder}>
            {post.authorAvatar ? (
              <Image source={{ uri: post.authorAvatar }} style={styles.avatarImage} />
            ) : (
              <View style={[styles.avatarImage, styles.avatarFallback]}>
                <Feather name="user" size={18} color={Colors.cyanPrimary} />
              </View>
            )}
          </View>
          <View style={styles.nameContainer}>
            <View style={styles.handleRow}>
              <Text style={styles.authorHandle}>{authorLabel}</Text>
              {post.isVerified && (
                <MaterialCommunityIcons
                  name="check-decagram"
                  size={14}
                  color={Colors.cyanPrimary}
                  style={styles.verifiedIcon}
                />
              )}
            </View>
            {post.authorKasi ? (
              <View style={styles.kasiPill}>
                <Ionicons name="location-sharp" size={10} color={Colors.accentGold} />
                <Text style={styles.kasiPillText}>
                  {post.authorKasi}
                  {post.authorCountry ? `, ${post.authorCountry}` : ''}
                </Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          {/* More Options */}
          <TouchableOpacity
            onPress={() => setIsOptionsOpen((open) => !open)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.moreButton}
            accessibilityRole="button"
            accessibilityLabel="Post actions"
            accessibilityState={{ expanded: isOptionsOpen }}
          >
            <Feather name="more-horizontal" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {isOptionsOpen && (
        <>
          <TouchableOpacity
            style={styles.menuDismissOverlay}
            onPress={() => setIsOptionsOpen(false)}
            activeOpacity={1}
            accessibilityLabel="Close post actions"
          />
          <View style={styles.optionsMenu} accessibilityRole="menu">
            {isOwner && (
              <>
                <TouchableOpacity
                  style={styles.optionItem}
                  onPress={() => {
                    setIsOptionsOpen(false);
                    onEditPost?.(post);
                  }}
                  accessibilityRole="menuitem"
                >
                  <Feather name="edit-2" size={16} color={Colors.textPrimary} />
                  <Text style={styles.optionText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.optionItem}
                  onPress={() => {
                    setIsOptionsOpen(false);
                    onRemovePost?.(post);
                  }}
                  accessibilityRole="menuitem"
                >
                  <Feather name="trash-2" size={16} color="#FF4757" />
                  <Text style={styles.removeOptionText}>Remove</Text>
                </TouchableOpacity>
              </>
            )}
            {!isOwner && onToggleFollow && (
              <TouchableOpacity
                style={styles.optionItem}
                onPress={() => {
                  setIsOptionsOpen(false);
                  onToggleFollow(post.authorId);
                }}
                accessibilityRole="menuitem"
              >
                <Feather
                  name={post.isFollowingAuthor ? 'user-check' : 'user-plus'}
                  size={16}
                  color={Colors.textPrimary}
                />
                <Text style={styles.optionText}>
                  {post.isFollowingAuthor ? 'Unfollow' : 'Follow'} {authorLabel}
                </Text>
              </TouchableOpacity>
            )}
            {canImpersonate && !isOwner && onImpersonate && (
              <TouchableOpacity
                style={styles.optionItem}
                onPress={() => {
                  setIsOptionsOpen(false);
                  onImpersonate(post);
                }}
                accessibilityRole="menuitem"
              >
                <Feather name="user-check" size={16} color={Colors.textPrimary} />
                <Text style={styles.optionText}>Impersonate {authorLabel}</Text>
              </TouchableOpacity>
            )}
            {!isOwner && onReport && (
              <>
                <TouchableOpacity
                  style={styles.optionItem}
                  onPress={() => {
                    setIsOptionsOpen(false);
                    onReport('post', post.id, `this post by ${authorLabel}`);
                  }}
                  accessibilityRole="menuitem"
                >
                  <Feather name="flag" size={16} color="#FF6B6B" />
                  <Text style={styles.removeOptionText}>Report post</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.optionItem}
                  onPress={() => {
                    setIsOptionsOpen(false);
                    onReport('profile', post.authorId, `${authorLabel}'s profile`);
                  }}
                  accessibilityRole="menuitem"
                >
                  <Feather name="user-x" size={16} color="#FF6B6B" />
                  <Text style={styles.removeOptionText}>Report profile</Text>
                </TouchableOpacity>
              </>
            )}
            {!isOwner && onBlockUser && (
              <TouchableOpacity
                style={styles.optionItem}
                onPress={() => {
                  setIsOptionsOpen(false);
                  onBlockUser(post.authorId, post.authorHandle || post.authorName);
                }}
                accessibilityRole="menuitem"
              >
                <Feather name="slash" size={16} color="#FF6B6B" />
                <Text style={styles.removeOptionText}>Block {authorLabel}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.optionItem}
              onPress={() => handleShare('wall')}
              accessibilityRole="menuitem"
            >
              <Feather name="share-2" size={16} color={Colors.textPrimary} />
              <Text style={styles.optionText}>Share on my wall</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.optionItem}
              onPress={() => handleShare('group')}
              accessibilityRole="menuitem"
            >
              <Feather name="users" size={16} color={Colors.textPrimary} />
              <Text style={styles.optionText}>Share to a group</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.optionItem}
              onPress={() => handleShare('email')}
              accessibilityRole="menuitem"
            >
              <Feather name="mail" size={16} color={Colors.textPrimary} />
              <Text style={styles.optionText}>Share by email</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {/* Caption Content (Text) */}
      {post.sharedPost && (
        <View style={styles.sharedPostContainer}>
          <View style={styles.sharedPostHeader}>
            {post.sharedPost.authorAvatar ? (
              <Image source={{ uri: post.sharedPost.authorAvatar }} style={styles.sharedPostAvatar} />
            ) : (
              <View style={[styles.sharedPostAvatar, styles.sharedPostAvatarFallback]}>
                <Feather name="user" size={14} color={Colors.cyanPrimary} />
              </View>
            )}
            <View style={styles.sharedPostAuthorMeta}>
              <Text style={styles.sharedPostAuthorName}>{post.sharedPost.authorName}</Text>
              <Text style={styles.sharedPostHandle}>
                {post.sharedPost.authorHandle
                  ? `@${post.sharedPost.authorHandle}`
                  : post.sharedPost.authorName}
              </Text>
            </View>
            <Feather name="repeat" size={16} color={Colors.cyanPrimary} />
          </View>
          {!!post.sharedPost.content && (
            <Text style={styles.sharedPostText}>{post.sharedPost.content}</Text>
          )}
          {post.sharedPost.hashtags.length > 0 && (
            <Text style={styles.sharedPostTags}>{post.sharedPost.hashtags.join(' ')}</Text>
          )}
          {post.sharedPost.mediaType === 'video' && post.sharedPost.mediaUrl ? (
            <VideoAttachment uri={post.sharedPost.mediaUrl} style={styles.sharedPostMedia} />
          ) : post.sharedPost.mediaType === 'image' && post.sharedPost.mediaUrl ? (
            <Image
              source={{ uri: post.sharedPost.mediaUrl }}
              style={styles.sharedPostMedia}
              resizeMode="cover"
            />
          ) : null}
          {!!post.sharedPost.linkUrl && (
            <Text style={styles.sharedPostLink} numberOfLines={1}>
              {post.sharedPost.linkTitle || post.sharedPost.linkUrl}
            </Text>
          )}
        </View>
      )}
      {hasContent && (
        <View style={styles.captionContainer}>
          {isCaptionExpanded ? (
            <ScrollView
              style={styles.captionScrollView}
              showsVerticalScrollIndicator
              persistentScrollbar
              nestedScrollEnabled
            >
              <Text style={styles.captionText} onPress={() => onView(post.id)}>
                {captionContent}
              </Text>
            </ScrollView>
          ) : (
            <Text
              style={styles.captionText}
              numberOfLines={3}
              onPress={() => onView(post.id)}
            >
              {captionContent}
            </Text>
          )}
          <View pointerEvents="none" style={styles.captionMeasurement}>
            <Text style={styles.captionText} onTextLayout={handleCaptionLayout}>
              {post.content}{' '}
              {post.hashtags.map((tag, idx) => (
                <Text key={idx} style={styles.hashtagText}>
                  {tag}{' '}
                </Text>
              ))}
            </Text>
          </View>
          {captionHasMore && (
            <TouchableOpacity
              onPress={() => {
                onView(post.id);
                setIsCaptionExpanded((expanded) => !expanded);
              }}
              accessibilityRole="button"
              accessibilityLabel={isCaptionExpanded ? 'Show less' : 'More'}
              style={styles.readMoreButton}
            >
              <Text style={styles.readMoreText}>
                {isCaptionExpanded ? 'Show less' : 'more'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Attached Media: Image or Video */}
      {hasMedia && (
        <View style={styles.mediaContainer}>
          {post.mediaType === 'video' ? (
            post.mediaUrl ? (
              <VideoAttachment uri={post.mediaUrl} style={styles.mediaImage} />
            ) : null
          ) : (
            <Image source={{ uri: post.mediaUrl }} style={styles.mediaImage} resizeMode="cover" />
          )}
        </View>
      )}

      {/* Attached Link Card (can combine with video, image, or text) */}
      {hasLink && (
        <TouchableOpacity
          style={styles.linkCard}
          onPress={() => {
            onView(post.id);
            handleOpenLink();
          }}
          activeOpacity={0.8}
        >
          <View style={styles.linkCardLeft}>
            <View style={styles.linkIconCircle}>
              <Feather name="link-2" size={16} color={Colors.cyanPrimary} />
            </View>
            <View style={styles.linkMeta}>
              {post.linkTitle ? (
                <Text style={styles.linkTitle} numberOfLines={1}>
                  {post.linkTitle}
                </Text>
              ) : null}
              <Text style={styles.linkUrl} numberOfLines={1}>
                {post.linkUrl}
              </Text>
            </View>
          </View>
          <Feather name="external-link" size={16} color={Colors.cyanPrimary} />
        </TouchableOpacity>
      )}

      {/* Only hashtags if there was no caption */}
      {!hasContent && post.hashtags && post.hashtags.length > 0 && (
        <View style={styles.hashtagOnlyContainer}>
          {post.hashtags.map((tag, idx) => (
            <Text
              key={idx}
              style={styles.hashtagText}
              onPress={() => onSelectHashtag && onSelectHashtag(tag)}
            >
              {tag}{' '}
            </Text>
          ))}
        </View>
      )}

      {/* Metadata and actions */}
      <View style={styles.metadataRow}>
        <View style={styles.metadataActions}>
          <View style={styles.metadataItem} accessibilityLabel={`Views, ${post.viewsCount}`}>
            <Ionicons name="eye-outline" size={17} color={Colors.textSecondary} />
            <Text style={styles.metadataValue}>{post.viewsCount}</Text>
          </View>

          <TouchableOpacity
            style={styles.metadataItem}
            accessibilityRole="button"
            accessibilityLabel={`Boza, ${post.bozaCount}`}
            activeOpacity={0.75}
            disabled={pendingInteractions?.has(`${post.id}:boza`)}
            onPress={() => {
              onView(post.id);
              Animated.sequence([
                Animated.timing(bozaScale, {
                  toValue: 1.3,
                  duration: 90,
                  useNativeDriver: true,
                }),
                Animated.timing(bozaScale, {
                  toValue: 1,
                  duration: 130,
                  useNativeDriver: true,
                }),
              ]).start();
              onToggleBoza(post.id);
            }}
          >
            <Animated.View style={{ transform: [{ scale: bozaScale }] }}>
              <MaterialCommunityIcons
                name="fire"
                size={19}
                color={post.isBozaed ? '#FFB000' : Colors.textSecondary}
              />
            </Animated.View>
            <Text style={[styles.metadataValue, post.isBozaed && styles.activeMetadataValue]}>
              {post.bozaCount}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.metadataItem}
            accessibilityRole="button"
            accessibilityLabel={`Like, ${post.heartCount}`}
            accessibilityState={{ selected: post.isHearted }}
            activeOpacity={0.75}
            disabled={pendingInteractions?.has(`${post.id}:heart`)}
            onPress={() => {
              onView(post.id);
              Animated.sequence([
                Animated.timing(heartScale, {
                  toValue: 1.3,
                  duration: 90,
                  useNativeDriver: true,
                }),
                Animated.timing(heartScale, {
                  toValue: 1,
                  duration: 130,
                  useNativeDriver: true,
                }),
              ]).start();
              onToggleHeart(post.id);
            }}
          >
            <Animated.View style={{ transform: [{ scale: heartScale }] }}>
              <Ionicons
                name={post.isHearted ? 'heart' : 'heart-outline'}
                size={18}
                color={post.isHearted ? '#FF4757' : Colors.textSecondary}
              />
            </Animated.View>
            <Text
              style={[
                styles.metadataValue,
                post.isHearted && styles.activeHeartMetadataValue,
              ]}
            >
              {post.heartCount}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.metadataItem}
            accessibilityRole="button"
            accessibilityLabel={`Comments, ${post.commentsCount}`}
            activeOpacity={0.75}
            onPress={() => onOpenComments(post)}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={17} color={Colors.textSecondary} />
            <Text style={styles.metadataValue}>{post.commentsCount}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.timeAgoText}>{post.timeAgo}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    padding: 14,
    marginHorizontal: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  cardContainerMenuOpen: {
    zIndex: 10,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatarBorder: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Colors.cyanPrimary,
    padding: 1.5,
    backgroundColor: Colors.cardBackground,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 20,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cardBackground,
  },
  nameContainer: {
    marginLeft: 10,
    justifyContent: 'center',
  },
  handleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  authorHandle: {
    color: Colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  verifiedIcon: {
    marginLeft: 4,
  },
  kasiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
    gap: 3,
  },
  kasiPillText: {
    color: Colors.accentGold,
    fontSize: 10,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  moreButton: {
    padding: 4,
  },
  menuDismissOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 5,
  },
  optionsMenu: {
    position: 'absolute',
    top: 48,
    right: 12,
    width: 208,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.cardBackground,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 12,
    zIndex: 6,
  },
  optionItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
  },
  optionText: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  removeOptionText: {
    color: '#FF4757',
    fontSize: 14,
    fontWeight: '600',
  },
  sharedPostContainer: {
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    backgroundColor: '#111722',
  },
  sharedPostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sharedPostAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  sharedPostAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cardBackground,
  },
  sharedPostAuthorMeta: {
    flex: 1,
    marginLeft: 8,
  },
  sharedPostAuthorName: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  sharedPostHandle: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  sharedPostText: {
    color: Colors.textPrimary,
    fontSize: 13,
    lineHeight: 19,
  },
  sharedPostTags: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    marginTop: 5,
  },
  sharedPostMedia: {
    width: '100%',
    height: 250,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: '#000',
  },
  sharedPostLink: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    marginTop: 8,
  },
  captionContainer: {
    marginBottom: 12,
    position: 'relative',
  },
  captionScrollView: {
    maxHeight: 220,
  },
  captionMeasurement: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
  },
  captionText: {
    color: Colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  readMoreButton: {
    alignSelf: 'flex-start',
    paddingTop: 4,
  },
  readMoreText: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  hashtagOnlyContainer: {
    marginBottom: 10,
  },
  hashtagText: {
    color: Colors.cyanPrimary,
    fontWeight: '600',
  },
  mediaContainer: {
    width: '100%',
    height: 300,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#000',
    marginBottom: 10,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#121620',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.35)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  linkCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  linkIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  linkMeta: {
    flex: 1,
  },
  linkTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  linkUrl: {
    color: Colors.cyanPrimary,
    fontSize: 11.5,
    marginTop: 1,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 4,
  },
  metadataActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
  },
  metadataItem: {
    minWidth: 48,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  metadataValue: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  activeMetadataValue: {
    color: '#FFB000',
  },
  activeHeartMetadataValue: {
    color: '#FF4757',
    fontWeight: '700',
  },
  timeAgoText: {
    color: Colors.textSecondary,
    fontSize: 11.5,
  },
});
