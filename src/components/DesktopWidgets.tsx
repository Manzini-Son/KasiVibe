import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, TextInput } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile } from '../types';
import { MlandeleButton } from './MlandeleButton';

interface DesktopWidgetsProps {
  suggestedUsers: UserProfile[];
  onToggleFollow: (userId: string) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  selectedTagFilter: string | null;
  onSelectTag: (tag: string | null) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

export const DesktopWidgets: React.FC<DesktopWidgetsProps> = ({
  suggestedUsers,
  onToggleFollow,
  onOpenUserProfile,
  selectedTagFilter,
  onSelectTag,
  searchQuery = '',
  onSearchChange,
}) => {
  const trendingTags = [
    { tag: '#KasiConnect', posts: '12.4K posts' },
    { tag: '#Pantsula', posts: '8.2K posts' },
    { tag: '#KotaCulture', posts: '6.5K posts' },
    { tag: '#MzansiDance', posts: '4.9K posts' },
    { tag: '#StreetArt', posts: '3.1K posts' },
  ];

  return (
    <View style={styles.container}>
      {/* Search Input */}
      <View style={styles.searchBar}>
        <Feather name="search" size={16} color={Colors.textSecondary} />
        <TextInput
          placeholder="Search creators, topics, or hashtags..."
          placeholderTextColor={Colors.textMuted}
          style={styles.searchInput}
          value={searchQuery}
          onChangeText={onSearchChange}
        />
        {searchQuery.length > 0 && onSearchChange && (
          <TouchableOpacity onPress={() => onSearchChange('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Feather name="x" size={14} color={Colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Suggested Profiles to Follow (Ranked by Engagement) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Suggested Profiles</Text>
          <Text style={styles.cardSubtitle}>Top community engagement</Text>
        </View>

        <View style={styles.creatorList}>
          {suggestedUsers.length === 0 ? (
            <View style={styles.emptyCreators}>
              <Text style={styles.emptyCreatorsText}>All available profiles followed!</Text>
            </View>
          ) : (
            suggestedUsers.map((creator) => (
              <View key={creator.id} style={styles.creatorRow}>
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
            ))
          )}
        </View>
      </View>

      {/* Trending Topics / Kasi Tags */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Trending</Text>
          <Text style={styles.cardSubtitle}>Popular right now</Text>
        </View>

        <View style={styles.tagList}>
          {trendingTags.map((item) => {
            const isSelected = selectedTagFilter === item.tag;
            return (
              <TouchableOpacity
                key={item.tag}
                style={[styles.tagRow, isSelected && styles.tagRowActive]}
                onPress={() => onSelectTag(isSelected ? null : item.tag)}
                activeOpacity={0.7}
              >
                <View>
                  <Text style={[styles.tagName, isSelected && styles.tagNameActive]}>
                    {item.tag}
                  </Text>
                  <Text style={styles.tagCount}>{item.posts}</Text>
                </View>
                <Ionicons
                  name={isSelected ? 'close-circle' : 'trending-up'}
                  size={16}
                  color={isSelected ? Colors.cyanPrimary : Colors.textMuted}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Security & Platform Reassurance Box */}
      <View style={styles.securityBox}>
        <Ionicons name="lock-closed" size={14} color={Colors.cyanPrimary} />
        <Text style={styles.securityText}>
          KasiConnect Security: Passwords encrypted with salted hashing.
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161922',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#262D3D',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 20,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    marginLeft: 10,
  },
  card: {
    backgroundColor: '#12151D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#222837',
    padding: 16,
    marginBottom: 20,
  },
  cardHeader: {
    marginBottom: 14,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  creatorList: {
    gap: 12,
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
  tagList: {
    gap: 10,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  tagRowActive: {
    opacity: 0.8,
  },
  tagName: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  tagNameActive: {
    color: '#FFFFFF',
  },
  tagCount: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 1,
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
