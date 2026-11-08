import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { KasiLogo } from './KasiLogo';
import { AuthUser } from '../types';

interface DesktopSidebarProps {
  activeTab: 'HOME' | 'TRENDING' | 'EXPLORE';
  isAdminDashboard: boolean;
  onSelectTab: (tab: 'HOME' | 'TRENDING' | 'EXPLORE') => void;
  onOpenAdminDashboard: () => void;
  unreadMessagesCount: number;
  onOpenMessages: () => void;
  onOpenCreatePost: () => void;
  currentUser: AuthUser | null;
  onOpenProfile: () => void;
  onOpenAbout: () => void;
  onOpenAuth: () => void;
}

export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  isAdminDashboard,
  onSelectTab,
  onOpenAdminDashboard,
  unreadMessagesCount,
  onOpenMessages,
  onOpenCreatePost,
  currentUser,
  onOpenProfile,
  onOpenAbout,
  onOpenAuth,
}) => {
  return (
    <View style={styles.container}>
      {/* Brand Logo Header */}
      <View style={styles.logoRow}>
        <KasiLogo />
      </View>

      {/* Main Navigation Items */}
      <View style={styles.navMenu}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'HOME' && styles.navItemActive]}
          onPress={() => onSelectTab('HOME')}
          activeOpacity={0.7}
        >
          <View style={styles.navIcon}>
            <Ionicons
              name={activeTab === 'HOME' ? 'home' : 'home-outline'}
              size={22}
              color={activeTab === 'HOME' ? Colors.cyanPrimary : Colors.textSecondary}
            />
          </View>
          <Text style={[styles.navText, activeTab === 'HOME' && styles.navTextActive]}>
            Home
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'TRENDING' && styles.navItemActive]}
          onPress={() => onSelectTab('TRENDING')}
          activeOpacity={0.7}
        >
          <View style={styles.navIcon}>
            <Ionicons
              name={activeTab === 'TRENDING' ? 'flame' : 'flame-outline'}
              size={22}
              color={activeTab === 'TRENDING' ? Colors.cyanPrimary : Colors.textSecondary}
            />
          </View>
          <Text style={[styles.navText, activeTab === 'TRENDING' && styles.navTextActive]}>
            Trending
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'EXPLORE' && styles.navItemActive]}
          onPress={() => onSelectTab('EXPLORE')}
          activeOpacity={0.7}
        >
          <View style={styles.navIcon}>
            <Ionicons
              name={activeTab === 'EXPLORE' ? 'compass' : 'compass-outline'}
              size={22}
              color={activeTab === 'EXPLORE' ? Colors.cyanPrimary : Colors.textSecondary}
            />
          </View>
          <Text style={[styles.navText, activeTab === 'EXPLORE' && styles.navTextActive]}>
            Explore
          </Text>
        </TouchableOpacity>

        {currentUser?.isAdmin && (
          <TouchableOpacity
            style={[styles.navItem, isAdminDashboard && styles.navItemActive]}
            onPress={onOpenAdminDashboard}
            activeOpacity={0.7}
            accessibilityRole="button"
          >
            <View style={styles.navIcon}>
              <Feather
                name="bar-chart-2"
                size={20}
                color={isAdminDashboard ? Colors.cyanPrimary : Colors.textSecondary}
              />
            </View>
            <Text style={[styles.navText, isAdminDashboard && styles.navTextActive]}>
              Admin dashboard
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.navItem}
          onPress={onOpenMessages}
          activeOpacity={0.7}
        >
          <View style={[styles.navIcon, styles.iconWithBadge]}>
            <Ionicons name="mail-outline" size={22} color={Colors.textSecondary} />
            {unreadMessagesCount > 0 && (
              <View style={styles.miniBadge}>
                <Text style={styles.miniBadgeText}>
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.navText}>Mail</Text>
        </TouchableOpacity>

        {currentUser && (
          <>
            <TouchableOpacity
              style={styles.navItem}
              onPress={onOpenProfile}
              activeOpacity={0.7}
            >
              <View style={styles.navIcon}>
                <Feather name="user" size={22} color={Colors.textSecondary} />
              </View>
              <Text style={styles.navText}>Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navItem}
              onPress={onOpenAbout}
              activeOpacity={0.7}
            >
              <View style={styles.navIcon}>
                <Feather name="info" size={22} color={Colors.textSecondary} />
              </View>
              <Text style={styles.navText}>About</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Create Post Action Button */}
      <TouchableOpacity
        style={styles.createPostButton}
        onPress={onOpenCreatePost}
        activeOpacity={0.8}
      >
        <Feather name="plus-circle" size={18} color="#000" style={{ marginRight: 8 }} />
        <Text style={styles.createPostText}>Post</Text>
      </TouchableOpacity>

      {/* Bottom User Area */}
      <View style={styles.userSection}>
        {currentUser ? (
          <TouchableOpacity
            style={styles.userProfileCard}
            onPress={onOpenProfile}
            activeOpacity={0.8}
          >
            <Image source={{ uri: currentUser.avatarUrl }} style={styles.userAvatar} />
            <View style={styles.userInfo}>
              <Text style={styles.userName} numberOfLines={1}>
                {currentUser.displayName}
              </Text>
              <Text style={styles.userKasi} numberOfLines={1}>
                📍 {currentUser.kasi}
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.authButton}
            onPress={onOpenAuth}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="account-key-outline" size={18} color={Colors.cyanPrimary} />
            <Text style={styles.authButtonText}>Sign Up / Sign In</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 250,
    height: '100%',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'space-between',
    backgroundColor: '#0F1117',
  },
  logoRow: {
    paddingLeft: 6,
    marginBottom: 20,
  },
  navMenu: {
    flex: 1,
    gap: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  navItemActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
  },
  navIcon: {
    width: 22,
    alignItems: 'center',
  },
  navText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 14,
  },
  navTextActive: {
    color: Colors.cyanPrimary,
    fontWeight: '800',
  },
  iconWithBadge: {
    position: 'relative',
  },
  miniBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  miniBadgeText: {
    color: '#000',
    fontSize: 9,
    fontWeight: '900',
  },
  createPostButton: {
    backgroundColor: Colors.accentGold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 20,
    shadowColor: Colors.accentGold,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  createPostText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '800',
  },
  userSection: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 14,
  },
  userProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#161922',
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: Colors.cyanPrimary,
  },
  userInfo: {
    flex: 1,
    marginLeft: 10,
  },
  userName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  userKasi: {
    color: Colors.accentGold,
    fontSize: 11,
    marginTop: 2,
  },
  authButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
    gap: 8,
  },
  authButtonText: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
