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
}

export const DesktopWidgets: React.FC<DesktopWidgetsProps> = ({
  suggestedUsers,
  onToggleFollow,
  onOpenUserProfile,
  selectedTagFilter,
  onSelectTag,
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
          placeholder="Search..."
          placeholderTextColor={Colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      {/* Suggested Profiles to Follow */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Suggested Profiles</Text>
          <Text style={styles.cardSubtitle}>Suggested for you</Text>
        </View>

        <View style={styles.creatorList}>
          {suggestedUsers.map((creator) => (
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
                    📍 {creator.kasi}
                  </Text>
                </View>
              </TouchableOpacity>

              <MlandeleButton
                isFollowing={!!creator.isFollowing}
                onToggle={() => onToggleFollow(creator.id)}
                size="sm"
              />
            </View>
          ))}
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
          KasiConnect Security: Passwords are protected using modern salted hashing. No plain text storage.
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 310,
    height: '100%',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: '#0F1117',
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161923',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#252B3A',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    color: '#FFF',
    fontSize: 13,
    marginLeft: 8,
  },
  card: {
    backgroundColor: '#141721',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#232938',
    padding: 14,
  },
  cardHeader: {
    marginBottom: 12,
  },
  cardTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  cardSubtitle: {
    color: Colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  creatorList: {
    gap: 12,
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
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#202636',
  },
  creatorText: {
    marginLeft: 9,
    flex: 1,
  },
  creatorName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  creatorKasi: {
    color: Colors.accentGold,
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
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  tagRowActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
  },
  tagName: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  tagNameActive: {
    color: '#FFF',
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
    fontSize: 10.5,
    lineHeight: 14,
    flex: 1,
  },
});
