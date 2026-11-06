import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Colors } from '../theme/colors';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

const termsSections = [
  {
    title: 'Age requirement',
    body: 'You must be at least 18 years old to create or use a KasiVibe account. You must provide your date of birth during registration. If you are under 18, you may not register or use the app.',
  },
  {
    title: 'Data use and sale',
    body: 'We collect information such as your date of birth, account and profile details, posts, interactions, and reports. We use it to operate and improve KasiVibe, protect the service and its community against abuse, and investigate or prevent illicit activity. KasiVibe does not sell your personal data to third parties.',
  },
  {
    title: 'Advertising',
    body: 'KasiVibe advertising is billboard-style. Ads appear in the feed because an advertiser placed them for people to see; they are not selected for you through targeting based on your profile.',
  },
  {
    title: 'Respect and anti-abuse',
    body: 'We oppose bullying, harassment, and abuse, including conduct based on race, ethnicity, gender, religion or belief, sexual orientation, disability, or other protected or personal characteristics. You must not use KasiVibe to engage in or encourage this conduct.',
  },
  {
    title: 'Reporting and review',
    body: 'You can report a post or profile from its three-dot menu. Ten distinct users reporting the same post or profile triggers an audit for review. This threshold is a signal for human review, not proof that a rule was broken or an automatic penalty.',
  },
  {
    title: 'Contact ',
    body: 'andiledanse@outlook.com',
  },
];

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => (
  <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
    <View style={styles.overlay}>
      <View style={styles.modalCard}>
        <View style={styles.topBar}>
          <Text style={styles.title}>About KasiVibe</Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close About"
          >
            <Feather name="x" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.draftNotice}>
            <Feather name="alert-circle" size={17} color={Colors.accentGold} />
            <Text style={styles.draftNoticeText}>
              Terms and Conditions
            </Text>
          </View>
          <Text style={styles.heading}>Terms and Conditions</Text>
          <Text style={styles.intro}>
            By creating an account or using KasiVibe, you agree to follow these terms.
          </Text>
          {termsSections.map((section) => (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionBody}>{section.body}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '92%',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#242A37',
    backgroundColor: '#111319',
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
  title: {
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '800',
  },
  closeButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#1C202B',
  },
  content: {
    padding: 20,
    gap: 16,
  },
  draftNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 190, 80, 0.45)',
    borderRadius: 10,
    backgroundColor: 'rgba(255, 190, 80, 0.08)',
  },
  draftNoticeText: {
    flex: 1,
    color: Colors.accentGold,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 18,
  },
  heading: {
    color: Colors.textPrimary,
    fontSize: 21,
    fontWeight: '800',
  },
  intro: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  section: {
    gap: 6,
  },
  sectionTitle: {
    color: Colors.cyanPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  sectionBody: {
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
});
