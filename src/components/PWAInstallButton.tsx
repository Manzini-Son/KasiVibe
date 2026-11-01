import React, { useEffect, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../theme/colors';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return false;
    }

    const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      standaloneNavigator.standalone === true
    );
  });
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setIsInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
        console.error('KasiConnect service worker registration failed:', error);
      });
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      setShowInstallHelp(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      setInstallPrompt(null);
      setIsInstalled(choice.outcome === 'accepted');
      setShowInstallHelp(choice.outcome === 'dismissed');
    } catch (error) {
      console.error('KasiConnect installation prompt failed:', error);
      setInstallPrompt(null);
      setShowInstallHelp(true);
    }
  };

  if (isInstalled) {
    return null;
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.button}
        onPress={handleInstall}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Install KasiConnect"
      >
        <Feather name="download" size={16} color={Colors.buttonTextDark} />
        <Text style={styles.buttonText}>Install KasiConnect</Text>
      </TouchableOpacity>
      {showInstallHelp && (
        <Text style={styles.helpText}>
          Open your browser menu and choose Install app or Add to Home Screen.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Colors.accentGold,
  },
  buttonText: {
    color: Colors.buttonTextDark,
    fontSize: 13,
    fontWeight: '700',
  },
  helpText: {
    marginTop: 6,
    maxWidth: 280,
    color: Colors.textSecondary,
    fontSize: 12,
    textAlign: 'right',
  },
});
