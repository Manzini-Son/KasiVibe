import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile } from '../types';
import { MlandeleButton } from './MlandeleButton';
import { SearchBar } from './SearchBar';

interface TrendingTopic {
  tag: string;
  postCount: number;
}

interface DesktopWidgetsProps {
  suggestedUsers: UserProfile[];
  trendingTopics: TrendingTopic[];
  onToggleFollow: (userId: string) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  onSelectTrendingTopic: (tag: string) => void;
  searchQuery?: string;
  onSearchChange: (query: string) => void;
  profiles: UserProfile[];
  currentUserId?: string;
}

export const DesktopWidgets: React.FC<DesktopWidgetsProps> = ({
  suggestedUsers,
  trendingTopics,
  onToggleFollow,
  onOpenUserProfile,
  onSelectTrendingTopic,
  searchQuery = '',
  onSearchChange,
  profiles,
  currentUserId,
}) => {
  return (
    <View style={styles.container}>
      {/* Search Input */}
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        profiles={profiles}
        currentUserId={currentUserId}
        onOpenProfile={onOpenUserProfile}
        containerStyle={styles.searchBar}
      />

      {/* Suggested Profiles to Follow (Ranked by Engagement) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Suggested Profiles</Text>
          <Text style={styles.cardSubtitle}>Top community engagement</Text>
        </View>

        <FlatList
          style={styles.scrollList}
          contentContainerStyle={styles.creatorList}
          data={suggestedUsers}
          keyExtractor={(creator) => creator.id}
          showsVerticalScrollIndicator
          persistentScrollbar
          ListEmptyComponent={
            <View style={styles.emptyCreators}>
              <Text style={styles.emptyCreatorsText}>All available profiles followed!</Text>
            </View>
          }
          renderItem={({ item: creator }) => (
            <View style={styles.creatorRow}>
              <TouchableOpacity
                style={styles.creatorInfo}
                onPress={() => onOpenUserProfile(creator)}
                activeOpacity={0.8}
              >
                <Image source={{ uri: creator.avatarUrl }} style={styles.creatorAvatar} />
                <View style={styles.creatorText}>
                  <Text style={styles.creatorName} numberOfLines={1}>
                    {creator.displayName}
                  </Text>
                  <Text style={styles.creatorKasi} numberOfLines={1}>
                    📍 {creator.kasi} • {creator.followersCount.toLocaleString()} followers
                  </Text>
                </View>
              </TouchableOpacity>

              <MlandeleButton
                isFollowing={!!creator.isFollowing}
                onToggle={() => onToggleFollow(creator.id)}
                size="sm"
              />
            </View>
          )}
        />
      </View>

      <View style={[styles.card, styles.trendingCard]}>
        <View style={styles.cardHeader}>
          <View style={styles.trendingTitleRow}>
            <Ionicons name="trending-up" size={17} color={Colors.cyanPrimary} />
            <Text style={styles.cardTitle}>Trending</Text>
          </View>
          <Text style={styles.cardSubtitle}>Top Trending Topics</Text>
        </View>

        <FlatList
          style={styles.scrollList}
          contentContainerStyle={styles.topicList}
          data={trendingTopics}
          keyExtractor={(topic) => topic.tag}
          showsVerticalScrollIndicator
          persistentScrollbar
          ListEmptyComponent={
            <View style={styles.emptyCreators}>
              <Text style={styles.emptyCreatorsText}>No trending topics yet.</Text>
            </View>
          }
          renderItem={({ item: topic, index }) => (
            <TouchableOpacity
              style={styles.topicRow}
              onPress={() => onSelectTrendingTopic(topic.tag)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={`Filter by ${topic.tag} trending topic`}
            >
              <Text style={styles.topicRank}>{index + 1}</Text>
              <View style={styles.topicText}>
                <Text style={styles.topicName} numberOfLines={1}>
                  {topic.tag.startsWith('#') ? topic.tag : `#${topic.tag}`}
                </Text>
                <Text style={styles.topicPostCount}>
                  {topic.postCount} {topic.postCount === 1 ? 'post' : 'posts'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        />
      </View>

      {/* Security & Platform Reassurance Box */}
      <View style={styles.securityBox}>
        <Ionicons name="lock-closed" size={14} color={Colors.cyanPrimary} />
        <Text style={styles.securityText}>
          KasiVibe Security: Passwords encrypted with salted hashing.
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 320,
    height: '100%',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.08)',
  },
  searchBar: {
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#12151D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.28)',
    padding: 16,
    height: 280,
    marginBottom: 20,
  },
  trendingCard: {
    height: 240,
  },
  cardHeader: {
    marginBottom: 12,
  },
  cardTitle: {
    color: Colors.cyanPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  scrollList: {
    flex: 1,
    minHeight: 0,
  },
  creatorList: {
    gap: 12,
    paddingBottom: 2,
  },
  emptyCreators: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptyCreatorsText: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  creatorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  creatorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: Colors.cyanPrimary,
    marginRight: 10,
  },
  creatorText: {
    flex: 1,
  },
  creatorName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  creatorKasi: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  trendingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  topicList: {
    gap: 8,
    paddingBottom: 2,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 229, 255, 0.045)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 10,
  },
  topicRank: {
    color: Colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    width: 16,
    textAlign: 'center',
  },
  topicText: {
    flex: 1,
  },
  topicName: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  topicPostCount: {
    color: Colors.textSecondary,
    fontSize: 10,
    marginTop: 2,
  },
  securityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 229, 255, 0.05)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.15)',
    padding: 10,
    gap: 8,
  },
  securityText: {
    color: Colors.textSecondary,
    fontSize: 11,
    flex: 1,
    lineHeight: 14,
  },
});
