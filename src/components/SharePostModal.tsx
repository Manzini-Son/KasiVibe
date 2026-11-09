import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { AuthUser, GroupSharePreview, Post, ShareGroup } from '../types';
import { Colors } from '../theme/colors';
import {
  addShareGroupMember,
  createShareGroup,
  loadGroupShares,
  loadShareGroups,
} from '../services/auth';
import { VideoAttachment } from './VideoAttachment';

export type ShareDestination = 'wall' | 'group' | 'email';

interface SharePostModalProps {
  visible: boolean;
  destination: ShareDestination;
  post: Post | null;
  currentUser: AuthUser | null;
  onClose: () => void;
  onShareToWall: (post: Post) => Promise<void>;
  onShareToGroup: (post: Post, groupId: string) => Promise<void>;
  onSendEmail: (post: Post, recipient: string) => Promise<void>;
}

export const SharePostModal: React.FC<SharePostModalProps> = ({
  visible,
  destination,
  post,
  currentUser,
  onClose,
  onShareToWall,
  onShareToGroup,
  onSendEmail,
}) => {
  const [groups, setGroups] = useState<ShareGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [groupSharesById, setGroupSharesById] = useState<
    Record<string, GroupSharePreview[]>
  >({});
  const [groupName, setGroupName] = useState('');
  const [memberHandle, setMemberHandle] = useState('');
  const [recipient, setRecipient] = useState(currentUser?.email || '');
  const [isLoading, setIsLoading] = useState(destination === 'group');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const selectedGroup = useMemo(
    () => groups.find((group) => group.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );
  const groupShares = groupSharesById[selectedGroupId] || [];

  useEffect(() => {
    if (!visible || !currentUser || destination !== 'group') return;
    let isCurrent = true;
    void loadShareGroups(currentUser.id)
      .then((loadedGroups) => {
        if (!isCurrent) return;
        setGroups(loadedGroups);
        setSelectedGroupId((current) =>
          loadedGroups.some((group) => group.id === current)
            ? current
            : loadedGroups[0]?.id || ''
        );
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load groups.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [visible, destination, currentUser]);

  useEffect(() => {
    if (!visible || !selectedGroupId || destination !== 'group') {
      return;
    }
    let isCurrent = true;
    void loadGroupShares(selectedGroupId)
      .then((shares) => {
        if (isCurrent) {
          setGroupSharesById((previous) => ({
            ...previous,
            [selectedGroupId]: shares,
          }));
        }
      })
      .catch((loadError: unknown) => {
        if (isCurrent) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load group shares.');
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [visible, selectedGroupId, destination]);

  const runAction = async (action: () => Promise<void>, closeAfter = false) => {
    setError('');
    setIsBusy(true);
    try {
      await action();
      if (closeAfter) onClose();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not share this post.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateGroup = async () => {
    const name = groupName.trim();
    if (!name) {
      setError('Enter a name for your group.');
      return;
    }
    await runAction(async () => {
      const group = await createShareGroup(name);
      setGroups((previous) => [group, ...previous]);
      setSelectedGroupId(group.id);
      setGroupName('');
    });
  };

  const handleAddMember = async () => {
    if (!selectedGroup) return;
    const handle = memberHandle.trim();
    if (!handle) {
      setError('Enter the member’s handle.');
      return;
    }
    await runAction(async () => {
      await addShareGroupMember(selectedGroup.id, handle);
      setMemberHandle('');
    });
  };

  const handleGroupShare = async () => {
    if (!post || !selectedGroup) return;
    await runAction(async () => {
      await onShareToGroup(post, selectedGroup.id);
      const shares = await loadGroupShares(selectedGroup.id);
      setGroupSharesById((previous) => ({
        ...previous,
        [selectedGroup.id]: shares,
      }));
    });
  };

  const handleEmailShare = async () => {
    if (!post) return;
    const email = recipient.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid recipient email address.');
      return;
    }
    await runAction(() => onSendEmail(post, email), true);
  };

  const title =
    destination === 'wall'
      ? 'Share on your wall'
      : destination === 'group'
        ? 'Share to a group'
        : 'Share by email';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close sharing"
            >
              <Ionicons name="close" size={23} color={Colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.title}>{title}</Text>
            <View style={styles.closeButton} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {post && (
              <View style={styles.postSummary}>
                <Text style={styles.postAuthor}>
                  {post.sharedPost
                    ? post.sharedPost.authorHandle
                      ? `@${post.sharedPost.authorHandle}`
                      : post.sharedPost.authorName
                    : post.authorHandle
                      ? `@${post.authorHandle}`
                      : post.authorName}
                </Text>
                <Text style={styles.postContent} numberOfLines={3}>
                  {post.sharedPost?.content || post.content || 'A photo, video, or link post'}
                </Text>
              </View>
            )}

            {destination === 'wall' && (
              <>
                <Text style={styles.helperText}>
                  This post will appear on your wall with its original author and content.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryButton, isBusy && styles.disabledButton]}
                  disabled={!post || isBusy}
                  onPress={() =>
                    post && void runAction(() => onShareToWall(post), true)
                  }
                >
                  {isBusy ? (
                    <ActivityIndicator color={Colors.buttonTextDark} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Share on my wall</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {destination === 'email' && (
              <>
                <Text style={styles.helperText}>
                  Your account email is filled in by default. Change it to the recipient’s address if needed.
                </Text>
                <TextInput
                  style={styles.input}
                  value={recipient}
                  onChangeText={setRecipient}
                  placeholder="Recipient email"
                  placeholderTextColor={Colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  accessibilityLabel="Email recipient"
                />
                <TouchableOpacity
                  style={[styles.primaryButton, isBusy && styles.disabledButton]}
                  disabled={!post || isBusy}
                  onPress={() => void handleEmailShare()}
                >
                  {isBusy ? (
                    <ActivityIndicator color={Colors.buttonTextDark} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Open email composer</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {destination === 'group' && (
              <>
                <Text style={styles.helperText}>
                  Create a group or choose one you belong to. Group members can view shared posts.
                </Text>
                {isLoading ? (
                  <ActivityIndicator color={Colors.cyanPrimary} />
                ) : (
                  <>
                    {groups.map((group) => (
                      <TouchableOpacity
                        key={group.id}
                        style={[
                          styles.groupRow,
                          selectedGroupId === group.id && styles.selectedGroupRow,
                        ]}
                        onPress={() => setSelectedGroupId(group.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: selectedGroupId === group.id }}
                      >
                        <Feather
                          name="users"
                          size={17}
                          color={selectedGroupId === group.id ? Colors.cyanPrimary : Colors.textSecondary}
                        />
                        <Text style={styles.groupName}>{group.name}</Text>
                        {selectedGroupId === group.id && (
                          <Feather name="check" size={17} color={Colors.cyanPrimary} />
                        )}
                      </TouchableOpacity>
                    ))}

                    <View style={styles.inlineForm}>
                      <TextInput
                        style={[styles.input, styles.flexInput]}
                        value={groupName}
                        onChangeText={setGroupName}
                        placeholder="New group name"
                        placeholderTextColor={Colors.textMuted}
                        maxLength={80}
                      />
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => void handleCreateGroup()}
                        disabled={isBusy}
                        accessibilityRole="button"
                        accessibilityLabel="Create group"
                      >
                        <Feather name="plus" size={19} color={Colors.buttonTextDark} />
                      </TouchableOpacity>
                    </View>

                    {selectedGroup && currentUser?.id === selectedGroup.createdBy && (
                      <View style={styles.memberForm}>
                        <Text style={styles.sectionTitle}>Add a member</Text>
                        <View style={styles.inlineForm}>
                          <TextInput
                            style={[styles.input, styles.flexInput]}
                            value={memberHandle}
                            onChangeText={setMemberHandle}
                            placeholder="KasiVibe handle"
                            placeholderTextColor={Colors.textMuted}
                            autoCapitalize="none"
                            autoCorrect={false}
                          />
                          <TouchableOpacity
                            style={styles.iconButton}
                            onPress={() => void handleAddMember()}
                            disabled={isBusy}
                            accessibilityRole="button"
                            accessibilityLabel="Add group member"
                          >
                            <Feather name="user-plus" size={17} color={Colors.buttonTextDark} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {selectedGroup && (
                      <View style={styles.groupActivity}>
                        <Text style={styles.sectionTitle}>Recently shared</Text>
                        {groupShares.length === 0 ? (
                          <Text style={styles.emptyText}>No posts have been shared to this group yet.</Text>
                        ) : (
                          groupShares.map((share) => (
                            <View key={share.id} style={styles.sharedItem}>
                              <Text style={styles.sharedAuthor}>
                                {share.authorHandle
                                  ? `@${share.authorHandle}`
                                  : share.authorName}
                              </Text>
                              {!!share.content && (
                                <Text style={styles.sharedContent} numberOfLines={3}>
                                  {share.content}
                                </Text>
                              )}
                              {share.mediaType === 'image' && share.mediaUrl ? (
                                <Image source={{ uri: share.mediaUrl }} style={styles.sharedMedia} />
                              ) : share.mediaType === 'video' && share.mediaUrl ? (
                                <VideoAttachment uri={share.mediaUrl} style={styles.sharedMedia} />
                              ) : null}
                              {!!share.linkUrl && (
                                <Text style={styles.sharedLink} numberOfLines={1}>{share.linkUrl}</Text>
                              )}
                            </View>
                          ))
                        )}
                      </View>
                    )}

                    {selectedGroup && (
                      <TouchableOpacity
                        style={[styles.primaryButton, isBusy && styles.disabledButton]}
                        disabled={!post || isBusy}
                        onPress={() => void handleGroupShare()}
                      >
                        {isBusy ? (
                          <ActivityIndicator color={Colors.buttonTextDark} />
                        ) : (
                          <Text style={styles.primaryButtonText}>
                            Share to {selectedGroup.name}
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </>
                )}
              </>
            )}

            {!!error && (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={15} color="#FF4757" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  modalCard: {
    maxHeight: '90%',
    minHeight: 260,
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  header: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    paddingHorizontal: 14,
  },
  closeButton: {
    width: 36,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  content: {
    padding: 18,
    paddingBottom: 30,
    gap: 12,
  },
  postSummary: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#111722',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  postAuthor: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 5,
  },
  postContent: {
    color: Colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  helperText: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    backgroundColor: '#111722',
    color: Colors.textPrimary,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  flexInput: {
    flex: 1,
  },
  inlineForm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: Colors.cyanPrimary,
  },
  groupRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    backgroundColor: '#111722',
  },
  selectedGroupRow: {
    borderColor: Colors.cyanPrimary,
  },
  groupName: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  memberForm: {
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  groupActivity: {
    marginTop: 6,
  },
  emptyText: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  sharedItem: {
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    backgroundColor: '#111722',
  },
  sharedAuthor: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  sharedContent: {
    color: Colors.textPrimary,
    fontSize: 13,
    lineHeight: 18,
  },
  sharedMedia: {
    width: '100%',
    height: 140,
    borderRadius: 8,
    marginTop: 8,
    backgroundColor: '#000',
  },
  sharedLink: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    marginTop: 6,
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 11,
    backgroundColor: Colors.cyanPrimary,
  },
  disabledButton: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: Colors.buttonTextDark,
    fontSize: 14,
    fontWeight: '800',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 71, 87, 0.12)',
  },
  errorText: {
    flex: 1,
    color: '#FF8791',
    fontSize: 12,
    lineHeight: 17,
  },
});
