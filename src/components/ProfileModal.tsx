import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile, AuthUser, Post } from '../types';
import { MlandeleButton } from './MlandeleButton';

interface ProfileModalProps {
  visible: boolean;
  user: UserProfile | AuthUser | null;
  isCurrentUser: boolean;
  userPosts: Post[];
  onClose: () => void;
  onToggleFollow?: (userId: string) => void;
  onUpdateBio?: (newBio: string, newKasi: string) => void;
  onSignOut?: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  visible,
  user,
  isCurrentUser,
  userPosts,
  onClose,
  onToggleFollow,
  onUpdateBio,
  onSignOut,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [bioInput, setBioInput] = useState(user?.bio || '');
  const [kasiInput, setKasiInput] = useState(user?.kasi || 'Soweto');

  if (!user) return null;

  const isFollowing = 'isFollowing' in user ? !!user.isFollowing : false;
  const followersCount = user.followersCount || 0;
  const followingCount = user.followingCount || 0;

  const handleSaveProfile = () => {
    if (onUpdateBio) {
      onUpdateBio(bioInput, kasiInput);
    }
    setIsEditing(false);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header Bar */}
          <View style={styles.topBar}>
            <Text style={styles.topBarTitle}>Profile</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            style={styles.scroll}
          >
            {/* Cover Banner */}
            <View style={styles.coverBanner}>
              <View style={styles.coverGradient} />
            </View>

            {/* Avatar & Action Row */}
            <View style={styles.avatarRow}>
              <View style={styles.avatarBorder}>
                <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
              </View>

              <View style={styles.actionButtons}>
                {isCurrentUser ? (
                  <View style={styles.currentUserActions}>
                    <TouchableOpacity
                      style={styles.editBtn}
                      onPress={() => {
                        if (isEditing) {
                          handleSaveProfile();
                        } else {
                          setBioInput(user.bio || '');
                          setKasiInput(user.kasi || 'Soweto');
                          setIsEditing(true);
                        }
                      }}
                    >
                      <Feather
                        name={isEditing ? 'check' : 'edit-2'}
                        size={14}
                        color={Colors.cyanPrimary}
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.editBtnText}>
                        {isEditing ? 'Save' : 'Edit Profile'}
                      </Text>
                    </TouchableOpacity>

                    {onSignOut && (
                      <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
                        <Feather name="log-out" size={14} color="#FF4757" />
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  onToggleFollow && (
                    <MlandeleButton
                      isFollowing={isFollowing}
                      onToggle={() => onToggleFollow(user.id)}
                      size="md"
                    />
                  )
                )}
              </View>
            </View>

            {/* Profile Info */}
            <View style={styles.profileDetails}>
              <View style={styles.nameRow}>
                <Text style={styles.displayName}>{user.displayName}</Text>
                {'isVerified' in user && user.isVerified && (
                  <MaterialCommunityIcons
                    name="check-decagram"
                    size={18}
                    color={Colors.cyanPrimary}
                    style={{ marginLeft: 6 }}
                  />
                )}
              </View>

              <Text style={styles.handle}>@{user.handle}</Text>

              {/* Kasi Badge */}
              <View style={styles.kasiBadge}>
                <Ionicons name="location-sharp" size={13} color={Colors.accentGold} />
                <Text style={styles.kasiBadgeText}>
                  {isEditing ? 'Editing location' : `${user.kasi}, South Africa`}
                </Text>
              </View>

              {/* Bio */}
              {isEditing ? (
                <View style={styles.editForm}>
                  <Text style={styles.editLabel}>Township / Location:</Text>
                  <TextInput
                    style={styles.editInput}
                    value={kasiInput}
                    onChangeText={setKasiInput}
                    placeholder="e.g. Soweto, Langa, Tembisa"
                    placeholderTextColor={Colors.textMuted}
                  />

                  <Text style={styles.editLabel}>Bio:</Text>
                  <TextInput
                    style={[styles.editInput, styles.editTextArea]}
                    value={bioInput}
                    onChangeText={setBioInput}
                    multiline
                    placeholder="Tell your community what you do..."
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              ) : (
                <Text style={styles.bioText}>{user.bio || 'Proud member of KasiConnect 🇿🇦'}</Text>
              )}

              {/* Follower Stats */}
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{followersCount.toLocaleString()}</Text>
                  <Text style={styles.statLabel}>Followers</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{followingCount.toLocaleString()}</Text>
                  <Text style={styles.statLabel}>Following</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statNumber}>{userPosts.length}</Text>
                  <Text style={styles.statLabel}>Posts</Text>
                </View>
              </View>

              {/* Posts Section */}
              <View style={styles.postsSection}>
                <Text style={styles.postsHeading}>Recent Posts</Text>
                {userPosts.length === 0 ? (
                  <View style={styles.emptyPosts}>
                    <Text style={styles.emptyText}>No posts yet from this creator.</Text>
                  </View>
                ) : (
                  userPosts.map((post) => (
                    <View key={post.id} style={styles.postSnippet}>
                      <Image source={{ uri: post.mediaUrl }} style={styles.snippetImage} />
                      <View style={styles.snippetInfo}>
                        <Text style={styles.snippetContent} numberOfLines={2}>
                          {post.content}
                        </Text>
                        <View style={styles.snippetStats}>
                          <Text style={styles.snippetTime}>{post.timeAgo}</Text>
                          <Text style={styles.snippetReactions}>
                            ⚡ {post.sharpCount} Sharp • 🔥 {post.bozaCount} Boza
                          </Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '92%',
    backgroundColor: '#111319',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#242A37',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: '#141721',
  },
  topBarTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#1E232F',
  },
  scroll: {
    flex: 1,
  },
  coverBanner: {
    height: 110,
    backgroundColor: '#005461',
    position: 'relative',
  },
  coverGradient: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
  },
  avatarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    marginTop: -42,
    marginBottom: 8,
  },
  avatarBorder: {
    width: 84,
    height: 84,
    borderRadius: 42,
    padding: 3,
    backgroundColor: Colors.cyanPrimary,
    shadowColor: Colors.cyanPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 40,
    backgroundColor: '#1E232F',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  currentUserActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
  },
  editBtnText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  signOutBtn: {
    padding: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 71, 87, 0.4)',
    backgroundColor: 'rgba(255, 71, 87, 0.1)',
  },
  profileDetails: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  displayName: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '800',
  },
  handle: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  kasiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(229, 169, 60, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 169, 60, 0.3)',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginTop: 8,
  },
  kasiBadgeText: {
    color: Colors.accentGold,
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  bioText: {
    color: '#D8DEE9',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  editForm: {
    marginTop: 12,
    backgroundColor: '#181C26',
    padding: 12,
    borderRadius: 10,
  },
  editLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  editInput: {
    backgroundColor: '#12141C',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#293040',
    color: '#FFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    marginBottom: 8,
  },
  editTextArea: {
    height: 60,
    textAlignVertical: 'top',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#161922',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  statLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  postsSection: {
    marginTop: 20,
  },
  postsHeading: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyPosts: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  postSnippet: {
    flexDirection: 'row',
    backgroundColor: '#161923',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#252B39',
    padding: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  snippetImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#202532',
  },
  snippetInfo: {
    flex: 1,
    marginLeft: 10,
  },
  snippetContent: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 17,
  },
  snippetStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  snippetTime: {
    color: Colors.textMuted,
    fontSize: 10,
  },
  snippetReactions: {
    color: Colors.cyanPrimary,
    fontSize: 10,
    fontWeight: '600',
  },
});
