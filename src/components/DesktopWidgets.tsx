import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile } from '../types';
import { MlandeleButton } from './MlandeleButton';
import { SearchBar } from './SearchBar';

interface DesktopWidgetsProps {
  suggestedUsers: UserProfile[];
  onToggleFollow: (userId: string) => void;
  onOpenUserProfile: (user: UserProfile) => void;
  searchQuery?: string;
  onSearchChange: (query: string) => void;
}

export const DesktopWidgets: React.FC<DesktopWidgetsProps> = ({
  suggestedUsers,
  onToggleFollow,
  onOpenUserProfile,
  searchQuery = '',
  onSearchChange,
}) => {
  return (
    <View style={styles.container}>
      {/* Search Input */}
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        containerStyle={styles.searchBar}
      />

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
