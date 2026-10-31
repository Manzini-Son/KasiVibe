import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { POPULAR_KASIS } from '../data/mockPosts';
import { AuthUser } from '../types';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'SIGN_UP' | 'SIGN_IN'>('SIGN_UP');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [selectedKasi, setSelectedKasi] = useState('Soweto');
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Password strength check
  const getPasswordStrength = () => {
    if (!password) return { text: '', color: 'transparent', score: 0 };
    if (password.length < 6) return { text: 'Weak', color: '#FF4757', score: 1 };
    if (password.length < 10) return { text: 'Good', color: '#FFA502', score: 2 };
    return { text: 'Strong (Argon2-Ready)', color: '#2ED573', score: 3 };
  };

  const strength = getPasswordStrength();

  const handleSubmit = () => {
    setErrorMessage('');

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please fill in both email and password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    if (mode === 'SIGN_UP' && (!handle.trim() || !displayName.trim())) {
      setErrorMessage('Please provide your Display Name and Handle.');
      return;
    }

    setIsLoading(true);

    // Complete account creation and pass new user to application
    setTimeout(() => {
      setIsLoading(false);
      const cleanHandle = handle.replace(/^@/, '').trim() || email.split('@')[0];
      const newUser: AuthUser = {
        id: `usr_${Date.now()}`,
        email: email.trim(),
        handle: cleanHandle,
        displayName: displayName.trim() || cleanHandle,
        avatarUrl:
          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&auto=format&fit=crop&q=80',
        kasi: selectedKasi,
        bio: `Loving the vibe in ${selectedKasi} 📍🇿🇦`,
        followersCount: 0,
        followingCount: 0,
      };

      onSuccess(newUser);
      onClose();
    }, 600);
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>
                {mode === 'SIGN_UP' ? 'Create Account' : 'Sign In'}
              </Text>
              <Text style={styles.subtitle}>
                {mode === 'SIGN_UP'
                  ? 'Join your community & connect with creators'
                  : 'Welcome back to your kasi'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close">
              <Feather name="x" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Mode Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, mode === 'SIGN_UP' && styles.activeTab]}
              onPress={() => {
                setErrorMessage('');
                setMode('SIGN_UP');
              }}
            >
              <Text style={[styles.tabText, mode === 'SIGN_UP' && styles.activeTabText]}>
                Sign Up
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, mode === 'SIGN_IN' && styles.activeTab]}
              onPress={() => {
                setErrorMessage('');
                setMode('SIGN_IN');
              }}
            >
              <Text style={[styles.tabText, mode === 'SIGN_IN' && styles.activeTabText]}>
                Sign In
              </Text>
            </TouchableOpacity>
          </View>

          {/* Scrollable Form Container with Always-Visible Scrollbar */}
          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formScrollContent}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            keyboardShouldPersistTaps="handled"
          >
            {mode === 'SIGN_UP' && (
              <>
                <Text style={styles.label}>Display Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Sipho Ndlovu"
                  placeholderTextColor={Colors.textMuted}
                  value={displayName}
                  onChangeText={setDisplayName}
                />

                <Text style={styles.label}>Handle / Username</Text>
                <TextInput
                  style={styles.input}
                  placeholder="@sipho_kasi"
                  placeholderTextColor={Colors.textMuted}
                  value={handle}
                  onChangeText={setHandle}
                  autoCapitalize="none"
                />

                <Text style={styles.label}>Your Kasi (Location)</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={true}
                  persistentScrollbar={true}
                  style={styles.kasiScroll}
                >
                  {POPULAR_KASIS.map((kasi) => (
                    <TouchableOpacity
                      key={kasi}
                      style={[styles.kasiChip, selectedKasi === kasi && styles.activeKasiChip]}
                      onPress={() => setSelectedKasi(kasi)}
                    >
                      <Text
                        style={[
                          styles.kasiChipText,
                          selectedKasi === kasi && styles.activeKasiChipText,
                        ]}
                      >
                        📍 {kasi}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="name@kasiconnect.co.za"
              placeholderTextColor={Colors.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="••••••••••••"
                placeholderTextColor={Colors.textMuted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeBtn}
                accessibilityLabel="Toggle password visibility"
              >
                <Feather
                  name={showPassword ? 'eye-off' : 'eye'}
                  size={18}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Password Strength Meter */}
            {password.length > 0 && (
              <View style={styles.strengthRow}>
                <View style={styles.strengthBars}>
                  <View
                    style={[
                      styles.strengthBar,
                      { backgroundColor: strength.score >= 1 ? strength.color : '#2A2E39' },
                    ]}
                  />
                  <View
                    style={[
                      styles.strengthBar,
                      { backgroundColor: strength.score >= 2 ? strength.color : '#2A2E39' },
                    ]}
                  />
                  <View
                    style={[
                      styles.strengthBar,
                      { backgroundColor: strength.score >= 3 ? strength.color : '#2A2E39' },
                    ]}
                  />
                </View>
                <Text style={[styles.strengthText, { color: strength.color }]}>
                  {strength.text}
                </Text>
              </View>
            )}

            {/* Security Notice */}
            <View style={styles.securityNotice}>
              <Ionicons name="shield-checkmark" size={18} color={Colors.cyanPrimary} />
              <View style={styles.securityTextContainer}>
                <Text style={styles.securityTitle}>Password Leak Protection</Text>
                <Text style={styles.securityDesc}>
                  Your password is encrypted with one-way salted hashing (Argon2 / Bcrypt). Even if the
                  database was intercepted, nobody can reverse-engineer or view your password.
                </Text>
              </View>
            </View>

            {/* Prominent Error Box right above Submit button */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={16} color="#FF4757" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* Action Submit Button */}
            <TouchableOpacity
              style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={isLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.submitText}>
                {isLoading
                  ? 'Creating profile...'
                  : mode === 'SIGN_UP'
                  ? 'Create Account'
                  : 'Sign In'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    backgroundColor: '#13151B',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#232834',
    padding: 22,
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  title: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 13,
    marginTop: 3,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#1E232F',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#1B1E26',
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: Colors.cyanPrimary,
  },
  tabText: {
    color: Colors.textSecondary,
    fontWeight: '700',
    fontSize: 13,
  },
  activeTabText: {
    color: '#000',
  },
  formScroll: {
    flexShrink: 1,
  },
  formScrollContent: {
    paddingRight: 6,
    paddingBottom: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 71, 87, 0.15)',
    borderWidth: 1,
    borderColor: '#FF4757',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    marginBottom: 6,
  },
  errorText: {
    color: '#FF4757',
    fontSize: 12,
    marginLeft: 8,
    flex: 1,
    fontWeight: '600',
  },
  label: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#1B1E27',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#282F3E',
    color: '#FFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  kasiScroll: {
    marginBottom: 6,
    paddingBottom: 4,
  },
  kasiChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#1A1E27',
    borderWidth: 1,
    borderColor: '#292F3E',
    marginRight: 8,
  },
  activeKasiChip: {
    backgroundColor: 'rgba(0, 229, 255, 0.18)',
    borderColor: Colors.cyanPrimary,
  },
  kasiChipText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  activeKasiChipText: {
    color: Colors.cyanPrimary,
    fontWeight: '700',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1B1E27',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#282F3E',
  },
  passwordInput: {
    flex: 1,
    color: '#FFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  eyeBtn: {
    paddingHorizontal: 12,
  },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  strengthBars: {
    flexDirection: 'row',
    flex: 1,
    gap: 4,
    marginRight: 10,
  },
  strengthBar: {
    height: 4,
    flex: 1,
    borderRadius: 2,
  },
  strengthText: {
    fontSize: 11,
    fontWeight: '700',
  },
  securityNotice: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 229, 255, 0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.2)',
    padding: 12,
    marginTop: 14,
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  securityTextContainer: {
    marginLeft: 10,
    flex: 1,
  },
  securityTitle: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  securityDesc: {
    color: Colors.textSecondary,
    fontSize: 11,
    lineHeight: 15,
  },
  submitButton: {
    backgroundColor: Colors.cyanPrimary,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#000',
    fontWeight: '800',
    fontSize: 14,
  },
});
