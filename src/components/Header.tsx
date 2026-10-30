import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { KasiLogo } from './KasiLogo';

interface HeaderProps {
  unreadMessagesCount: number;
  onOpenCreatePost: () => void;
  onOpenMessages: () => void;
  activeTab: 'HOME' | 'TRENDING' | 'EXPLORE';
  onSelectTab: (tab: 'HOME' | 'TRENDING' | 'EXPLORE') => void;
}

export const Header: React.FC<HeaderProps> = ({
  unreadMessagesCount,
  onOpenCreatePost,
  onOpenMessages,
  activeTab,
  onSelectTab,
}) => {
  return (
    <View style={styles.container}>
      {/* Top Action Row */}
      <View style={styles.topRow}>
        {/* Yellow/Gold Plus Button */}
        <TouchableOpacity
          style={styles.addButton}
          onPress={onOpenCreatePost}
          activeOpacity={0.8}
          accessibilityLabel="Create Post"
        >
          <Feather name="plus" size={24} color={Colors.buttonTextDark} />
        </TouchableOpacity>

        {/* Center KasiConnect Logo */}
        <View style={styles.logoWrapper}>
          <KasiLogo />
        </View>

        {/* Right Messages/Paper-plane Button with Badge */}
        <TouchableOpacity
          style={styles.messagesButton}
          onPress={onOpenMessages}
          activeOpacity={0.7}
          accessibilityLabel="Messages"
        >
          <View style={styles.paperPlaneContainer}>
            <Ionicons
              name="paper-plane-sharp"
              size={24}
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

      {/* Navigation Sub-header / Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => onSelectTab('HOME')}
          activeOpacity={0.8}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'HOME' && styles.activeTabText,
            ]}
          >
            HOME
          </Text>
          {activeTab === 'HOME' && <View style={styles.tabIndicator} />}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.background,
    paddingTop: 10,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 52,
  },
  addButton: {
    width: 38,
    height: 38,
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
  logoWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paperPlaneContainer: {
    position: 'relative',
    width: 34,
    height: 34,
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
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    paddingBottom: 4,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 4,
  },
  tabText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  activeTabText: {
    color: Colors.cyanPrimary,
  },
  tabIndicator: {
    width: 36,
    height: 2.5,
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 2,
    marginTop: 3,
  },
});
