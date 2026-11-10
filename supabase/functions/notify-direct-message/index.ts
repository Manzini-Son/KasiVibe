import webpush from 'npm:web-push@3.6.7';

type MessagePushSubscription = {
  push_endpoint: string;
  platform: 'web' | 'expo';
  subscription: Record<string, unknown>;
};

const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const webhookSecret = Deno.env.get('DIRECT_MESSAGE_WEBHOOK_SECRET');

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function getRequiredEnvironment(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing required function secret: ${name}`);
  return value;
}

async function selectRows<T>(resource: string, query: string): Promise<T[]> {
  const baseUrl = getRequiredEnvironment('SUPABASE_URL', supabaseUrl);
  const key = getRequiredEnvironment('SUPABASE_SERVICE_ROLE_KEY', serviceRoleKey);
  const response = await fetch(`${baseUrl}/rest/v1/${resource}?${query}`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
  });
  if (!response.ok) {
    throw new Error(`Could not read notification data (${response.status}).`);
  }
  return (await response.json()) as T[];
}

async function removeSubscription(endpoint: string): Promise<void> {
  const baseUrl = getRequiredEnvironment('SUPABASE_URL', supabaseUrl);
  const key = getRequiredEnvironment('SUPABASE_SERVICE_ROLE_KEY', serviceRoleKey);
  const response = await fetch(
    `${baseUrl}/rest/v1/message_push_subscriptions?push_endpoint=eq.${encodeURIComponent(endpoint)}`,
    {
      method: 'DELETE',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    }
  );
  if (!response.ok) {
    throw new Error(`Could not remove an expired notification subscription (${response.status}).`);
  }
}

function isSupportedWebPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === 'https:' &&
      [
        'fcm.googleapis.com',
        'updates.push.services.mozilla.com',
        'push.services.mozilla.com',
        'web.push.apple.com',
      ].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

async function sendExpoPush(
  subscription: MessagePushSubscription,
  payload: Record<string, unknown>
): Promise<void> {
  if (!/^(Expo|Exponent)PushToken\[.+\]$/.test(subscription.push_endpoint)) {
    throw new Error('Invalid Expo push token.');
  }
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      to: subscription.push_endpoint,
      ...payload,
      sound: 'message-notification.wav',
      channelId: 'private-messages-v1',
      priority: 'high',
    }),
  });
  if (!response.ok) {
    throw new Error(`Expo push service returned ${response.status}.`);
  }

  const result = await response.json();
  const ticket = result?.data;
  if (ticket?.status === 'error') {
    if (ticket.details?.error === 'DeviceNotRegistered') {
      await removeSubscription(subscription.push_endpoint);
      return;
    }
    throw new Error(`Expo push delivery failed: ${ticket.message || 'unknown error'}.`);
  }
}

async function sendWebPush(
  subscription: MessagePushSubscription,
  payload: Record<string, unknown>
): Promise<void> {
  const savedSubscription = subscription.subscription as {
    endpoint?: string;
    keys?: { auth?: string; p256dh?: string };
  };
  if (
    !isSupportedWebPushEndpoint(subscription.push_endpoint) ||
    savedSubscription.endpoint !== subscription.push_endpoint ||
    !savedSubscription.keys?.auth ||
    !savedSubscription.keys?.p256dh
  ) {
    throw new Error('Invalid or unsupported web push subscription.');
  }

  webpush.setVapidDetails(
    getRequiredEnvironment('WEB_PUSH_VAPID_SUBJECT', Deno.env.get('WEB_PUSH_VAPID_SUBJECT')),
    getRequiredEnvironment('WEB_PUSH_VAPID_PUBLIC_KEY', Deno.env.get('WEB_PUSH_VAPID_PUBLIC_KEY')),
    getRequiredEnvironment('WEB_PUSH_VAPID_PRIVATE_KEY', Deno.env.get('WEB_PUSH_VAPID_PRIVATE_KEY'))
  );
  try {
    await webpush.sendNotification(
      savedSubscription,
      JSON.stringify({
        ...payload,
        tag: String(payload.tag),
      }),
      { TTL: 60 }
    );
  } catch (error) {
    const statusCode =
      typeof error === 'object' && error !== null && 'statusCode' in error
        ? Number(error.statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) {
      await removeSubscription(subscription.push_endpoint);
      return;
    }
    throw error;
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }
  if (!webhookSecret || request.headers.get('x-kasivibe-webhook-secret') !== webhookSecret) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }

  let event: {
    type?: string;
    table?: string;
    schema?: string;
    record?: {
      id?: string;
      sender_id?: string;
      recipient_id?: string;
    };
  };
  try {
    event = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid webhook payload.' }, 400);
  }
  const message = event.record;
  if (
    event.type !== 'INSERT' ||
    event.table !== 'direct_messages' ||
    event.schema !== 'public' ||
    !message?.id ||
    !message.sender_id ||
    !message.recipient_id
  ) {
    return jsonResponse({ error: 'Unexpected database webhook event.' }, 400);
  }

  const [preferences, senders, subscriptions] = await Promise.all([
    selectRows<{ enabled: boolean }>(
      'message_notification_preferences',
      `user_id=eq.${encodeURIComponent(message.recipient_id)}&select=enabled`
    ),
    selectRows<{ display_name: string }>(
      'profiles',
      `id=eq.${encodeURIComponent(message.sender_id)}&select=display_name`
    ),
    selectRows<MessagePushSubscription>(
      'message_push_subscriptions',
      `user_id=eq.${encodeURIComponent(message.recipient_id)}&select=push_endpoint,platform,subscription`
    ),
  ]);
  if (!preferences[0]?.enabled) {
    return jsonResponse({ sent: 0, skipped: 'Notifications are disabled.' });
  }
  if (subscriptions.length === 0) {
    return jsonResponse({ sent: 0, skipped: 'No registered devices.' });
  }

  const senderName = senders[0]?.display_name || 'Someone';
  const notification = {
    title: 'New private message',
    body: `${senderName} sent you a message.`,
    tag: message.id,
    data: {
      type: 'direct_message',
      senderId: message.sender_id,
      recipientId: message.recipient_id,
    },
  };
  const results = await Promise.allSettled(
    subscriptions.map((subscription) =>
      subscription.platform === 'web'
        ? sendWebPush(subscription, notification)
        : sendExpoPush(subscription, notification)
    )
  );
  const failures = results.filter((result) => result.status === 'rejected');
  for (const failure of failures) {
    if (failure.status === 'rejected') {
      console.error('Direct-message push delivery failed:', failure.reason);
    }
  }
  if (failures.length > 0) {
    return jsonResponse(
      { sent: results.length - failures.length, failed: failures.length },
      500
    );
  }
  return jsonResponse({ sent: results.length });
});
