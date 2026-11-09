import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { ConversationMessage, DirectMessage, UserProfile } from '../types';
import { Colors } from '../theme/colors';

interface MessagesModalProps {
  visible: boolean;
  currentUserId: string;
  conversations: DirectMessage[];
  threadMessages: ConversationMessage[];
  selectedPeer: UserProfile | null;
  isLoading: boolean;
  isThreadLoading: boolean;
  error: string;
  onClose: () => void;
  onBack: () => void;
  onRefresh: () => void;
  onOpenConversation: (peerId: string) => void;
  onSendMessage: (peerId: string, content: string) => Promise<void>;
  onStartConversation: (handle: string, content: string) => Promise<void>;
}

export const MessagesModal: React.FC<MessagesModalProps> = ({
  visible,
  currentUserId,
  conversations,
  threadMessages,
  selectedPeer,
  isLoading,
  isThreadLoading,
  error,
  onClose,
  onBack,
  onRefresh,
  onOpenConversation,
  onSendMessage,
  onStartConversation,
}) => {
  const [isComposing, setIsComposing] = useState(false);
  const [recipientHandle, setRecipientHandle] = useState('');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');

  const handleBack = () => {
    if (isComposing) {
      setIsComposing(false);
      setRecipientHandle('');
    } else {
      onBack();
    }
    setSendError('');
    setDraft('');
  };

  const handleOpenConversation = (peerId: string) => {
    setSendError('');
    setDraft('');
    onOpenConversation(peerId);
  };

  const handleClose = () => {
    setIsComposing(false);
    setRecipientHandle('');
    setDraft('');
    setSendError('');
    onClose();
  };

  const handleSend = async () => {
    const content = draft.trim();
    if (!content || isSending) return;
    setIsSending(true);
    setSendError('');
    try {
      if (selectedPeer) {
        await onSendMessage(selectedPeer.id, content);
      } else {
        await onStartConversation(recipientHandle.trim(), content);
        setIsComposing(false);
        setRecipientHandle('');
      }
      setDraft('');
    } catch (sendFailure) {
      setSendError(
        sendFailure instanceof Error ? sendFailure.message : 'Could not send this message.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const renderConversation = ({ item }: { item: DirectMessage }) => (
    <TouchableOpacity
      style={[styles.conversationItem, item.unread && styles.unreadItem]}
      activeOpacity={0.75}
      onPress={() => handleOpenConversation(item.peerId)}
    >
      {item.senderAvatar ? (
        <Image source={{ uri: item.senderAvatar }} style={styles.avatar} />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback]}>
          <Feather name="user" size={18} color={Colors.cyanPrimary} />
        </View>
      )}
      <View style={styles.messageContent}>
        <View style={styles.topRow}>
          <Text style={styles.senderName} numberOfLines={1}>{item.senderName}</Text>
          <Text style={styles.timeText}>{item.time}</Text>
        </View>
        <View style={styles.snippetRow}>
          <Text
            style={[styles.messageSnippet, item.unread && styles.unreadSnippet]}
            numberOfLines={1}
          >
            {item.message}
          </Text>
          {item.unread && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadBadgeText}>
                {item.unreadCount > 99 ? '99+' : item.unreadCount}
              </Text>
            </View>
          )}
        </View>
        {!!item.peerHandle && <Text style={styles.handleText}>@{item.peerHandle}</Text>}
      </View>
    </TouchableOpacity>
  );

  const renderThreadMessage = ({ item }: { item: ConversationMessage }) => {
    const isOwnMessage = item.senderId === currentUserId;
    return (
      <View style={[styles.messageRow, isOwnMessage && styles.ownMessageRow]}>
        <View style={[styles.bubble, isOwnMessage ? styles.ownBubble : styles.otherBubble]}>
          <Text style={[styles.bubbleText, isOwnMessage && styles.ownBubbleText]}>
            {item.content}
          </Text>
          <Text style={[styles.bubbleTime, isOwnMessage && styles.ownBubbleTime]}>
            {new Date(item.createdAt).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>
        </View>
      </View>
    );
  };

  const title = selectedPeer
    ? selectedPeer.displayName
    : isComposing
      ? 'New message'
      : 'Messages';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              {(selectedPeer || isComposing) && (
                <TouchableOpacity
                  accessibilityLabel="Back to messages"
                  onPress={handleBack}
                  style={styles.backButton}
                >
                  <Feather name="arrow-left" size={20} color={Colors.textPrimary} />
                </TouchableOpacity>
              )}
              <View>
                <Text style={styles.title}>{title}</Text>
                {selectedPeer?.handle ? (
                  <Text style={styles.handleText}>@{selectedPeer.handle}</Text>
                ) : null}
              </View>
              {!selectedPeer && !isComposing && (
                <View style={styles.countBadge}>
                  <Text style={styles.countText}>{conversations.length}</Text>
                </View>
              )}
            </View>
            <View style={styles.headerActions}>
              {!selectedPeer && !isComposing && (
                <>
                  <TouchableOpacity
                    accessibilityLabel="Refresh messages"
                    onPress={onRefresh}
                    style={styles.headerButton}
                  >
                    <Feather name="refresh-cw" size={17} color={Colors.cyanPrimary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityLabel="New message"
                    onPress={() => {
                      setIsComposing(true);
                      setSendError('');
                    }}
                    style={styles.headerButton}
                  >
                    <Feather name="edit" size={18} color={Colors.cyanPrimary} />
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={handleClose} style={styles.headerButton}>
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={onRefresh}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {sendError ? <Text style={styles.sendError}>{sendError}</Text> : null}

          {selectedPeer ? (
            <>
              {isThreadLoading ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator size="large" color={Colors.cyanPrimary} />
                </View>
              ) : (
                <FlatList
                  data={threadMessages}
                  keyExtractor={(item) => item.id}
                  renderItem={renderThreadMessage}
                  contentContainerStyle={styles.threadList}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={
                    <View style={styles.emptyState}>
                      <Feather name="message-circle" size={36} color={Colors.textMuted} />
                      <Text style={styles.emptyText}>Start the conversation.</Text>
                    </View>
                  }
                />
              )}
              <View style={styles.composer}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder="Write a message..."
                  placeholderTextColor={Colors.textMuted}
                  style={styles.messageInput}
                  multiline
                  maxLength={2000}
                  editable={!isSending}
                />
                <TouchableOpacity
                  onPress={() => void handleSend()}
                  disabled={!draft.trim() || isSending}
                  style={[styles.sendButton, (!draft.trim() || isSending) && styles.disabledButton]}
                  accessibilityLabel="Send message"
                >
                  {isSending ? (
                    <ActivityIndicator size="small" color={Colors.buttonTextDark} />
                  ) : (
                    <Ionicons name="send" size={17} color={Colors.buttonTextDark} />
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : isComposing ? (
            <View style={styles.newMessageForm}>
              <Text style={styles.fieldLabel}>To</Text>
              <TextInput
                value={recipientHandle}
                onChangeText={setRecipientHandle}
                placeholder="KasiVibe handle"
                placeholderTextColor={Colors.textMuted}
                style={styles.recipientInput}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={31}
              />
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Write a message..."
                placeholderTextColor={Colors.textMuted}
                style={styles.newMessageInput}
                multiline
                maxLength={2000}
              />
              <TouchableOpacity
                onPress={() => void handleSend()}
                disabled={!recipientHandle.trim() || !draft.trim() || isSending}
                style={[
                  styles.primarySendButton,
                  (!recipientHandle.trim() || !draft.trim() || isSending) && styles.disabledButton,
                ]}
              >
                {isSending ? (
                  <ActivityIndicator size="small" color={Colors.buttonTextDark} />
                ) : (
                  <>
                    <Ionicons name="send" size={16} color={Colors.buttonTextDark} />
                    <Text style={styles.primarySendText}>Send message</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : isLoading ? (
            <View style={styles.loadingState}>
              <ActivityIndicator size="large" color={Colors.cyanPrimary} />
            </View>
          ) : (
            <FlatList
              data={conversations}
              keyExtractor={(item) => item.peerId}
              renderItem={renderConversation}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <Feather name="inbox" size={40} color={Colors.textMuted} />
                  <Text style={styles.emptyText}>No messages yet</Text>
                  <TouchableOpacity
                    onPress={() => setIsComposing(true)}
                    style={styles.emptyAction}
                  >
                    <Text style={styles.retryText}>Start a conversation</Text>
                  </TouchableOpacity>
                </View>
              }
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: '85%',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  backButton: {
    padding: 4,
    marginRight: 4,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  countBadge: {
    backgroundColor: Colors.cyanPrimary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: {
    color: Colors.buttonTextDark,
    fontSize: 11,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerButton: {
    padding: 2,
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.03)',
  },
  unreadItem: {
    backgroundColor: 'rgba(0, 229, 255, 0.04)',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.inputBackground,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageContent: {
    flex: 1,
    marginLeft: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  senderName: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  timeText: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginLeft: 8,
  },
  snippetRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  messageSnippet: {
    color: Colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
    flex: 1,
  },
  unreadSnippet: {
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: Colors.cyanPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  unreadBadgeText: {
    color: Colors.buttonTextDark,
    fontSize: 10,
    fontWeight: '800',
  },
  handleText: {
    color: Colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  listContent: {
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  emptyText: {
    color: Colors.textSecondary,
    marginTop: 10,
    fontSize: 13,
    textAlign: 'center',
  },
  emptyAction: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    padding: 12,
    backgroundColor: 'rgba(255, 71, 87, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorText: {
    color: Colors.accentRed,
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },
  retryText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  sendError: {
    paddingHorizontal: 16,
    paddingTop: 8,
    color: Colors.accentRed,
    fontSize: 12,
  },
  threadList: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  messageRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginVertical: 4,
  },
  ownMessageRow: {
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  otherBubble: {
    backgroundColor: Colors.inputBackground,
    borderBottomLeftRadius: 4,
  },
  ownBubble: {
    backgroundColor: Colors.cyanPrimary,
    borderBottomRightRadius: 4,
  },
  bubbleText: {
    color: Colors.textPrimary,
    fontSize: 14,
    lineHeight: 19,
  },
  ownBubbleText: {
    color: Colors.buttonTextDark,
  },
  bubbleTime: {
    color: Colors.textSecondary,
    fontSize: 9,
    marginTop: 4,
    textAlign: 'right',
  },
  ownBubbleTime: {
    color: 'rgba(0,0,0,0.6)',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    backgroundColor: Colors.background,
  },
  messageInput: {
    flex: 1,
    backgroundColor: Colors.inputBackground,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: Colors.textPrimary,
    fontSize: 14,
    maxHeight: 100,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.cyanPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  disabledButton: {
    opacity: 0.45,
  },
  newMessageForm: {
    padding: 16,
    flex: 1,
  },
  fieldLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  recipientInput: {
    backgroundColor: Colors.inputBackground,
    color: Colors.textPrimary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 14,
  },
  newMessageInput: {
    flex: 1,
    minHeight: 140,
    maxHeight: 220,
    backgroundColor: Colors.inputBackground,
    color: Colors.textPrimary,
    borderRadius: 12,
    padding: 12,
    textAlignVertical: 'top',
  },
  primarySendButton: {
    marginTop: 14,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: Colors.cyanPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primarySendText: {
    color: Colors.buttonTextDark,
    fontSize: 13,
    fontWeight: '800',
  },
});
