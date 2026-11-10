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
  Alert,
  Switch,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile, AuthUser, Post } from '../types';
import { MlandeleButton } from './MlandeleButton';
import { AutocompleteDropdown } from './AutocompleteDropdown';
import { takePhotoWithCamera, pickImageFromGallery } from '../utils/mediaPicker';
import { VideoAttachment } from './VideoAttachment';

interface ProfileModalProps {
  visible: boolean;
  user: UserProfile | AuthUser | null;
  isCurrentUser: boolean;
  userPosts: Post[];
  onClose: () => void;
  onToggleFollow?: (userId: string) => void;
  onSendMessage?: (user: UserProfile | AuthUser) => void;
  isBlocked?: boolean;
  blockedProfiles?: UserProfile[];
  onBlockUser?: (userId: string, handle: string) => void;
  onUnblockUser?: (userId: string) => void;
  onUpdateProfile?: (updatedData: {
    handle?: string;
    handlePromptDismissed?: boolean;
    bio: string;
    kasi: string;
    country?: string;
    displayName?: string;
    avatarUri?: string;
    avatarFileName?: string;
    avatarMimeType?: string;
  }) => void | Promise<void>;
  onUpdateBio?: (newBio: string, newKasi: string) => void;
  onToggleMessageNotifications?: (enabled: boolean) => Promise<void>;
  onSignOut?: () => void;
  onDeleteAccount?: () => void;
  onOpenAbout?: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  visible,
  user,
  isCurrentUser,
  userPosts,
  onClose,
  onToggleFollow,
  onSendMessage,
  isBlocked,
  blockedProfiles = [],
  onBlockUser,
  onUnblockUser,
  onUpdateProfile,
  onUpdateBio,
  onToggleMessageNotifications,
  onSignOut,
  onDeleteAccount,
  onOpenAbout,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [bioInput, setBioInput] = useState(user?.bio || '');
  const [kasiInput, setKasiInput] = useState(user?.kasi || '');
  const [countryInput, setCountryInput] = useState(user?.country || 'South Africa');
  const [displayNameInput, setDisplayNameInput] = useState(user?.displayName || '');
  const [handleInput, setHandleInput] = useState('');
  const [suggestedHandleInput, setSuggestedHandleInput] = useState(() => {
    const suggested = (user?.displayName || '')
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    return suggested.length >= 3 ? suggested : 'kasivibe_user';
  });
  const [showAvatarOptions, setShowAvatarOptions] = useState(false);
  const [isUpdatingMessageNotifications, setIsUpdatingMessageNotifications] = useState(false);
  const [pendingMessageNotificationsEnabled, setPendingMessageNotificationsEnabled] =
    useState<boolean | null>(null);

  if (!user) return null;

  const isFollowing = 'isFollowing' in user ? !!user.isFollowing : false;
  const shouldSuggestHandle =
    isCurrentUser && !user.handle && !user.handlePromptDismissed;
  const profileHandleLabel = user.handle ? `@${user.handle}` : user.displayName;
  const followersCount = user.followersCount || 0;
  const followingCount = user.followingCount || 0;

  const handleSaveProfile = async () => {
    if (onUpdateProfile) {
      try {
        await onUpdateProfile({
          handle: handleInput.trim(),
          handlePromptDismissed: true,
          bio: bioInput.trim(),
          kasi: kasiInput.trim(),
          country: countryInput.trim(),
          displayName: displayNameInput.trim() || user.displayName,
        });
      } catch (error) {
        Alert.alert(
          'Could not update profile',
          error instanceof Error ? error.message : 'Please try again.'
        );
        return;
      }
    } else if (onUpdateBio) {
      onUpdateBio(bioInput.trim(), kasiInput.trim());
    }
    setIsEditing(false);
  };

