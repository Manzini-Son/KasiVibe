import React, { useEffect, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors } from '../theme/colors';

const RELEASES_API_URL = 'https://api.github.com/repos/Manzini-Son/KasiVibe/releases/latest';
const RELEASES_PAGE_URL = 'https://github.com/Manzini-Son/KasiVibe/releases';
const APP_PROBE_URL = 'kasivibe://probe?source=kasivibe.co.za';
const APP_PROBE_TIMEOUT_MS = 1800;

type InstallerPlatform = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unsupported';

interface ReleaseAsset {
  name: string;
  url: string;
}

interface LatestRelease {
  pageUrl: string;
  assets: ReleaseAsset[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function parseLatestRelease(value: unknown): LatestRelease | null {
  if (
    !isRecord(value) ||
    !isHttpsUrl(value.html_url) ||
    !Array.isArray(value.assets)
  ) {
    return null;
  }

  const assets = value.assets.flatMap((asset): ReleaseAsset[] => {
    if (
      isRecord(asset) &&
      typeof asset.name === 'string' &&
      isHttpsUrl(asset.browser_download_url)
    ) {
      return [{ name: asset.name, url: asset.browser_download_url }];
    }

    return [];
  });

  return { pageUrl: value.html_url, assets };
}

function detectInstallerPlatform(userAgent: string, platform: string, maxTouchPoints: number): InstallerPlatform {
  const device = `${userAgent} ${platform}`.toLowerCase();

  if (device.includes('android')) return 'android';
  if (/iphone|ipad|ipod/.test(device) || (platform === 'MacIntel' && maxTouchPoints > 1)) {
    return 'ios';
  }
  if (device.includes('win')) return 'windows';
  if (device.includes('mac')) return 'macos';
  if (device.includes('linux')) return 'linux';
  return 'unsupported';
}

function installerPattern(platform: InstallerPlatform): RegExp | null {
  switch (platform) {
    case 'windows':
      return /(?:windows|win).*(?:x64|x86_64).*\.(?:msi|exe|zip)$/i;
    case 'macos':
      return /(?:macos|mac|darwin).*universal.*\.(?:dmg|pkg)$/i;
    case 'linux':
      return /linux.*(?:x64|x86_64).*\.(?:deb|appimage|tar\.gz)$/i;
    case 'android':
      return /android.*\.apk$/i;
    default:
      return null;
  }
}

function platformLabel(platform: InstallerPlatform): string {
  switch (platform) {
    case 'windows':
      return 'Windows';
    case 'macos':
      return 'macOS';
    case 'linux':
      return 'Linux';
    case 'android':
      return 'Android';
    case 'ios':
      return 'iOS';
    default:
      return 'your device';
  }
}

function installInstructions(platform: InstallerPlatform): string {
  switch (platform) {
    case 'windows':
      return 'Run the downloaded Windows installer. Remove KasiVibe from Settings > Apps.';
    case 'macos':
      return 'Open the downloaded package and approve installation. To uninstall, move KasiVibe-Slint from Applications to Trash.';
    case 'linux':
      return 'Open the Debian/Ubuntu package in your software installer. Remove it using that installer or your package manager.';
    case 'android':
      return 'Download the APK, allow installs from this browser when Android asks, then confirm installation. Remove KasiVibe from Settings > Apps.';
    default:
      return `Download the KasiVibe-Slint package for ${platformLabel(platform)}.`;
  }
}

export const ApplicationInstallButton: React.FC = () => {
  const [isCheckingForApp, setIsCheckingForApp] = useState(true);
  const [isNativeAppDetected, setIsNativeAppDetected] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState(RELEASES_PAGE_URL);
  const [installMessage, setInstallMessage] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const detectedPlatform = detectInstallerPlatform(
      navigator.userAgent,
      navigator.platform,
      navigator.maxTouchPoints,
    );

    let active = true;
    let appWasOpened = false;
    const probeStartedAt = Date.now();
    const showInstaller = (url: string, message: string) => {
      if (!active) return;
      setDownloadUrl(url);
      setInstallMessage(message);
    };

    const loadLatestInstaller = async () => {
      if (detectedPlatform === 'ios') {
        showInstaller(
          RELEASES_PAGE_URL,
          'iOS installation requires an App Store or TestFlight listing.',
        );
        return;
      }

      try {
        const response = await fetch(RELEASES_API_URL, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!active) return;

        if (response.status === 404) {
          showInstaller(
            RELEASES_PAGE_URL,
            'No KasiVibe-Slint installer release has been published yet.',
          );
          return;
        }
        if (!response.ok) {
          throw new Error(`GitHub Releases returned HTTP ${response.status}.`);
        }

        const release = parseLatestRelease(await response.json());
        if (!release) {
          throw new Error('The latest GitHub Release response was not valid.');
        }

        const pattern = installerPattern(detectedPlatform);
        const asset = pattern
          ? release.assets.find((candidate) => pattern.test(candidate.name))
          : undefined;

        if (asset) {
          showInstaller(
            asset.url,
            installInstructions(detectedPlatform),
          );
        } else {
          showInstaller(
            release.pageUrl,
            `No ${platformLabel(detectedPlatform)} installer was found in the latest release.`,
          );
        }
      } catch (error) {
        if (!active) return;
        console.error('KasiVibe-Slint installer lookup failed:', error);
        showInstaller(
          RELEASES_PAGE_URL,
          'Could not load the latest installer. Check the GitHub Releases page.',
        );
      }
    };

    const handleVisibilityChange = () => {
      if (
        active &&
        document.visibilityState === 'hidden' &&
        Date.now() - probeStartedAt < 10_000
      ) {
        appWasOpened = true;
        setIsNativeAppDetected(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    const probeFrame = document.createElement('iframe');
    probeFrame.setAttribute('aria-hidden', 'true');
    probeFrame.style.display = 'none';
    probeFrame.src = APP_PROBE_URL;
    document.body.appendChild(probeFrame);

    const timeout = window.setTimeout(() => {
      if (active && !appWasOpened) {
        setIsCheckingForApp(false);
        void loadLatestInstaller();
      }
    }, APP_PROBE_TIMEOUT_MS);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      probeFrame.remove();
    };
  }, []);

  if (isCheckingForApp || isNativeAppDetected) {
    return null;
  }

  const handleInstall = () => {
    window.location.assign(downloadUrl);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.button}
        onPress={handleInstall}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Download Installer"
      >
        <Feather name="download" size={16} color={Colors.buttonTextDark} />
        <Text style={styles.buttonText}>Download Installer</Text>
      </TouchableOpacity>
      {!!installMessage && <Text style={styles.helpText}>{installMessage}</Text>}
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
