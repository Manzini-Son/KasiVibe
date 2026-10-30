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

interface PostCardProps {
  post: Post;
  onToggleSharp: (postId: string) => void;
  onToggleBoza: (postId: string) => void;
  onOpenComments: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onToggleSharp,
  onToggleBoza,
  onOpenComments,
  onSelectHashtag,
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
        <View style={styles.authorInfo}>
          {/* Cyan Ring Avatar */}
          <View style={styles.avatarBorder}>
            <Image
              source={{ uri: post.authorAvatar }}
              style={styles.avatarImage}
            />
          </View>
          <View style={styles.nameContainer}>
            <Text style={styles.authorHandle}>{post.authorHandle}</Text>
          </View>
        </View>

        {/* More Options */}
        <TouchableOpacity
          onPress={handleMoreOptions}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.moreButton}
        >
          <Feather name="more-horizontal" size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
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
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-redo-outline" size={15} color={Colors.textSecondary} />
            <Text style={styles.statValue}>{post.sharesCount}</Text>
          </TouchableOpacity>
        </View>

        {/* Timestamp */}
        <Text style={styles.timeAgoText}>{post.timeAgo}</Text>
      </View>

      {/* Action Buttons Row: Sharp, Comment, Boza */}
      <View style={styles.actionRow}>
        {/* Sharp Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            styles.sharpButton,
            post.isSharped && styles.activeButton,
          ]}
          onPress={() => onToggleSharp(post.id)}
          activeOpacity={0.85}
        >
          <Ionicons name="thumbs-up" size={16} color={Colors.buttonTextDark} />
          <Text style={styles.actionButtonText}>
            Sharp{post.isSharped ? ' ✓' : ''}
          </Text>
        </TouchableOpacity>

        {/* Comment Button */}
        <TouchableOpacity
          style={[styles.actionButton, styles.commentButton]}
          onPress={() => onOpenComments(post)}
          activeOpacity={0.85}
        >
          <Ionicons
            name="chatbubble-outline"
            size={18}
            color={Colors.buttonTextDark}
          />
        </TouchableOpacity>

        {/* Boza Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            styles.bozaButton,
            post.isBozaed && styles.activeButton,
          ]}
          onPress={() => onToggleBoza(post.id)}
          activeOpacity={0.85}
        >
          <MaterialCommunityIcons
            name="fire"
            size={19}
            color={Colors.buttonTextDark}
          />
          <Text style={styles.actionButtonText}>
            Boza{post.isBozaed ? ' 🔥' : ''}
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
    marginHorizontal: 12,
    marginBottom: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBorder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: Colors.cyanPrimary,
    padding: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.inputBackground,
  },
  nameContainer: {
    marginLeft: 10,
  },
  authorHandle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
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
    height: 220,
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
