import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';

interface CreatePostModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmitPost: (content: string, hashtags: string[], mediaUrl: string, mediaType: 'image' | 'video') => void;
}

const SAMPLE_MEDIA = [
  {
    type: 'image' as const,
    label: 'Street Art',
    url: 'https://images.unsplash.com/photo-1561055657-b9e0bf0fa360?w=1000&auto=format&fit=crop&q=80',
  },
  {
    type: 'video' as const,
    label: 'Kasi Dancers',
    url: 'https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?w=1000&auto=format&fit=crop&q=80',
  },
  {
    type: 'image' as const,
    label: 'Local Food',
    url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=1000&auto=format&fit=crop&q=80',
  },
  {
    type: 'image' as const,
    label: 'Sunset Kasi',
    url: 'https://images.unsplash.com/photo-1516483638261-f4dbaf036963?w=1000&auto=format&fit=crop&q=80',
  },
];

const SUGGESTED_TAGS = ['#KasiConnect', '#MzansiTalent', '#StreetCulture', '#TownshipVibes', '#SouthAfrica'];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  visible,
  onClose,
  onSubmitPost,
}) => {
  const [content, setContent] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['#KasiConnect']);
  const [selectedMediaIndex, setSelectedMediaIndex] = useState(0);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handlePost = () => {
    if (!content.trim()) return;
    const chosenMedia = SAMPLE_MEDIA[selectedMediaIndex];
    onSubmitPost(content.trim(), selectedTags, chosenMedia.url, chosenMedia.type);
    setContent('');
    setSelectedTags(['#KasiConnect']);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalOverlay}
      >
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={Colors.textSecondary} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Create New Post</Text>
            <TouchableOpacity
              onPress={handlePost}
              disabled={!content.trim()}
              style={[
                styles.publishBtn,
                !content.trim() && styles.publishBtnDisabled,
              ]}
            >
              <Text style={styles.publishBtnText}>Publish</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollContent}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            keyboardShouldPersistTaps="handled"
          >
            {/* User Info Bar */}
            <View style={styles.authorBar}>
              <View style={styles.avatarBorder}>
                <Image
                  source={{
                    uri: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
                  }}
                  style={styles.avatar}
                />
              </View>
              <View style={styles.authorMeta}>
                <Text style={styles.authorName}>Thabo_Artisan</Text>
                <Text style={styles.privacyTag}>Public • KasiConnect Feed</Text>
              </View>
            </View>

            {/* Input Field */}
            <TextInput
              style={styles.textInput}
              placeholder="What's happening in your Kasi right now?"
              placeholderTextColor={Colors.textMuted}
              multiline
              value={content}
              onChangeText={setContent}
              maxLength={300}
            />

            {/* Tag Selection */}
            <Text style={styles.sectionSubtitle}>Add Hashtags</Text>
            <View style={styles.tagsRow}>
              {SUGGESTED_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tagPill, active && styles.tagPillActive]}
                    onPress={() => toggleTag(tag)}
                  >
                    <Text
                      style={[
                        styles.tagPillText,
                        active && styles.tagPillTextActive,
                      ]}
                    >
                      {tag}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Media Selector */}
            <Text style={styles.sectionSubtitle}>Select Media Preview</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mediaRow}>
              {SAMPLE_MEDIA.map((item, index) => {
                const isSelected = selectedMediaIndex === index;
                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.mediaChoice,
                      isSelected && styles.mediaChoiceSelected,
                    ]}
                    onPress={() => setSelectedMediaIndex(index)}
                  >
                    <Image source={{ uri: item.url }} style={styles.mediaThumb} />
                    <View style={styles.mediaLabelOverlay}>
                      <Text style={styles.mediaLabelText}>{item.label}</Text>
                      {item.type === 'video' && (
                        <Feather name="video" size={12} color="#FFF" />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderBottomWidth: 0,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  closeBtn: {
    padding: 6,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  publishBtn: {
    backgroundColor: Colors.cyanPrimary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  publishBtnDisabled: {
    opacity: 0.4,
  },
  publishBtnText: {
    color: Colors.buttonTextDark,
    fontSize: 13,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 16,
  },
  authorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarBorder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: Colors.cyanPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  authorMeta: {
    marginLeft: 10,
  },
  authorName: {
    color: Colors.textPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  privacyTag: {
    color: Colors.textSecondary,
    fontSize: 11,
  },
  textInput: {
    backgroundColor: Colors.inputBackground,
    borderRadius: 12,
    padding: 14,
    color: Colors.textPrimary,
    fontSize: 15,
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  sectionSubtitle: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  tagPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.inputBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  tagPillActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.15)',
    borderColor: Colors.cyanPrimary,
  },
  tagPillText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  tagPillTextActive: {
    color: Colors.cyanPrimary,
  },
  mediaRow: {
    flexDirection: 'row',
    marginBottom: 30,
  },
  mediaChoice: {
    width: 110,
    height: 110,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  mediaChoiceSelected: {
    borderColor: Colors.cyanPrimary,
  },
  mediaThumb: {
    width: '100%',
    height: '100%',
  },
  mediaLabelOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingVertical: 4,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mediaLabelText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
});
