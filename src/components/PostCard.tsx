import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Share,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { Post } from '../types';
import { Colors } from '../theme/colors';
import { MlandeleButton } from './MlandeleButton';

interface PostCardProps {
  post: Post;
  onToggleSharp: (postId: string) => void;
  onToggleBoza: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
  onToggleFollow?: (authorHandle: string) => void;
  onOpenAuthorProfile?: (authorHandle: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onToggleSharp,
  onToggleBoza,
  onOpenComments,
  onSelectHashtag,
  onToggleFollow,
  onOpenAuthorProfile,
}) => {
  const [isPlayingVideo, setIsPlayingVideo] = useState(false);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${post.content} - Check out this post by @${post.authorHandle} on KasiConnect!`,
      });
    } catch {
      // ignore
    }
  };

  const handleMoreOptions = () => {
    Alert.alert(
      `Post by @${post.authorHandle}`,
      'Choose an action',
      [
        { text: 'Copy Link', onPress: () => Alert.alert('Copied!', 'Link copied to clipboard') },
        { text: 'Report Post', style: 'destructive', onPress: () => Alert.alert('Reported', 'Thank you for keeping KasiConnect safe') },
        { text: 'Cancel', style: 'cancel' },
      ],
      { cancelable: true }
    );
  };

  return (
    <View style={styles.cardContainer}>
      {/* Post Author Header */}
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.authorInfo}
          onPress={() => onOpenAuthorProfile && onOpenAuthorProfile(post.authorHandle)}
          activeOpacity={0.8}
        >
          {/* Cyan Ring Avatar */}
          <View style={styles.avatarBorder}>
            <Image
              source={{ uri: post.authorAvatar }}
              style={styles.avatarImage}
            />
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
                <Text style={styles.kasiPillText}>{post.authorKasi}</Text>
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

      {/* Caption Content */}
      <View style={styles.captionContainer}>
        <Text style={styles.captionText}>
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
      </View>

      {/* Media: Image or Video */}
      <View style={styles.mediaContainer}>
        <Image
          source={{ uri: post.mediaUrl }}
          style={styles.mediaImage}
          resizeMode="cover"
        />

        {/* Video Play Overlay */}
        {post.mediaType === 'video' && (
          <TouchableOpacity
            style={styles.playOverlay}
            activeOpacity={0.8}
            onPress={() => setIsPlayingVideo(!isPlayingVideo)}
          >
            <View style={styles.playButtonCircle}>
              <Ionicons
                name={isPlayingVideo ? 'pause' : 'play'}
                size={28}
                color="#FFFFFF"
                style={!isPlayingVideo ? { marginLeft: 3 } : undefined}
              />
            </View>
            {isPlayingVideo && (
              <View style={styles.playingIndicator}>
                <Text style={styles.playingText}>Playing video preview • Tap to pause</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Stats Line: Views, Shares, Time */}
      <View style={styles.statsRow}>
        <View style={styles.statsLeft}>
          {/* Views */}
          <View style={styles.statItem}>
            <Ionicons name="eye-outline" size={15} color={Colors.textSecondary} />
            <Text style={styles.statValue}>{post.viewsCount}</Text>
          </View>

          {/* Shares */}
          <TouchableOpacity
            style={[styles.statItem, { marginLeft: 16 }]}
            onPress={handleShare}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="paper-plane-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.statValue}>{post.sharesCount}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.timeAgoText}>{post.timeAgo}</Text>
      </View>

      {/* Action Row: Sharp, Comment, Boza */}
      <View style={styles.actionRow}>
        {/* Sharp Reaction Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            styles.sharpButton,
            post.isSharped && styles.activeButton,
          ]}
          activeOpacity={0.75}
          onPress={() => onToggleSharp(post.id)}
        >
          <Ionicons
            name="flash"
            size={16}
            color={post.isSharped ? '#FFFFFF' : Colors.buttonTextDark}
          />
          <Text style={styles.actionButtonText}>
            {post.isSharped ? 'Sharped' : 'Sharp'} {post.sharpCount > 0 ? `(${post.sharpCount})` : ''}
          </Text>
        </TouchableOpacity>

        {/* Comment Modal Launcher */}
        <TouchableOpacity
          style={[styles.actionButton, styles.commentButton]}
          activeOpacity={0.75}
          onPress={() => onOpenComments(post)}
        >
          <Ionicons
            name="chatbubble-ellipses"
            size={18}
            color={Colors.buttonTextDark}
          />
        </TouchableOpacity>

        {/* Boza Reaction Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            styles.bozaButton,
            post.isBozaed && styles.activeButton,
          ]}
          activeOpacity={0.75}
          onPress={() => onToggleBoza(post.id)}
        >
          <MaterialCommunityIcons
            name="fire"
            size={19}
            color={post.isBozaed ? '#FFFFFF' : Colors.buttonTextDark}
          />
          <Text style={styles.actionButtonText}>
            {post.isBozaed ? 'Boza!' : 'Boza'} {post.bozaCount > 0 ? `(${post.bozaCount})` : ''}
          </Text>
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
    marginBottom: 10,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatarBorder: {
    width: 42,
    height: 42,
    borderRadius: 21,
    padding: 2,
    backgroundColor: Colors.cyanPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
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
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  verifiedIcon: {
    marginLeft: 4,
  },
  kasiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  kasiPillText: {
    color: Colors.accentGold,
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 3,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mlandeleBtn: {
    marginRight: 4,
  },
  moreButton: {
    padding: 4,
  },
  captionContainer: {
    marginBottom: 10,
  },
  captionText: {
    color: Colors.textPrimary,
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '400',
  },
  hashtagText: {
    color: Colors.cyanPrimary,
    fontWeight: '600',
  },
  mediaContainer: {
    width: '100%',
    height: 240,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#121418',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButtonCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(20, 20, 20, 0.75)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  playingIndicator: {
    position: 'absolute',
    bottom: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  playingText: {
    color: Colors.cyanPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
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
    justifyContent: 'space-between',
    gap: 8,
  },
  actionButton: {
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.cyanPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    shadowColor: Colors.cyanPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 2,
  },
  sharpButton: {
    flex: 1,
    gap: 6,
  },
  commentButton: {
    width: 52,
    paddingHorizontal: 0,
  },
  bozaButton: {
    flex: 1,
    gap: 4,
  },
  activeButton: {
    backgroundColor: '#40F8FF',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  actionButtonText: {
    color: Colors.buttonTextDark,
    fontSize: 13.5,
    fontWeight: '800',
  },
});
