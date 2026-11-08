import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { KasiLogo } from './KasiLogo';
import { SearchBar } from './SearchBar';
import { UserProfile } from '../types';

interface HeaderProps {
  unreadMessagesCount: number;
  onOpenCreatePost: () => void;
  onOpenMessages: () => void;
  activeTab: 'HOME' | 'TRENDING' | 'EXPLORE';
  onSelectTab: (tab: 'HOME' | 'TRENDING' | 'EXPLORE') => void;
  onOpenProfile?: () => void;
  onOpenAdminDashboard?: () => void;
  hideSearch?: boolean;
  currentUserAvatar?: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  profiles: UserProfile[];
  currentUserId?: string;
  onOpenUserProfile: (profile: UserProfile) => void;
}

export const Header: React.FC<HeaderProps> = ({
  unreadMessagesCount,
  onOpenCreatePost,
  onOpenMessages,
  activeTab,
  onSelectTab,
  onOpenProfile,
  onOpenAdminDashboard,
  hideSearch = false,
  currentUserAvatar,
  searchQuery,
  onSearchChange,
  profiles,
  currentUserId,
  onOpenUserProfile,
}) => {
  return (
    <View style={styles.container}>
      {/* Top Action Row */}
      <View style={styles.topRow}>
        {/* Left: User Profile Avatar or Plus Button */}
        <View style={styles.leftActionGroup}>
          <TouchableOpacity
            style={styles.addButton}
            onPress={onOpenCreatePost}
            activeOpacity={0.8}
            accessibilityLabel="Create Post"
          >
            <Feather name="plus" size={22} color={Colors.buttonTextDark} />
          </TouchableOpacity>

          {onOpenProfile && (
            <TouchableOpacity
              style={styles.profileAvatarButton}
              onPress={onOpenProfile}
              activeOpacity={0.8}
            >
              {currentUserAvatar ? (
                <Image source={{ uri: currentUserAvatar }} style={styles.avatarImg} />
              ) : (
                <Feather name="user" size={18} color={Colors.cyanPrimary} />
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Center KasiVibe Logo */}
        <View style={styles.logoWrapper}>
          <KasiLogo />
        </View>

        <View style={styles.rightActionGroup}>
          {onOpenAdminDashboard && (
            <TouchableOpacity
              style={styles.adminButton}
              onPress={onOpenAdminDashboard}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Admin dashboard"
            >
              <Feather name="bar-chart-2" size={20} color={Colors.cyanPrimary} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.messagesButton}
            onPress={onOpenMessages}
            activeOpacity={0.7}
            accessibilityLabel="Mail"
          >
            <View style={styles.paperPlaneContainer}>
              <Ionicons
                name="paper-plane-sharp"
                size={22}
                color={Colors.cyanPrimary}
                style={styles.planeIcon}
              />
              {unreadMessagesCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {/* Navigation Sub-header / Tabs */}
      <View style={styles.tabContainer}>
        {(['HOME', 'TRENDING', 'EXPLORE'] as const).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={styles.tabItem}
              onPress={() => onSelectTab(tab)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, isActive && styles.activeTabText]}>
                {tab}
              </Text>
              {isActive && <View style={styles.tabIndicator} />}
            </TouchableOpacity>
          );
        })}
      </View>

      {!hideSearch && (
        <SearchBar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          profiles={profiles}
          currentUserId={currentUserId}
          onOpenProfile={onOpenUserProfile}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background,
    paddingTop: 8,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    zIndex: 20,
    elevation: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 48,
  },
  leftActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rightActionGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  adminButton: {
    alignItems: 'center',
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 9,
    backgroundColor: Colors.accentGold,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accentGold,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  profileAvatarButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.cyanPrimary,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E232F',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  logoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paperPlaneContainer: {
    position: 'relative',
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planeIcon: {
    transform: [{ rotate: '-15deg' }],
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: Colors.cyanPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.background,
  },
  badgeText: {
    color: Colors.badgeText,
    fontSize: 10,
    fontWeight: '900',
  },
  tabContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    gap: 16,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tabText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  activeTabText: {
    color: Colors.cyanPrimary,
  },
  tabIndicator: {
    width: 28,
    height: 2.5,
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 2,
    marginTop: 4,
  },
});
