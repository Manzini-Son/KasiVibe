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
  Alert,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { AuthUser, Post } from '../types';
import {
  takePhotoWithCamera,
  pickImageFromGallery,
  pickVideoFromGallery,
  recordVideoWithCamera,
} from '../utils/mediaPicker';
import { VideoAttachment } from './VideoAttachment';

export interface NewPostData {
  content: string;
  hashtags: string[];
  mediaType?: 'image' | 'video' | 'none';
  mediaUri?: string;
  existingMediaUrl?: string | null;
  mediaFileName?: string;
  mediaMimeType?: string;
  linkUrl?: string;
  linkTitle?: string;
}

interface CreatePostModalProps {
  visible: boolean;
  currentUser?: AuthUser | null;
  initialPost?: Post | null;
  onClose: () => void;
  onSubmitPost: (data: NewPostData) => Promise<void>;
}

const POPULAR_TAGS = ['#StreetCulture', '#MzansiTalent', '#TownshipVibes', '#SouthAfrica'];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  visible,
  currentUser,
  initialPost,
  onClose,
  onSubmitPost,
}) => {
  const [content, setContent] = useState(initialPost?.content || '');
  const [selectedTags, setSelectedTags] = useState<string[]>(initialPost?.hashtags || []);
  const [customTagInput, setCustomTagInput] = useState('');

  // Media attachments
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>(
    initialPost?.mediaType || 'none'
  );
  const [existingMediaUrl, setExistingMediaUrl] = useState<string | null>(
    initialPost?.mediaUrl || null
  );
  const [mediaFileName, setMediaFileName] = useState<string>();
  const [mediaMimeType, setMediaMimeType] = useState<string>();
  const [mediaFileSize, setMediaFileSize] = useState<number>();
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');

  // Link attachment
  const [isAddingLink, setIsAddingLink] = useState(!!initialPost?.linkUrl);
  const [linkUrl, setLinkUrl] = useState(initialPost?.linkUrl || '');
  const [linkTitle, setLinkTitle] = useState(initialPost?.linkTitle || '');

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const handleAddCustomTag = () => {
    let clean = customTagInput.trim();
    if (!clean) return;
    if (!clean.startsWith('#')) clean = `#${clean}`;
    if (!selectedTags.includes(clean)) {
      setSelectedTags([...selectedTags, clean]);
    }
    setCustomTagInput('');
  };

  // Image actions
  const handleSnapPhoto = async () => {
    const res = await takePhotoWithCamera();
    if (!res.cancelled && res.uri) {
      setMediaUri(res.uri);
      setExistingMediaUrl(null);
      setMediaType('image');
      setMediaFileName(res.fileName || undefined);
      setMediaMimeType(res.mimeType);
      setMediaFileSize(res.fileSize);
    }
  };

  const handlePickPhoto = async () => {
    const res = await pickImageFromGallery(false);
    if (!res.cancelled && res.uri) {
      setMediaUri(res.uri);
      setExistingMediaUrl(null);
      setMediaType('image');
      setMediaFileName(res.fileName || undefined);
      setMediaMimeType(res.mimeType);
      setMediaFileSize(res.fileSize);
    }
  };

  // Video actions
  const handleRecordVideo = async () => {
    const res = await recordVideoWithCamera();
    if (!res.cancelled && res.uri) {
      setMediaUri(res.uri);
      setExistingMediaUrl(null);
      setMediaType('video');
      setMediaFileName(res.fileName || undefined);
      setMediaMimeType(res.mimeType);
      setMediaFileSize(res.fileSize);
    }
  };

  const handlePickVideo = async () => {
    const res = await pickVideoFromGallery();
    if (!res.cancelled && res.uri) {
      setMediaUri(res.uri);
      setExistingMediaUrl(null);
      setMediaType('video');
      setMediaFileName(res.fileName || undefined);
      setMediaMimeType(res.mimeType);
      setMediaFileSize(res.fileSize);
    }
  };

  const handleRemoveMedia = () => {
    setMediaUri(null);
    setExistingMediaUrl(null);
    setMediaType('none');
    setMediaFileName(undefined);
    setMediaMimeType(undefined);
    setMediaFileSize(undefined);
  };

  const handleRemoveLink = () => {
    setLinkUrl('');
    setLinkTitle('');
    setIsAddingLink(false);
  };

  // Form can be submitted if there is at least text, media, or a valid link
  const hasContent = content.trim().length > 0;
  const hasMedia = !!(mediaUri || existingMediaUrl) && mediaType !== 'none';
  const previewMediaUri = mediaUri || existingMediaUrl;
  const hasLink = linkUrl.trim().length > 0;
  const canPublish = hasContent || hasMedia || hasLink;

  const handlePost = async () => {
    if (!canPublish) {
      Alert.alert('Post is Empty', 'Please enter text, select a photo/video, or attach a link to post.');
      return;
    }
    if (mediaFileSize && mediaFileSize > 50 * 1024 * 1024) {
      setPublishError('Media files must be 50 MB or smaller.');
      return;
    }

    let formattedLink = linkUrl.trim();
    if (formattedLink) {
      if (/^(javascript|data|file|blob|vbscript):/i.test(formattedLink)) {
        setPublishError('Please enter a valid website link (e.g. https://example.com).');
        return;
      }
      if (!/^https?:\/\//i.test(formattedLink)) {
        formattedLink = `https://${formattedLink}`;
      }
      try {
        const parsed = new URL(formattedLink);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          setPublishError('Only http:// and https:// web links are supported.');
          return;
        }
      } catch {
        setPublishError('Please enter a valid web URL.');
        return;
      }
    }

    setPublishError('');
    setIsPublishing(true);
    try {
      await onSubmitPost({
        content: content.trim(),
        hashtags: selectedTags,
        mediaType: hasMedia ? mediaType : 'none',
        mediaUri: hasMedia && mediaUri ? mediaUri : undefined,
        existingMediaUrl: hasMedia && !mediaUri ? existingMediaUrl : null,
        mediaFileName,
        mediaMimeType,
        linkUrl: formattedLink || undefined,
        linkTitle: linkTitle.trim() || undefined,
      });

      setContent('');
      setSelectedTags([]);
      setMediaUri(null);
      setExistingMediaUrl(null);
      setMediaType('none');
      setMediaFileName(undefined);
      setMediaMimeType(undefined);
      setMediaFileSize(undefined);
      setLinkUrl('');
      setLinkTitle('');
      setIsAddingLink(false);
      onClose();
    } catch (error) {
      setPublishError(
        error instanceof Error ? error.message : 'Could not publish this post. Please try again.'
      );
    } finally {
      setIsPublishing(false);
    }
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
            <Text style={styles.modalTitle}>{initialPost ? 'Edit Post' : 'Create Post'}</Text>
            <TouchableOpacity
              onPress={handlePost}
              disabled={!canPublish || isPublishing}
              style={[
                styles.publishBtn,
                (!canPublish || isPublishing) && styles.publishBtnDisabled,
              ]}
            >
              <Text style={styles.publishBtnText}>
                {isPublishing
                  ? initialPost ? 'Saving...' : 'Publishing...'
                  : initialPost ? 'Save Changes' : 'Publish'}
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            keyboardShouldPersistTaps="handled"
          >
            {/* Author Info Bar */}
            <View style={styles.authorBar}>
              <View style={styles.avatarBorder}>
                {currentUser?.avatarUrl ? (
                  <Image source={{ uri: currentUser.avatarUrl }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <Feather name="user" size={18} color={Colors.cyanPrimary} />
                  </View>
                )}
              </View>
              <View style={styles.authorMeta}>
                <Text style={styles.authorName}>
                  {currentUser?.displayName || 'Sign in to post'}
                </Text>
                <Text style={styles.privacyTag}>
                  {currentUser ? `📍 ${currentUser.kasi} • Public Feed` : 'A profile is required to publish'}
                </Text>
              </View>
            </View>

            {/* Text Input */}
            <TextInput
              style={styles.textInput}
              placeholder="What's happening in your kasi? Share your thoughts, story, or shoutout..."
              placeholderTextColor={Colors.textMuted}
              multiline
              value={content}
              onChangeText={setContent}
              maxLength={600}
            />

            {/* Media Preview (if attached) */}
            {!!(hasMedia && previewMediaUri) && (
              <View style={styles.mediaPreviewCard}>
                {mediaType === 'image' ? (
                  <Image source={{ uri: previewMediaUri }} style={styles.previewImage} resizeMode="cover" />
                ) : (
                  <VideoAttachment uri={previewMediaUri} style={styles.previewImage} />
                )}
                <TouchableOpacity
                  style={styles.removeMediaBtn}
                  onPress={handleRemoveMedia}
                  accessibilityLabel="Remove media"
                >
                  <Ionicons name="close-circle" size={26} color="#FF4757" />
                </TouchableOpacity>
              </View>
              )}
              {publishError ? (
                <View style={styles.publishErrorBox}>
                  <Feather name="alert-circle" size={16} color="#FF4757" />
                  <Text style={styles.publishErrorText}>{publishError}</Text>
                </View>
              ) : null}

            {/* Link Preview (if attached) */}
            {hasLink && (
              <View style={styles.linkPreviewCard}>
                <View style={styles.linkPreviewHeader}>
                  <Feather name="link" size={16} color={Colors.cyanPrimary} />
                  <Text style={styles.linkPreviewUrl} numberOfLines={1}>
                    {linkUrl}
                  </Text>
                  <TouchableOpacity onPress={handleRemoveLink} style={styles.removeLinkBtn}>
                    <Feather name="x" size={16} color="#FF4757" />
                  </TouchableOpacity>
                </View>
                {linkTitle ? (
                  <Text style={styles.linkPreviewTitle} numberOfLines={1}>
                    {linkTitle}
                  </Text>
                ) : null}
              </View>
            )}

            {/* Link Input Section (expandable) */}
            {isAddingLink && !hasLink && (
              <View style={styles.linkInputBox}>
                <Text style={styles.sectionSubtitle}>Attach Web Link</Text>
                <TextInput
                  style={styles.linkInput}
                  placeholder="https://example.com/article-or-video"
                  placeholderTextColor={Colors.textMuted}
                  value={linkUrl}
                  onChangeText={setLinkUrl}
                  autoCapitalize="none"
                  keyboardType="url"
                />
                <TextInput
                  style={[styles.linkInput, { marginTop: 6 }]}
                  placeholder="Link Title (Optional)"
                  placeholderTextColor={Colors.textMuted}
                  value={linkTitle}
                  onChangeText={setLinkTitle}
                />
              </View>
            )}

            {/* Attachment Action Bar: Photo, Video, Link */}
            <View style={styles.attachmentBar}>
              <Text style={styles.sectionSubtitle}>Attach to Post</Text>
              <View style={styles.attachmentButtonsRow}>
                {/* Image Camera */}
                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handleSnapPhoto}
                  activeOpacity={0.7}
                >
                  <Feather name="camera" size={16} color={Colors.cyanPrimary} />
                  <Text style={styles.attachBtnText}>Camera</Text>
                </TouchableOpacity>

                {/* Image Gallery */}
                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handlePickPhoto}
                  activeOpacity={0.7}
                >
                  <Feather name="image" size={16} color={Colors.cyanPrimary} />
                  <Text style={styles.attachBtnText}>Photo</Text>
                </TouchableOpacity>

                {/* Video Gallery / Camera */}
                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handlePickVideo}
                  activeOpacity={0.7}
                >
                  <Feather name="video" size={16} color={Colors.accentGold} />
                  <Text style={[styles.attachBtnText, { color: Colors.accentGold }]}>Video</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.attachBtn}
                  onPress={handleRecordVideo}
                  activeOpacity={0.7}
                >
                  <Feather name="video" size={16} color={Colors.accentGold} />
                  <Text style={[styles.attachBtnText, { color: Colors.accentGold }]}>Record</Text>
                </TouchableOpacity>

                {/* Add Link */}
                <TouchableOpacity
                  style={[styles.attachBtn, isAddingLink && styles.attachBtnActive]}
                  onPress={() => setIsAddingLink(!isAddingLink)}
                  activeOpacity={0.7}
                >
                  <Feather name="link" size={16} color="#A0E548" />
                  <Text style={[styles.attachBtnText, { color: '#A0E548' }]}>Link</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Hashtags Section */}
            <Text style={styles.sectionSubtitle}>Hashtags</Text>
            <View style={styles.tagsRow}>
              {POPULAR_TAGS.map((tag) => {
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

            {/* Add Custom Hashtag */}
            <View style={styles.customTagRow}>
              <TextInput
                style={styles.customTagInput}
                placeholder="Add custom hashtag (e.g. MyKasi)..."
                placeholderTextColor={Colors.textMuted}
                value={customTagInput}
                onChangeText={setCustomTagInput}
                onSubmitEditing={handleAddCustomTag}
              />
              <TouchableOpacity
                style={styles.addTagBtn}
                onPress={handleAddCustomTag}
                disabled={!customTagInput.trim()}
              >
                <Feather name="plus" size={16} color="#000" />
                <Text style={styles.addTagBtnText}>Add</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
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
    fontWeight: '800',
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
  scrollContainer: {
    paddingBottom: 40,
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
    borderWidth: 1.5,
    borderColor: Colors.cyanPrimary,
    overflow: 'hidden',
    marginRight: 10,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#12151E',
  },
  authorMeta: {
    flex: 1,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  privacyTag: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  textInput: {
    minHeight: 90,
    backgroundColor: '#12151E',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#222838',
    padding: 12,
    color: '#FFF',
    fontSize: 14,
    lineHeight: 20,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  mediaPreviewCard: {
    position: 'relative',
    marginBottom: 14,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
  },
  previewImage: {
    width: '100%',
    height: 200,
  },
  publishErrorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 71, 87, 0.1)',
  },
  publishErrorText: {
    flex: 1,
    color: '#FF8B95',
    fontSize: 12,
    lineHeight: 18,
  },
  removeMediaBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#000',
    borderRadius: 13,
  },
  linkPreviewCard: {
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
    borderWidth: 1,
    borderColor: Colors.cyanPrimary,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  linkPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkPreviewUrl: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  removeLinkBtn: {
    padding: 2,
  },
  linkPreviewTitle: {
    color: '#FFF',
    fontSize: 12,
    marginTop: 4,
  },
  linkInputBox: {
    backgroundColor: '#121620',
    borderWidth: 1,
    borderColor: '#262D3D',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  linkInput: {
    backgroundColor: '#191E2A',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2F374A',
    color: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  attachmentBar: {
    marginBottom: 16,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  attachmentButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#161922',
    borderWidth: 1,
    borderColor: '#282F40',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  attachBtnActive: {
    borderColor: Colors.cyanPrimary,
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
  },
  attachBtnText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#161922',
    borderWidth: 1,
    borderColor: '#262D3D',
  },
  tagPillActive: {
    backgroundColor: 'rgba(0, 229, 255, 0.18)',
    borderColor: Colors.cyanPrimary,
  },
  tagPillText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  tagPillTextActive: {
    color: Colors.cyanPrimary,
    fontWeight: '700',
  },
  customTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  customTagInput: {
    flex: 1,
    backgroundColor: '#131620',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#282F40',
    color: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 13,
  },
  addTagBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cyanPrimary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 4,
  },
  addTagBtnText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
  },
});