  const handleToggleMessageNotifications = async (enabled: boolean) => {
    if (!onToggleMessageNotifications || isUpdatingMessageNotifications) return;
    setIsUpdatingMessageNotifications(true);
    setPendingMessageNotificationsEnabled(enabled);
    try {
      await onToggleMessageNotifications(enabled);
    } catch (error) {
      Alert.alert(
        'Could not update notification preference',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setPendingMessageNotificationsEnabled(null);
      setIsUpdatingMessageNotifications(false);
    }
  };

  const handleSaveSuggestedHandle = async () => {
    if (!onUpdateProfile) return;
    try {
      await onUpdateProfile({
        handle: suggestedHandleInput.trim(),
        handlePromptDismissed: true,
        bio: bioInput.trim(),
        kasi: kasiInput.trim(),
        country: countryInput.trim(),
        displayName: displayNameInput.trim() || user.displayName,
      });
    } catch (error) {
      Alert.alert(
        'Could not save handle',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  const handleDismissHandleSuggestion = async () => {
    if (!onUpdateProfile) return;
    try {
      await onUpdateProfile({
        handlePromptDismissed: true,
        bio: user.bio,
        kasi: user.kasi,
        country: user.country,
        displayName: user.displayName,
      });
    } catch (error) {
      Alert.alert(
        'Could not save your preference',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  const saveAvatar = async (uri: string, fileName?: string | null, mimeType?: string) => {
    if (!onUpdateProfile) return;
    try {
      await onUpdateProfile({
        bio: user.bio,
        kasi: user.kasi,
        country: user.country,
        avatarUri: uri,
        avatarFileName: fileName || undefined,
        avatarMimeType: mimeType,
      });
    } catch (error) {
      Alert.alert(
        'Could not update profile photo',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  };

  // Upload/Update avatar from Camera
  const handleUploadCamera = async () => {
    setShowAvatarOptions(false);
    const res = await takePhotoWithCamera();
    if (!res.cancelled && res.uri) {
      await saveAvatar(res.uri, res.fileName, res.mimeType);
    }
  };

  // Upload/Update avatar from Gallery
  const handleUploadGallery = async () => {
    setShowAvatarOptions(false);
    const res = await pickImageFromGallery(true);
    if (!res.cancelled && res.uri) {
      await saveAvatar(res.uri, res.fileName, res.mimeType);
    }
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
            {isCurrentUser && onOpenAbout && (
              <TouchableOpacity
                style={styles.aboutLink}
                onPress={onOpenAbout}
                accessibilityRole="button"
              >
                <Feather name="info" size={16} color={Colors.cyanPrimary} />
                <Text style={styles.aboutLinkText}>About KasiVibe</Text>
                <Feather name="chevron-right" size={16} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
            {/* Cover Banner */}
            <View style={styles.coverBanner}>
              <View style={styles.coverGradient} />
            </View>

            {/* Avatar & Action Row */}
            <View style={styles.avatarRow}>
              <View style={styles.avatarWrapper}>
                <View style={styles.avatarBorder}>
                  {user.avatarUrl ? (
                    <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Feather name="user" size={40} color={Colors.cyanPrimary} />
                    </View>
                  )}
                </View>

                {/* Camera / Upload Badge for Current User */}
                {isCurrentUser && (
                  <TouchableOpacity
                    style={styles.avatarUploadBadge}
                    onPress={() => setShowAvatarOptions(!showAvatarOptions)}
                    activeOpacity={0.8}
                    accessibilityLabel="Change profile picture"
                  >
                    <Feather name="camera" size={14} color="#000" />
                  </TouchableOpacity>
                )}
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
                          setKasiInput(user.kasi || '');
                          setCountryInput(user.country || 'South Africa');
                          setDisplayNameInput(user.displayName || '');
                          setHandleInput(user.handle || '');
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
                      <TouchableOpacity
                        style={styles.signOutBtn}
                        onPress={onSignOut}
                        accessibilityLabel="Sign out"
                      >
                        <Feather name="log-out" size={14} color="#FF4757" />
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <View style={styles.otherUserActions}>
                    {onSendMessage && !isBlocked && (
                      <TouchableOpacity
                        style={styles.messageButton}
                        onPress={() => onSendMessage(user)}
                        accessibilityRole="button"
                        accessibilityLabel={`Message ${profileHandleLabel}`}
                      >
                        <Ionicons name="mail-outline" size={17} color={Colors.cyanPrimary} />
                      </TouchableOpacity>
                    )}
                    {onToggleFollow && !isBlocked && (
                      <MlandeleButton
                        isFollowing={isFollowing}
                        onToggle={() => onToggleFollow(user.id)}
                        size="md"
                      />
                    )}
                    {isBlocked ? (
                      onUnblockUser && (
                        <TouchableOpacity
                          style={styles.unblockButton}
                          onPress={() => onUnblockUser(user.id)}
                          accessibilityRole="button"
                        >
                          <Feather name="slash" size={14} color={Colors.cyanPrimary} />
                          <Text style={styles.unblockButtonText}>Unblock</Text>
                        </TouchableOpacity>
                      )
                    ) : (
                      onBlockUser && (
                        <TouchableOpacity
                          style={styles.blockButton}
                          onPress={() => onBlockUser(user.id, user.handle || user.displayName)}
                          accessibilityRole="button"
                          accessibilityLabel={`Block ${profileHandleLabel}`}
                        >
                          <Feather name="slash" size={14} color="#FF6B6B" />
                          <Text style={styles.blockButtonText}>Block</Text>
                        </TouchableOpacity>
                      )
                    )}
                  </View>
                )}
              </View>
            </View>

            {/* Avatar Options Sheet Popup */}
            {showAvatarOptions && isCurrentUser && (
              <View style={styles.avatarOptionsBox}>
                <Text style={styles.avatarOptionsTitle}>Update Profile Picture</Text>
                <View style={styles.avatarOptionsRow}>
                  <TouchableOpacity
                    style={styles.avatarOptionBtn}
                    onPress={handleUploadCamera}
                  >
                    <Feather name="camera" size={16} color={Colors.cyanPrimary} />
                    <Text style={styles.avatarOptionText}>Take Photo</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.avatarOptionBtn}
                    onPress={handleUploadGallery}
                  >
                    <Feather name="image" size={16} color={Colors.cyanPrimary} />
                    <Text style={styles.avatarOptionText}>Upload from Gallery</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.avatarOptionBtn, styles.avatarCancelBtn]}
                    onPress={() => setShowAvatarOptions(false)}
                  >
                    <Feather name="x" size={14} color={Colors.textSecondary} />
                    <Text style={styles.avatarCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Profile Info */}
            <View style={styles.profileDetails}>
              {shouldSuggestHandle && !isEditing && (
                <View style={styles.handleSuggestion}>
                  <Text style={styles.handleSuggestionTitle}>Choose a handle (optional)</Text>
                  <Text style={styles.handleSuggestionText}>
                    You can use KasiVibe without one. Here is a suggestion you can change:
                  </Text>
                  <TextInput
                    style={styles.editInput}
                    value={suggestedHandleInput}
                    onChangeText={setSuggestedHandleInput}
                    placeholder="Your handle"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="none"
                    maxLength={30}
                    accessibilityLabel="Suggested handle"
                  />
                  <Text style={styles.handleSuggestionInstructions}>
                    Use 3–30 characters: lowercase letters, numbers, and underscores only. No
                    spaces or symbols. Handles must be unique.
                  </Text>
                  <View style={styles.handleSuggestionActions}>
                    <TouchableOpacity
                      style={styles.handleSuggestionSave}
                      onPress={handleSaveSuggestedHandle}
                      accessibilityRole="button"
                    >
                      <Text style={styles.handleSuggestionSaveText}>Save handle</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.handleSuggestionSkip}
                      onPress={handleDismissHandleSuggestion}
                      accessibilityRole="button"
                    >
                      <Text style={styles.handleSuggestionSkipText}>Not now</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
              {isEditing ? (
                <View style={styles.editForm}>
                  <Text style={styles.editLabel}>Display Name</Text>
                  <TextInput
                    style={styles.editInput}
                    value={displayNameInput}
                    onChangeText={setDisplayNameInput}
                    placeholder="Your Name"
                    placeholderTextColor={Colors.textMuted}
                  />

                  <Text style={styles.editLabel}>Handle (optional)</Text>
                  <TextInput
                    style={styles.editInput}
                    value={handleInput}
                    onChangeText={setHandleInput}
                    placeholder="3–30 lowercase letters, numbers, or underscores"
                    placeholderTextColor={Colors.textMuted}
                    autoCapitalize="none"
                    maxLength={30}
                    accessibilityLabel="Handle"
                  />
                  <Text style={styles.handleSuggestionInstructions}>
                    Use 3–30 characters: lowercase letters, numbers, and underscores only. Handles
                    must be unique. Leave blank to use KasiVibe without a handle.
                  </Text>

                  {/* Country Autocomplete Dropdown */}
                  <AutocompleteDropdown
                    label="Country"
                    value={countryInput}
                    placeholder="Search country (e.g. Sou -> South Africa)..."
                    onChangeText={setCountryInput}
                    onSelectCountry={(c) => setCountryInput(c.name)}
                  />

                  <Text style={styles.editLabel}>Township / City (Location)</Text>
                  <TextInput
                    style={styles.editInput}
                    value={kasiInput}
                    onChangeText={setKasiInput}
                    placeholder="Enter your township or city"
                    placeholderTextColor={Colors.textMuted}
                  />

                  <Text style={styles.editLabel}>Bio</Text>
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
                <>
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

                  <Text style={styles.handle}>
                    {user.handle ? `@${user.handle}` : 'Using KasiVibe without a handle'}
                  </Text>

                  {/* Location Badge */}
                  <View style={styles.kasiBadge}>
                    <Ionicons name="location-sharp" size={13} color={Colors.accentGold} />
                    <Text style={styles.kasiBadgeText}>
                      {user.kasi}
                      {user.country ? `, ${user.country}` : ', South Africa'}
                    </Text>
                  </View>

                  {!!user.bio && <Text style={styles.bioText}>{user.bio}</Text>}
                </>
              )}

              {isCurrentUser && onToggleMessageNotifications && (
                <View style={styles.messageNotificationsSection}>
                  <View style={styles.messageNotificationsCopy}>
                    <Text style={styles.messageNotificationsTitle}>Private message alerts</Text>
                    <Text style={styles.messageNotificationsDescription}>
                      Get a sound notification, including when you are signed out of KasiVibe.
                    </Text>
                  </View>
                  <Switch
                    value={
                      pendingMessageNotificationsEnabled ?? user.messageNotificationsEnabled
                    }
                    onValueChange={handleToggleMessageNotifications}
                    disabled={isUpdatingMessageNotifications}
                    trackColor={{ false: '#41434A', true: Colors.cyanPrimary }}
                    thumbColor="#FFFFFF"
                    accessibilityLabel="Enable private message notifications"
                  />
                </View>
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

              {isCurrentUser && (
                <View style={styles.blockedAccountsSection}>
                  <Text style={styles.postsHeading}>Blocked accounts</Text>
                  {blockedProfiles.length === 0 ? (
                    <Text style={styles.emptyBlockedText}>You have not blocked anyone.</Text>
                  ) : (
                    blockedProfiles.map((blockedProfile) => (
                      <View key={blockedProfile.id} style={styles.blockedAccountRow}>
                        <View style={styles.blockedAccountDetails}>
                          <Text style={styles.blockedAccountName} numberOfLines={1}>
                            {blockedProfile.displayName}
                          </Text>
                          {!!blockedProfile.handle && (
                            <Text style={styles.blockedAccountHandle}>
                              {blockedProfile.handle
                                ? `@${blockedProfile.handle}`
                                : blockedProfile.displayName}
                            </Text>
                          )}
                        </View>
                        {onUnblockUser && (
                          <TouchableOpacity
                            style={styles.unblockButton}
                            onPress={() => onUnblockUser(blockedProfile.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Unblock @${blockedProfile.handle}`}
                          >
                            <Text style={styles.unblockButtonText}>Unblock</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* Danger Zone — Account Deletion */}
              {isCurrentUser && onDeleteAccount && (
                <View style={styles.dangerZone}>
                  <View style={styles.dangerZoneHeader}>
                    <Feather name="alert-triangle" size={14} color="#FF4757" />
                    <Text style={styles.dangerZoneTitle}>Danger Zone</Text>
                  </View>
                  <Text style={styles.dangerZoneBody}>
                    Permanently deletes your account, profile, posts, and all associated data. This
                    action cannot be undone.
                  </Text>
                  <TouchableOpacity
                    style={styles.deleteAccountBtn}
                    onPress={onDeleteAccount}
                    accessibilityRole="button"
                    accessibilityLabel="Delete my account"
                  >
                    <Feather name="trash-2" size={14} color="#FF4757" style={{ marginRight: 8 }} />
                    <Text style={styles.deleteAccountBtnText}>Delete My Account</Text>
                  </TouchableOpacity>
                </View>
              )}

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
                      {post.mediaUrl ? (
                        post.mediaType === 'video' ? (
                          <VideoAttachment uri={post.mediaUrl} style={styles.snippetImage} />
                        ) : (
                          <Image source={{ uri: post.mediaUrl }} style={styles.snippetImage} />
                        )
                      ) : (
                        <View style={styles.snippetNoImage}>
                          <Ionicons name="document-text-outline" size={24} color={Colors.cyanPrimary} />
                        </View>
                      )}
                      <View style={styles.snippetInfo}>
                        <Text style={styles.snippetContent} numberOfLines={2}>
                          {post.content}
                        </Text>
                        {!!post.linkUrl && (
                          <Text style={styles.snippetLink} numberOfLines={1}>
                            🔗 {post.linkUrl}
                          </Text>
                        )}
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
    flexDirection: 'column',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E232F',
    backgroundColor: '#0D0F14',
  },
  topBarTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#1C202B',
  },
  scroll: {
    flex: 1,
  },
  aboutLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1E232F',
    backgroundColor: '#0D0F14',
  },
  aboutLinkText: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  coverBanner: {
    width: '100%',
    height: 110,
    backgroundColor: '#191E2B',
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
    marginTop: -40,
    marginBottom: 8,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarBorder: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 3,
    borderColor: Colors.cyanPrimary,
    backgroundColor: '#111319',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cardBackground,
  },
  avatarUploadBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: Colors.cyanPrimary,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#111319',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  avatarOptionsBox: {
    backgroundColor: '#161B26',
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
  },
  avatarOptionsTitle: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  avatarOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  avatarOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.35)',
    gap: 6,
  },
  avatarOptionText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  avatarCancelBtn: {
    backgroundColor: '#202533',
    borderColor: '#30384C',
  },
  avatarCancelText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currentUserActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  otherUserActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  messageButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.4)',
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
  },
  blockButton: {
    minHeight: 36,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 71, 87, 0.6)',
    backgroundColor: 'rgba(255, 71, 87, 0.12)',
  },
  blockButtonText: {
    color: '#FF6B6B',
    fontSize: 12,
    fontWeight: '700',
  },
  unblockButton: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.4)',
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
  },
  unblockButtonText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  editBtnText: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  signOutBtn: {
    backgroundColor: 'rgba(255, 71, 87, 0.12)',
    borderWidth: 1,
    borderColor: '#FF4757',
    padding: 8,
    borderRadius: 20,
  },
  profileDetails: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  messageNotificationsSection: {
    marginTop: 18,
    marginBottom: 18,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.cardBackground,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  messageNotificationsCopy: {
    flex: 1,
    gap: 4,
  },
  messageNotificationsTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  messageNotificationsDescription: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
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
    backgroundColor: '#181C26',
    borderWidth: 1,
    borderColor: '#262D3D',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 8,
    marginBottom: 10,
    gap: 4,
  },
  kasiBadgeText: {
    color: Colors.accentGold,
    fontSize: 11,
    fontWeight: '700',
  },
  bioText: {
    color: '#E0E3EA',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  editForm: {
    marginTop: 8,
    marginBottom: 14,
  },
  handleSuggestion: {
    marginBottom: 16,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2B3244',
    backgroundColor: '#151923',
    gap: 8,
  },
  handleSuggestionTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  handleSuggestionText: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  handleSuggestionInstructions: {
    color: Colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  handleSuggestionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  handleSuggestionSave: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: Colors.cyanPrimary,
  },
  handleSuggestionSaveText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
  },
  handleSuggestionSkip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  handleSuggestionSkipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  editLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
    textTransform: 'uppercase',
  },
  editInput: {
    backgroundColor: '#191D27',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2B3244',
    color: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  editTextArea: {
    height: 70,
    textAlignVertical: 'top',
  },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: '#151923',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#242A38',
    paddingVertical: 12,
    marginBottom: 18,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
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
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#262C3A',
  },
  postsSection: {
    marginTop: 6,
  },
  blockedAccountsSection: {
    marginBottom: 14,
    gap: 8,
  },
  emptyBlockedText: {
    color: Colors.textMuted,
    fontSize: 12,
  },
  blockedAccountRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#242A37',
    backgroundColor: '#161A24',
  },
  blockedAccountDetails: {
    flex: 1,
    gap: 2,
  },
  blockedAccountName: {
    color: Colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  blockedAccountHandle: {
    color: Colors.textSecondary,
    fontSize: 11,
  },
  postsHeading: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  emptyPosts: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#141822',
    borderRadius: 10,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  postSnippet: {
    flexDirection: 'row',
    backgroundColor: '#161A24',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#242A37',
    padding: 10,
    marginBottom: 10,
  },
  snippetImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: 10,
  },
  snippetNoImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#1E2433',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  snippetInfo: {
    flex: 1,
    justifyContent: 'space-between',
  },
  snippetContent: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '500',
  },
  snippetLink: {
    color: Colors.cyanPrimary,
    fontSize: 11,
    marginTop: 2,
  },
  snippetStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  snippetTime: {
    color: Colors.textMuted,
    fontSize: 11,
  },
  snippetReactions: {
    color: Colors.accentGold,
    fontSize: 11,
    fontWeight: '600',
  },
  dangerZone: {
    marginTop: 24,
    marginBottom: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 71, 87, 0.4)',
    backgroundColor: 'rgba(255, 71, 87, 0.06)',
  },
  dangerZoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  dangerZoneTitle: {
    color: '#FF4757',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  dangerZoneBody: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
  },
  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 71, 87, 0.14)',
    borderWidth: 1,
    borderColor: '#FF4757',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  deleteAccountBtnText: {
    color: '#FF4757',
    fontSize: 13,
    fontWeight: '800',
  },
});
