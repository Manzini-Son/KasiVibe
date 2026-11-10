import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

export interface MessagePushSubscription {
  endpoint: string;
  platform: 'web' | 'expo';
  subscription: Record<string, unknown>;
}

const androidMessageChannelId = 'private-messages-v1';
let foregroundUserId: string | null = null;
let lastNotificationResponseHandled = false;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const isOpenRecipient =
        !!foregroundUserId &&
        notification.request.content.data?.recipientId === foregroundUserId;
      return {
        shouldPlaySound: !isOpenRecipient,
        shouldSetBadge: false,
        shouldShowBanner: !isOpenRecipient,
        shouldShowList: !isOpenRecipient,
      };
    },
  });
}

export function setForegroundMessageNotificationUser(userId: string | null): void {
  foregroundUserId = userId;
}

function decodeVapidPublicKey(key: string): ArrayBuffer {
  const padding = '='.repeat((4 - (key.length % 4)) % 4);
  const base64 = (key + padding).replace(/-/g, '+').replace(/_/g, '/');
  const decoded = atob(base64);
  const buffer = new ArrayBuffer(decoded.length);
  const result = new Uint8Array(buffer);
  for (let index = 0; index < decoded.length; index += 1) {
    result[index] = decoded.charCodeAt(index);
  }
  return buffer;
}

async function registerWebMessageNotifications(): Promise<MessagePushSubscription> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    throw new Error('Push notifications are not supported by this browser.');
  }

  const publicKey = process.env.EXPO_PUBLIC_WEB_PUSH_VAPID_KEY;
  if (!publicKey) {
    throw new Error('Web push notifications are not configured for KasiVibe.');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    throw new Error('Allow notifications in your browser settings to receive message alerts.');
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  const subscription =
    (await registration.pushManager.getSubscription()) ||
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidPublicKey(publicKey),
    }));
  const serializedSubscription = subscription.toJSON();
  if (
    !serializedSubscription.endpoint ||
    !serializedSubscription.keys?.auth ||
    !serializedSubscription.keys.p256dh
  ) {
    throw new Error('The browser returned an incomplete push subscription.');
  }

  return {
    endpoint: subscription.endpoint,
    platform: 'web',
    subscription: {
      endpoint: serializedSubscription.endpoint,
      keys: {
        auth: serializedSubscription.keys.auth,
        p256dh: serializedSubscription.keys.p256dh,
      },
    },
  };
}

async function registerNativeMessageNotifications(): Promise<MessagePushSubscription> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(androidMessageChannelId, {
      name: 'Private messages',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      sound: 'message-notification.wav',
    });
  }

  const existingPermission = await Notifications.getPermissionsAsync();
  const permission =
    existingPermission.status === 'granted'
      ? existingPermission
      : await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('Allow notifications in your device settings to receive message alerts.');
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    throw new Error(
      'Native push notifications are not configured. Set the EAS project ID in your app configuration.'
    );
  }

  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  return {
    endpoint: token.data,
    platform: 'expo',
    subscription: {},
  };
}

export async function registerMessagePushNotifications(): Promise<MessagePushSubscription> {
  return Platform.OS === 'web'
    ? registerWebMessageNotifications()
    : registerNativeMessageNotifications();
}

export function addMessageNotificationResponseListener(
  onOpenMessages: () => void
): () => void {
  if (Platform.OS === 'web') return () => {};

  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    if (response.notification.request.content.data?.type === 'direct_message') {
      onOpenMessages();
    }
  });

  if (!lastNotificationResponseHandled) {
    lastNotificationResponseHandled = true;
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response?.notification.request.content.data?.type === 'direct_message') {
          onOpenMessages();
        }
      })
      .catch((error: unknown) => {
        console.error('Could not read the initial notification response:', error);
      });
  }

  return () => subscription.remove();
}
