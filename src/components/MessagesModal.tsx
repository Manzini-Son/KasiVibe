import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Image,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { DirectMessage } from '../types';
import { Colors } from '../theme/colors';

interface MessagesModalProps {
  visible: boolean;
  messages: DirectMessage[];
  onClose: () => void;
  onMarkAllAsRead: () => void;
}

export const MessagesModal: React.FC<MessagesModalProps> = ({
  visible,
  messages,
  onClose,
  onMarkAllAsRead,
}) => {
  const renderMessageItem = ({ item }: { item: DirectMessage }) => {
    return (
      <TouchableOpacity
        style={[styles.messageItem, item.unread && styles.unreadItem]}
        activeOpacity={0.7}
      >
        <View style={styles.avatarContainer}>
          <Image source={{ uri: item.senderAvatar }} style={styles.avatar} />
          {item.unread && <View style={styles.unreadDot} />}
        </View>

        <View style={styles.messageContent}>
          <View style={styles.topRow}>
            <Text style={styles.senderName}>{item.senderName}</Text>
            <Text style={styles.timeText}>{item.time}</Text>
          </View>
          <Text
            style={[styles.messageSnippet, item.unread && styles.unreadSnippet]}
            numberOfLines={2}
          >
            {item.message}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleGroup}>
              <Text style={styles.title}>Mail</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{messages.length}</Text>
              </View>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={onMarkAllAsRead}
                style={styles.markReadBtn}
              >
                <Text style={styles.markReadText}>Mark read</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* List */}
          <FlatList
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessageItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Feather name="inbox" size={40} color={Colors.textMuted} />
                <Text style={styles.emptyText}>No messages yet</Text>
              </View>
            }
          />
        </View>
      </View>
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
    height: '80%',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderBottomWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  markReadBtn: {
    paddingVertical: 4,
  },
  markReadText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    padding: 2,
  },
  listContent: {
    paddingVertical: 8,
  },
  messageItem: {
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
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.inputBackground,
  },
  unreadDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.cyanPrimary,
    borderWidth: 2,
    borderColor: Colors.cardBackground,
  },
  messageContent: {
    flex: 1,
    marginLeft: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  senderName: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  timeText: {
    color: Colors.textSecondary,
    fontSize: 11,
  },
  messageSnippet: {
    color: Colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 17,
  },
  unreadSnippet: {
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    color: Colors.textSecondary,
    marginTop: 10,
    fontSize: 13,
  },
});
