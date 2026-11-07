const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEDIA_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['video/mp4', 'mp4'],
  ['video/quicktime', 'mov'],
  ['video/webm', 'webm'],
  ['video/x-m4v', 'm4v'],
]);

class MediaTooLargeError extends Error {}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowedOrigins = (env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && !allowedOrigins.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-KasiVibe-Owner-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function getPublicBase(env) {
  const base = new URL(env.R2_PUBLIC_BASE_URL);
  if (base.protocol !== 'https:') {
    throw new Error('R2_PUBLIC_BASE_URL must use HTTPS.');
  }
  return base;
}

async function authenticate(request, env) {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return { error: 'Sign in to upload or remove post media.', status: 401 };
  }

  const response = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: authorization,
    },
  });
  if (!response.ok) {
    return { error: 'Your Supabase session is invalid or expired.', status: 401 };
  }

  const user = await response.json();
  if (!UUID_PATTERN.test(user.id || '')) {
    return { error: 'Supabase returned an invalid user identity.', status: 401 };
  }
  return { user };
}

function requireOwner(user, ownerId) {
  if (!UUID_PATTERN.test(ownerId || '')) {
    return { error: 'A valid media owner ID is required.', status: 400 };
  }
  if (ownerId.toLowerCase() !== user.id.toLowerCase() && user.app_metadata?.role !== 'admin') {
    return { error: 'You cannot manage media for this account.', status: 403 };
  }
  return { ownerId: ownerId.toLowerCase() };
}

function withUploadLimit(body) {
  let uploadedBytes = 0;
  const limitedBody = body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        uploadedBytes += chunk.byteLength;
        if (uploadedBytes > MAX_UPLOAD_BYTES) {
          throw new MediaTooLargeError('Media files must be 50 MB or smaller.');
        }
        controller.enqueue(chunk);
      },
    })
  );
  return { body: limitedBody, getUploadedBytes: () => uploadedBytes };
}

async function handleUpload(request, env, user, headers) {
  const type = (request.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
  const extension = MEDIA_TYPES.get(type);
  if (!extension) {
    return jsonResponse({ error: 'This media format is not supported.' }, 415, headers);
  }

  const declaredLength = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
    return jsonResponse({ error: 'Media files must be 50 MB or smaller.' }, 413, headers);
  }
  if (!request.body) {
    return jsonResponse({ error: 'The upload did not include a file.' }, 400, headers);
  }

  const requestedOwnerId = request.headers.get('X-KasiVibe-Owner-Id') || user.id;
  const owner = requireOwner(user, requestedOwnerId);
  if (owner.error) return jsonResponse({ error: owner.error }, owner.status, headers);

  const key = `posts/${owner.ownerId}/${crypto.randomUUID()}.${extension}`;
  const limitedBody = withUploadLimit(request.body);
  try {
    await env.POST_MEDIA.put(key, limitedBody.body, {
      httpMetadata: {
        contentType: type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
  } catch (error) {
    if (error instanceof MediaTooLargeError) {
      return jsonResponse({ error: error.message }, 413, headers);
    }
    throw error;
  }

  if (limitedBody.getUploadedBytes() === 0) {
    await env.POST_MEDIA.delete(key);
    return jsonResponse({ error: 'The selected media file is empty.' }, 400, headers);
  }

  const base = getPublicBase(env);
  const publicUrl = `${base.origin}${base.pathname.replace(/\/+$/, '')}/${key}`;
  return jsonResponse({ url: publicUrl }, 201, headers);
}

function getOwnedMediaKey(mediaUrl, env, user) {
  let asset;
  try {
    asset = new URL(mediaUrl);
  } catch {
    return { error: 'A valid R2 media URL is required.', status: 400 };
  }

  const base = getPublicBase(env);
  const basePath = base.pathname.replace(/\/+$/, '');
  if (
    asset.origin !== base.origin ||
    !asset.pathname.startsWith(`${basePath}/posts/`)
  ) {
    return { error: 'The media URL does not belong to KasiVibe R2 storage.', status: 400 };
  }

  let key;
  try {
    key = decodeURIComponent(asset.pathname.slice(basePath.length + 1));
  } catch {
    return { error: 'The media URL is invalid.', status: 400 };
  }

  const match = key.match(
    /^posts\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(jpg|png|webp|mp4|mov|webm|m4v)$/i
  );
  if (!match || !UUID_PATTERN.test(match[1]) || !UUID_PATTERN.test(match[2])) {
    return { error: 'The media URL is invalid.', status: 400 };
  }
  if (
    match[1].toLowerCase() !== user.id.toLowerCase() &&
    user.app_metadata?.role !== 'admin'
  ) {
    return { error: 'You cannot remove media for this account.', status: 403 };
  }
  return { key };
}

async function handleDelete(request, env, user, headers) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'The delete request must contain valid JSON.' }, 400, headers);
  }

  const media = getOwnedMediaKey(payload?.url, env, user);
  if (media.error) return jsonResponse({ error: media.error }, media.status, headers);
  await env.POST_MEDIA.delete(media.key);
  return jsonResponse({ success: true }, 200, headers);
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    if (!headers) {
      return jsonResponse({ error: 'This origin is not allowed.' }, 403, {});
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/media') {
      return jsonResponse({ error: 'Route not found.' }, 404, headers);
    }
    if (request.method !== 'POST' && request.method !== 'DELETE') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !env.R2_PUBLIC_BASE_URL) {
      return jsonResponse({ error: 'R2 media storage is not configured.' }, 503, headers);
    }

    try {
      const auth = await authenticate(request, env);
      if (auth.error) return jsonResponse({ error: auth.error }, auth.status, headers);
      return request.method === 'POST'
        ? await handleUpload(request, env, auth.user, headers)
        : await handleDelete(request, env, auth.user, headers);
    } catch (error) {
      console.error('KasiVibe R2 media request failed.', error);
      return jsonResponse({ error: 'Could not process the media request.' }, 500, headers);
    }
  },
};
