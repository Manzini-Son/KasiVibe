import React, { useState, useCallback, useRef } from 'react';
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
  Image,
  Alert,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { AuthUser } from '../types';
import { AutocompleteDropdown } from './AutocompleteDropdown';
import { takePhotoWithCamera, pickImageFromGallery } from '../utils/mediaPicker';
import { RegistrationResult } from '../services/auth';

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenTerms: () => void;
  onSuccess: (user: AuthUser) => void;
  onResendConfirmation: (email: string) => Promise<void>;
  onVerifyConfirmation: (email: string, token: string) => Promise<AuthUser>;
  onSubmit: (details: {
    mode: 'SIGN_UP' | 'SIGN_IN';
    email: string;
    password: string;
    displayName: string;
    country: string;
    kasi: string;
    dateOfBirth: string;
    avatarUri?: string;
    avatarFileName?: string;
    avatarMimeType?: string;
  }) => Promise<RegistrationResult>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  visible,
  onClose,
  onOpenTerms,
  onSuccess,
  onResendConfirmation,
  onVerifyConfirmation,
  onSubmit,
}) => {
  const [mode, setMode] = useState<'SIGN_UP' | 'SIGN_IN'>('SIGN_UP');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState('South Africa');
  const [selectedKasi, setSelectedKasi] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarFileName, setAvatarFileName] = useState<string>();
  const [avatarMimeType, setAvatarMimeType] = useState<string>();
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [requiresEmailConfirmation, setRequiresEmailConfirmation] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);

  const isMediaPickingRef = useRef(false);

  const clearForm = useCallback(() => {
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setDisplayName('');
    setDateOfBirth('');
    setAcceptedTerms(false);
    setSelectedCountry('South Africa');
    setSelectedKasi('');
    setAvatarUri(null);
    setAvatarFileName(undefined);
    setAvatarMimeType(undefined);
    setErrorMessage('');
    setInfoMessage('');
    setConfirmationCode('');
    setRequiresEmailConfirmation(false);
  }, []);

  const handleClose = useCallback(() => {
    clearForm();
    onClose();
  }, [clearForm, onClose]);

  // Take photo with camera
  const handleCameraPhoto = async () => {
    isMediaPickingRef.current = true;
    try {
      const res = await takePhotoWithCamera();
      if (!res.cancelled && res.uri) {
        setAvatarUri(res.uri);
        setAvatarFileName(res.fileName || undefined);
        setAvatarMimeType(res.mimeType);
      }
    } finally {
      setTimeout(() => {
        isMediaPickingRef.current = false;
      }, 500);
    }
  };

  // Pick photo from gallery
  const handleGalleryPhoto = async () => {
    isMediaPickingRef.current = true;
    try {
      const res = await pickImageFromGallery(true);
      if (!res.cancelled && res.uri) {
        setAvatarUri(res.uri);
        setAvatarFileName(res.fileName || undefined);
        setAvatarMimeType(res.mimeType);
      }
    } finally {
      setTimeout(() => {
        isMediaPickingRef.current = false;
      }, 500);
    }
  };

  // Password strength check
  const getPasswordStrength = () => {
    if (!password) return { text: '', color: 'transparent', score: 0 };
    if (password.length < 6) return { text: 'Weak', color: '#FF4757', score: 1 };
    if (password.length < 10) return { text: 'Good', color: '#FFA502', score: 2 };
    return { text: 'Strong', color: '#2ED573', score: 3 };
  };

  const strength = getPasswordStrength();

  const handleSubmit = async () => {
    setErrorMessage('');
    setInfoMessage('');
    setRequiresEmailConfirmation(false);

    if (!email.trim() || !password.trim()) {
      setErrorMessage('Please fill in both email and password.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (mode === 'SIGN_UP' && !displayName.trim()) {
      setErrorMessage('Please provide your Display Name.');
      return;
    }

    if (mode === 'SIGN_UP' && !selectedKasi.trim()) {
      setErrorMessage('Please enter your township or city.');
      return;
    }

    if (mode === 'SIGN_UP') {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth.trim());
      if (!match) {
        setErrorMessage('Enter your date of birth in YYYY-MM-DD format.');
        return;
      }
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const birthDate = new Date(Date.UTC(year, month - 1, day));
      if (
        birthDate.getUTCFullYear() !== year ||
        birthDate.getUTCMonth() !== month - 1 ||
        birthDate.getUTCDate() !== day
      ) {
        setErrorMessage('Enter a valid date of birth.');
        return;
      }
      const today = new Date();
      const adultCutoff = new Date(Date.UTC(
        today.getUTCFullYear() - 18,
        today.getUTCMonth(),
        today.getUTCDate()
      ));
      if (birthDate > adultCutoff) {
        setErrorMessage('You must be at least 18 years old to create a KasiVibe account.');
        return;
      }
      if (!acceptedTerms) {
        setErrorMessage('Please agree to the Terms and Conditions to create an account.');
        return;
      }
    }

    setIsLoading(true);
    try {
      const result = await onSubmit({
        mode,
        email: email.trim(),
        password,
        displayName: displayName.trim(),
        country: selectedCountry,
        kasi: selectedKasi,
        dateOfBirth: dateOfBirth.trim(),
        avatarUri: avatarUri || undefined,
        avatarFileName,
        avatarMimeType,
      });

      if (result.user) {
        clearForm();
        onSuccess(result.user);
        onClose();
        if (result.message) {
          Alert.alert('Account created', result.message);
        }
      } else {
        const needsEmailConfirmation = !!result.requiresEmailConfirmation;
        setInfoMessage(
          result.message ||
            (needsEmailConfirmation
              ? 'Check your email for a 6-digit confirmation code.'
              : 'Check your email to continue.')
        );
        setRequiresEmailConfirmation(needsEmailConfirmation);
        if (needsEmailConfirmation) {
          setPassword('');
          setShowPassword(false);
          setDisplayName('');
          setDateOfBirth('');
          setAcceptedTerms(false);
          setSelectedKasi('');
          setAvatarUri(null);
          setAvatarFileName(undefined);
          setAvatarMimeType(undefined);
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Authentication failed. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyConfirmation = async () => {
    const token = confirmationCode.trim();
    if (!/^\d{6,8}$/.test(token)) {
      setErrorMessage('Enter the verification code from your email.');
      return;
    }

    setErrorMessage('');
    setInfoMessage('');
    setIsLoading(true);
    try {
      const user = await onVerifyConfirmation(email.trim(), token);
      clearForm();
      onSuccess(user);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not verify the code. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) {
      setErrorMessage('Enter your email address first.');
      return;
    }

    setErrorMessage('');
    setInfoMessage('');
    setIsResendingConfirmation(true);
    try {
      await onResendConfirmation(email.trim());
      setConfirmationCode('');
      setInfoMessage('A new confirmation code was requested. Check your inbox and spam folder.');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Could not resend the confirmation code. Please try again.'
      );
    } finally {
      setIsResendingConfirmation(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={handleClose}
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
                {mode === 'SIGN_UP' ? 'Sign Up' : 'Sign In'}
              </Text>
              <Text style={styles.subtitle}>
                {mode === 'SIGN_UP'
                  ? 'Join your community & connect with creators'
                  : 'Welcome back to your kasi'}
              </Text>
            </View>
            <TouchableOpacity onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close">
              <Feather name="x" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Mode Switch Tabs */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, mode === 'SIGN_UP' && styles.activeTab]}
              onPress={() => {
                clearForm();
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
                clearForm();
                setMode('SIGN_IN');
              }}
            >
              <Text style={[styles.tabText, mode === 'SIGN_IN' && styles.activeTabText]}>
                Sign In
              </Text>
            </TouchableOpacity>
          </View>

          {/* Form Scroll Container */}
          <ScrollView
            style={styles.formScroll}
            contentContainerStyle={styles.formScrollContent}
            showsVerticalScrollIndicator={true}
            persistentScrollbar={true}
            keyboardShouldPersistTaps="handled"
          >
            {!requiresEmailConfirmation && mode === 'SIGN_UP' && (
              <>
                {/* Profile Picture Upload Section */}
                <Text style={styles.label}>Profile Picture (Optional)</Text>
                <View style={styles.avatarSection}>
                  <View style={styles.avatarPreviewWrapper}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.avatarPreview} />
                    ) : (
                      <View style={styles.avatarPlaceholder}>
                        <Feather name="user" size={32} color={Colors.cyanPrimary} />
                      </View>
                    )}
                  </View>

                  <View style={styles.avatarActionButtons}>
                    <TouchableOpacity
                      style={styles.avatarBtn}
                      onPress={handleCameraPhoto}
                      activeOpacity={0.8}
                    >
                      <Feather name="camera" size={15} color={Colors.cyanPrimary} />
                      <Text style={styles.avatarBtnText}>Camera</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.avatarBtn}
                      onPress={handleGalleryPhoto}
                      activeOpacity={0.8}
                    >
                      <Feather name="image" size={15} color={Colors.cyanPrimary} />
                      <Text style={styles.avatarBtnText}>Gallery</Text>
                    </TouchableOpacity>

                    {!!avatarUri && (
                      <TouchableOpacity
                        style={[styles.avatarBtn, styles.avatarRemoveBtn]}
                        onPress={() => {
                          setAvatarUri(null);
                          setAvatarFileName(undefined);
                          setAvatarMimeType(undefined);
                        }}
                      >
                        <Feather name="trash-2" size={14} color="#FF4757" />
                        <Text style={[styles.avatarBtnText, { color: '#FF4757' }]}>Remove</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Display Name */}
                <Text style={styles.label}>Display Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Your full name"
                  placeholderTextColor={Colors.textMuted}
                  value={displayName}
                  onChangeText={setDisplayName}
                />
                <Text style={styles.ageNotice}>
                  A handle is optional. You can choose one from your profile after signing up.
                </Text>

                <Text style={styles.label}>Date of Birth (18+ only)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Colors.textMuted}
                  value={dateOfBirth}
                  onChangeText={setDateOfBirth}
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                  accessibilityLabel="Date of birth"
                />
                <Text style={styles.ageNotice}>
                  KasiVibe is only for people aged 18 or older. Your date of birth is stored
                  privately to verify this requirement.
                </Text>

                <TouchableOpacity
                  style={styles.termsRow}
                  onPress={() => setAcceptedTerms((accepted) => !accepted)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: acceptedTerms }}
                >
                  <Feather
                    name={acceptedTerms ? 'check-square' : 'square'}
                    size={19}
                    color={acceptedTerms ? Colors.cyanPrimary : Colors.textSecondary}
                  />
                  <Text style={styles.termsText}>I agree to the </Text>
                  <TouchableOpacity
                    onPress={() => {
                      clearForm();
                      onOpenTerms();
                    }}
                    accessibilityRole="link"
                  >
                    <Text style={styles.termsLink}>Terms and Conditions</Text>
                  </TouchableOpacity>
                </TouchableOpacity>

                {/* Country with Alphabetical Autocomplete Dropdown */}
                <AutocompleteDropdown
                  label="Country"
                  value={selectedCountry}
                  placeholder="Type to search country (e.g. Sou -> South Africa)..."
                  onChangeText={setSelectedCountry}
                  onSelectCountry={(c) => setSelectedCountry(c.name)}
                />

                {/* Township / Location */}
                <Text style={styles.label}>Township / City (Location)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your township or city"
                  placeholderTextColor={Colors.textMuted}
                  value={selectedKasi}
                  onChangeText={setSelectedKasi}
                  accessibilityLabel="Township or city"
                  autoCapitalize="words"
                />
              </>
            )}

            {!requiresEmailConfirmation && (
              <>
                {/* Email Address */}
                <Text style={styles.label}>Email Address</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter email address"
                  placeholderTextColor={Colors.textMuted}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="off"
                />

                {/* Password */}
                <Text style={styles.label}>Password</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Enter secure password"
                    placeholderTextColor={Colors.textMuted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="off"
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
                    <Text style={styles.securityTitle}>Secure Account Encryption</Text>
                    <Text style={styles.securityDesc}>
                      Your password is encrypted with one-way salted hashing. Your credentials and data
                      remain private and secured.
                    </Text>
                  </View>
                </View>
              </>
            )}

            {requiresEmailConfirmation && (
              <>
                <Text style={styles.verificationTitle}>Check your email</Text>
                <Text style={styles.verificationDescription}>
                  Enter the verification code sent to {email} to confirm your account.
                </Text>
                <Text style={styles.label}>Verification code</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter verification code"
                  placeholderTextColor={Colors.textMuted}
                  value={confirmationCode}
                  onChangeText={(value) => {
                    setConfirmationCode(value.replace(/\D/g, '').slice(0, 8));
                    setErrorMessage('');
                  }}
                  keyboardType="number-pad"
                  maxLength={8}
                  accessibilityLabel="Email verification code"
                />
              </>
            )}

            {/* Error Message */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={16} color="#FF4757" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}
            {infoMessage ? (
              <View style={styles.infoBox}>
                <Feather name="info" size={16} color={Colors.cyanPrimary} />
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            ) : null}

            {requiresEmailConfirmation ? (
              <>
                <TouchableOpacity
                  style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
                  onPress={handleVerifyConfirmation}
                  disabled={isLoading}
                  activeOpacity={0.8}
                >
                  <Text style={styles.submitText}>
                    {isLoading ? 'Verifying...' : 'Verify code'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.resendButton}
                  onPress={handleResendConfirmation}
                  disabled={isResendingConfirmation || isLoading}
                  activeOpacity={0.8}
                >
                  <Text style={styles.resendButtonText}>
                    {isResendingConfirmation ? 'Resending...' : 'Didn’t get a code? Resend'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={[styles.submitButton, isLoading && styles.submitButtonDisabled]}
                onPress={handleSubmit}
                disabled={isLoading}
                activeOpacity={0.8}
              >
                <Text style={styles.submitText}>
                  {isLoading
                    ? 'Processing...'
                    : mode === 'SIGN_UP'
                    ? 'Sign Up'
                    : 'Sign In'}
                </Text>
              </TouchableOpacity>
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
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    backgroundColor: '#13151B',
    borderRadius: 18,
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
    paddingVertical: 9,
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
    fontWeight: '800',
  },
  formScroll: {
    flexShrink: 1,
  },
  formScrollContent: {
    paddingRight: 6,
    paddingBottom: 20,
  },
  avatarSection: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181B24',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#262D3D',
  },
  avatarPreviewWrapper: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: Colors.cyanPrimary,
    marginRight: 14,
  },
  avatarPreview: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1F2432',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarActionButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  avatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 229, 255, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.4)',
    gap: 6,
  },
  avatarRemoveBtn: {
    backgroundColor: 'rgba(255, 71, 87, 0.1)',
    borderColor: 'rgba(255, 71, 87, 0.4)',
  },
  avatarBtnText: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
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
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(0, 229, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 229, 255, 0.4)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    gap: 8,
  },
  infoText: {
    color: Colors.textPrimary,
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  resendButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    marginBottom: 8,
  },
  resendButtonText: {
    color: Colors.cyanPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  label: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  ageNotice: {
    color: Colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 8,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 10,
    marginBottom: 6,
  },
  termsText: {
    color: Colors.textSecondary,
    fontSize: 12,
  },
  termsLink: {
    color: Colors.cyanPrimary,
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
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
    marginBottom: 4,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1B1E27',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#282F3E',
    marginBottom: 4,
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
    marginTop: 12,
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
  verificationTitle: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  verificationDescription: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
});
