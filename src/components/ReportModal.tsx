import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import {
  ContentReportCategory,
  ContentReportTargetType,
} from '../services/auth';

interface ReportModalProps {
  visible: boolean;
  targetType: ContentReportTargetType | null;
  targetLabel: string;
  onClose: () => void;
  onSubmit: (category: ContentReportCategory, details: string) => Promise<void>;
}

const categories: { value: ContentReportCategory; label: string }[] = [
  { value: 'bullying', label: 'Bullying' },
  { value: 'hate_or_discrimination', label: 'Hate or discrimination' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'illicit_activity', label: 'Illicit activity' },
  { value: 'other', label: 'Other' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  targetType,
  targetLabel,
  onClose,
  onSubmit,
}) => {
  const [category, setCategory] = useState<ContentReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const close = () => {
    if (isSubmitting) return;
    setCategory(null);
    setDetails('');
    setError('');
    onClose();
  };

  const submit = async () => {
    if (!category) {
      setError('Choose a reason for your report.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(category, details);
      setCategory(null);
      setDetails('');
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Feather name="flag" size={18} color="#FF6B6B" />
              <Text style={styles.title}>Report {targetType || 'content'}</Text>
            </View>
            <TouchableOpacity onPress={close} disabled={isSubmitting} accessibilityRole="button">
              <Feather name="x" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.description}>
            Tell us why you are reporting {targetLabel}. Reports are private. Ten distinct
            reports trigger an audit for review; a report is not proof of a violation.
          </Text>
          <ScrollView style={styles.categoryList} keyboardShouldPersistTaps="handled">
            {categories.map((item) => (
              <TouchableOpacity
                key={item.value}
                style={[styles.category, category === item.value && styles.categorySelected]}
                onPress={() => setCategory(item.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: category === item.value }}
              >
                <Text style={[styles.categoryText, category === item.value && styles.categoryTextSelected]}>
                  {item.label}
                </Text>
                {category === item.value && (
                  <Feather name="check" size={16} color={Colors.cyanPrimary} />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TextInput
            value={details}
            onChangeText={setDetails}
            placeholder="Additional details (optional)"
            placeholderTextColor={Colors.textMuted}
            multiline
            maxLength={1000}
            style={styles.details}
            accessibilityLabel="Additional report details"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancel} onPress={close} disabled={isSubmitting}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submit, isSubmitting && styles.disabled]}
              onPress={() => void submit()}
              disabled={isSubmitting || !targetType}
              accessibilityRole="button"
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.submitText}>Submit report</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    padding: 18,
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#343A48',
    backgroundColor: '#111319',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  title: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
    textTransform: 'capitalize',
  },
  description: {
    color: Colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  categoryList: {
    flexGrow: 0,
    maxHeight: 240,
  },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#222733',
  },
  categorySelected: {
    backgroundColor: 'rgba(0, 229, 255, 0.08)',
  },
  categoryText: {
    color: Colors.textSecondary,
    fontSize: 13,
  },
  categoryTextSelected: {
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  details: {
    minHeight: 78,
    padding: 10,
    borderWidth: 1,
    borderColor: '#30384C',
    borderRadius: 10,
    color: Colors.textPrimary,
    backgroundColor: '#0D0F14',
    textAlignVertical: 'top',
  },
  error: {
    color: '#FF6B6B',
    fontSize: 12,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancel: {
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#202533',
  },
  cancelText: {
    color: Colors.textSecondary,
    fontWeight: '700',
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    minWidth: 120,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#D94A54',
  },
  disabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#FFF',
    fontWeight: '800',
  },
});
