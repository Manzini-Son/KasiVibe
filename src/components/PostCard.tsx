import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Share,
  Linking,
  TextLayoutEvent,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Post } from '../types';
import { Colors } from '../theme/colors';
import { MlandeleButton } from './MlandeleButton';
import { VideoAttachment } from './VideoAttachment';

interface PostCardProps {
  post: Post;
  onToggleSharp: (postId: string) => void;
  onToggleBoza: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onView: (postId: string) => void;
  onSelectHashtag?: (tag: string) => void;
  onToggleFollow?: (authorHandle: string) => void;
  onOpenAuthorProfile?: (authorHandle: string) => void;
  pendingInteractions?: ReadonlySet<string>;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onToggleSharp,
  onToggleBoza,
  onOpenComments,
  onView,
  onSelectHashtag,
  onToggleFollow,
  onOpenAuthorProfile,
  pendingInteractions,
}) => {
  const [isCaptionExpanded, setIsCaptionExpanded] = React.useState(false);
  const [captionHasMore, setCaptionHasMore] = React.useState(false);

  const handleCaptionLayout = (event: TextLayoutEvent) => {
    const hasMore = event.nativeEvent.lines.length > 3;
    setCaptionHasMore((current) => (current === hasMore ? current : hasMore));
  };

  const handleShare = async () => {
    try {
      const shareText = `${post.content || 'Check out this post'} by @${post.authorHandle} on KasiVibe! ${post.linkUrl || ''}`;
      await Share.share({
        message: shareText.trim(),
      });
    } catch {
      // ignore
    }
  };

  const handleOpenLink = () => {
    if (!post.linkUrl) return;
    Linking.openURL(post.linkUrl).catch(() => {
      Alert.alert('Unable to Open Link', post.linkUrl);
    });
  };

  const handleMoreOptions = () => {
    Alert.alert(
      `Post by @${post.authorHandle}`,
      'Choose an action',
      [
        {
          text: 'Copy Link',
          onPress: () => {
            if (post.linkUrl) {
              Alert.alert('Copied!', post.linkUrl);
            } else {
              Alert.alert('Copied!', `https://kasivibe.com/post/${post.id}`);
            }
          },
        },
        { text: 'Report Post', style: 'destructive', onPress: () => Alert.alert('Reported', 'Thank you for keeping KasiVibe safe') },
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  const hasMedia = !!post.mediaUrl && post.mediaType !== 'none';
  const hasLink = !!post.linkUrl;
  const hasContent = !!post.content;

  return (
    <View style={styles.cardContainer} onTouchStart={() => onView(post.id)}>
      {/* Post Author Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.authorInfo}
          onPress={() => {
            onView(post.id);
            onOpenAuthorProfile?.(post.authorHandle);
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
              <Text style={styles.authorHandle}>{post.authorHandle}</Text>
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
          {onToggleFollow && (
            <MlandeleButton
              isFollowing={!!post.isFollowingAuthor}
              onToggle={() => onToggleFollow(post.authorHandle)}
              size="sm"
              style={styles.mlandeleBtn}
            />
          )}

          {/* More Options */}
          <TouchableOpacity
            onPress={handleMoreOptions}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.moreButton}
          >
            <Feather name="more-horizontal" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Caption Content (Text) */}
      {hasContent && (
        <View style={styles.captionContainer}>
          <Text
            style={styles.captionText}
            numberOfLines={isCaptionExpanded ? undefined : 3}
            onPress={() => onView(post.id)}
          >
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
          </Text>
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
              accessibilityLabel={isCaptionExpanded ? 'Show less' : 'Read more'}
              style={styles.readMoreButton}
            >
              <Text style={styles.readMoreText}>
                {isCaptionExpanded ? 'Show less' : 'Read more'}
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

      {/* Stats Line: Views, Shares, Time */}
      <View style={styles.statsRow}>
        <View style={styles.statsLeft}>
          {/* Views */}
          {/* Shares */}
          <TouchableOpacity
            style={styles.statItem}
            onPress={handleShare}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="paper-plane-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.statValue}>{post.sharesCount}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.timeAgoText}>{post.timeAgo}</Text>
      </View>

      {/* Action Row: Views, Sharp, Boza, Comments */}
      <View style={styles.actionRow}>
        <View style={[styles.actionButton, styles.statActionButton]}>
          <Ionicons name="eye-outline" size={16} color={Colors.buttonTextDark} />
          <Text style={styles.actionButtonText}>{post.viewsCount}</Text>
        </View>

        {/* Sharp Reaction Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            post.isSharped && styles.activeButton,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Sharp, ${post.sharpCount}`}
          activeOpacity={0.75}
          disabled={pendingInteractions?.has(`${post.id}:sharp`)}
          onPress={() => {
            onView(post.id);
            onToggleSharp(post.id);
          }}
        >
          <Ionicons
            name="flash"
            size={16}
            color={post.isSharped ? '#FFFFFF' : Colors.buttonTextDark}
          />
          <Text style={styles.actionButtonText}>{post.sharpCount}</Text>
        </TouchableOpacity>

        {/* Boza Reaction Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            post.isBozaed && styles.activeButton,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Boza, ${post.bozaCount}`}
          activeOpacity={0.75}
          disabled={pendingInteractions?.has(`${post.id}:boza`)}
          onPress={() => {
            onView(post.id);
            onToggleBoza(post.id);
          }}
        >
          <MaterialCommunityIcons
            name="fire"
            size={19}
            color={post.isBozaed ? '#FFFFFF' : Colors.buttonTextDark}
          />
          <Text style={styles.actionButtonText}>{post.bozaCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          accessibilityRole="button"
          accessibilityLabel={`Comments, ${post.commentsCount}`}
          activeOpacity={0.75}
          onPress={() => onOpenComments(post)}
        >
          <Ionicons name="chatbubble-ellipses" size={16} color={Colors.buttonTextDark} />
          <Text style={styles.actionButtonText}>{post.commentsCount}</Text>
        </TouchableOpacity>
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
  mlandeleBtn: {
    marginRight: 6,
  },
  moreButton: {
    padding: 4,
  },
  captionContainer: {
    marginBottom: 12,
    position: 'relative',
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
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  statsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statValue: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 5,
  },
  timeAgoText: {
    color: Colors.textSecondary,
    fontSize: 11.5,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  actionButton: {
    height: 38,
    flex: 1,
    borderRadius: 12,
    backgroundColor: Colors.cyanPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    shadowColor: Colors.cyanPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
    gap: 4,
  },
  statActionButton: {
    shadowOpacity: 0,
    elevation: 0,
    gap: 4,
  },
  activeButton: {
    backgroundColor: '#40F8FF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  actionButtonText: {
    color: Colors.buttonTextDark,
    fontSize: 12,
    fontWeight: '800',
  },
});
