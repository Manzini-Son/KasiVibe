import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { UserProfile } from '../types';

interface ImpersonationModalProps {
  visible: boolean;
  target: UserProfile | null;
  onClose: () => void;
  onStart: (reason: string) => Promise<void>;
}

export const ImpersonationModal: React.FC<ImpersonationModalProps> = ({
  visible,
  target,
  onClose,
  onStart,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isStarting, setIsStarting] = useState(false);

  const close = () => {
    if (isStarting) return;
    setReason('');
    setError('');
    onClose();
  };

  const finish = () => {
    setReason('');
    setError('');
    onClose();
  };

  const start = async () => {
    if (reason.trim().length < 10) {
      setError('Enter an audit reason of at least 10 characters.');
      return;
    }
    setIsStarting(true);
    setError('');
    try {
      await onStart(reason.trim());
      finish();
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Could not start impersonation.');
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.headingRow}>
            <Feather name="shield" size={20} color={Colors.accentGold} />
            <Text style={styles.heading}>Start audited impersonation</Text>
          </View>
          <Text style={styles.description}>
            You will act as {target?.handle ? `@${target.handle}` : target?.displayName}. The server records your admin ID, this user,
            the reason, timestamps, IP address, and database changes. Use this only for
            authorized support work.
          </Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Reason for access (required)"
            placeholderTextColor={Colors.textMuted}
            multiline
            maxLength={500}
            style={styles.reasonInput}
            accessibilityLabel="Reason for impersonation"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={close}
              disabled={isStarting}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.startButton, isStarting && styles.disabledButton]}
              onPress={() => void start()}
              disabled={isStarting || !target}
              accessibilityRole="button"
            >
              {isStarting ? (
                <ActivityIndicator size="small" color={Colors.buttonTextDark} />
              ) : (
                <Text style={styles.startText}>Start session</Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    padding: 20,
    gap: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#343A48',
    backgroundColor: '#111319',
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  heading: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  description: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  reasonInput: {
    minHeight: 92,
    padding: 12,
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
  cancelButton: {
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
  startButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    minWidth: 120,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: Colors.accentGold,
  },
  disabledButton: {
    opacity: 0.6,
  },
  startText: {
    color: Colors.buttonTextDark,
    fontWeight: '800',
  },
});
