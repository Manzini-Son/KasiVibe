const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_POSTER_BYTES = 5 * 1024 * 1024;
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
class InvalidMediaContentError extends Error {}

function validateMediaMagicBytes(bytes, type) {
  if (bytes.length < 12) return false;
  if (type === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (type === 'image/webp') {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (
    type === 'video/mp4' ||
    type === 'video/quicktime' ||
    type === 'video/x-m4v'
  ) {
    const brand = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    return brand === 'ftyp' || brand === 'moov' || brand === 'wide' || brand === 'skip';
  }
  if (type === 'video/webm') {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }
  return true;
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowedOrigins = (env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  if (origin && !allowedOrigins.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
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

function getVideoMedia(mediaUrl, env) {
  let asset;
  try {
    asset = new URL(mediaUrl);
  } catch {
    return { error: 'A valid R2 video URL is required.', status: 400 };
  }

  const base = getPublicBase(env);
  const basePath = base.pathname.replace(/\/+$/, '');
  if (
    asset.protocol !== 'https:' ||
    asset.username ||
    asset.password ||
    asset.origin !== base.origin ||
    !asset.pathname.startsWith(`${basePath}/posts/`)
  ) {
    return { error: 'The video URL does not belong to KasiVibe R2 storage.', status: 400 };
  }

  let key;
  try {
    key = decodeURIComponent(asset.pathname.slice(basePath.length + 1));
  } catch {
    return { error: 'The video URL is invalid.', status: 400 };
  }

  const match = key.match(
    /^posts\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(mp4|mov|webm|m4v)$/i
  );
  if (!match || !UUID_PATTERN.test(match[1]) || !UUID_PATTERN.test(match[2])) {
    return { error: 'The video URL is invalid.', status: 400 };
  }
  return {
    key,
    posterKey: `posters/${match[1].toLowerCase()}/${match[2].toLowerCase()}.jpg`,
  };
}

function posterCacheKey(request, posterKey) {
  const url = new URL(request.url);
  url.pathname = '/media/thumbnail';
  url.search = '';
  url.searchParams.set('key', posterKey);
  return new Request(url, { method: 'GET' });
}

function addCorsHeaders(response, headers) {
  const responseHeaders = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) {
    responseHeaders.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}

async function extractVideoPoster(env, key, time) {
  const video = await env.POST_MEDIA.get(key);
  if (!video) throw new Error('The video file was not found in R2.');

  const transformed = env.MEDIA.input(video.body)
    .transform({ width: 640, height: 360, fit: 'cover' })
    .output({ mode: 'frame', time, format: 'jpg' });
  const response = await transformed.response();
  if (!response.ok) {
    throw new Error(`Cloudflare could not extract a frame (HTTP ${response.status}).`);
  }

  const poster = await response.arrayBuffer();
  if (poster.byteLength === 0 || poster.byteLength > MAX_VIDEO_POSTER_BYTES) {
    throw new Error('Cloudflare returned an invalid video poster image.');
  }
  return poster;
}

async function handleThumbnail(request, env, headers) {
  const mediaUrl = new URL(request.url).searchParams.get('url');
  if (!mediaUrl) {
    return jsonResponse({ error: 'A video URL is required.' }, 400, headers);
  }

  const media = getVideoMedia(mediaUrl, env);
  if (media.error) return jsonResponse({ error: media.error }, media.status, headers);

  const cache = caches.default;
  const cacheKey = posterCacheKey(request, media.posterKey);
  const cached = await cache.match(cacheKey);
  if (cached) return addCorsHeaders(cached, headers);

  const cacheControl = 'public, max-age=3600';
  const storedPoster = await env.POST_MEDIA.get(media.posterKey);
  if (storedPoster) {
    const response = new Response(storedPoster.body, {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      },
    });
    await cache.put(cacheKey, response.clone());
    return addCorsHeaders(response, headers);
  }

  let poster;
  try {
    poster = await extractVideoPoster(env, media.key, '1s');
  } catch (firstFrameError) {
    try {
      poster = await extractVideoPoster(env, media.key, '0s');
    } catch (fallbackError) {
      console.error('Could not generate the video poster.', firstFrameError, fallbackError);
      return jsonResponse({ error: 'Could not generate a poster for this video.' }, 422, headers);
    }
  }

  await env.POST_MEDIA.put(media.posterKey, poster, {
    httpMetadata: {
      contentType: 'image/jpeg',
      cacheControl,
    },
  });
  const response = new Response(poster, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
  await cache.put(cacheKey, response.clone());
  return addCorsHeaders(response, headers);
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
  if (user.is_anonymous) {
    return { error: 'Anonymous test accounts cannot upload post media. Please create an account.', status: 403 };
  }
  if (!UUID_PATTERN.test(ownerId || '')) {
    return { error: 'A valid media owner ID is required.', status: 400 };
  }
  if (ownerId.toLowerCase() !== user.id.toLowerCase() && user.app_metadata?.role !== 'admin') {
    return { error: 'You cannot manage media for this account.', status: 403 };
  }
  return { ownerId: ownerId.toLowerCase() };
}

function withUploadLimit(body, type) {
  let uploadedBytes = 0;
  const mediaHeader = new Uint8Array(12);
  let mediaHeaderBytes = 0;
  let mediaHeaderInspected = false;
  const limitedBody = body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        if (!mediaHeaderInspected) {
          const bytesToCopy = Math.min(mediaHeader.length - mediaHeaderBytes, chunk.byteLength);
          mediaHeader.set(chunk.subarray(0, bytesToCopy), mediaHeaderBytes);
          mediaHeaderBytes += bytesToCopy;
          if (mediaHeaderBytes === mediaHeader.length) {
            mediaHeaderInspected = true;
          }
          if (mediaHeaderInspected && !validateMediaMagicBytes(mediaHeader, type)) {
            throw new InvalidMediaContentError('The uploaded file content does not match the declared media format.');
          }
        }
        uploadedBytes += chunk.byteLength;
        if (uploadedBytes > MAX_UPLOAD_BYTES) {
          throw new MediaTooLargeError('Media files must be 50 MB or smaller.');
        }
        controller.enqueue(chunk);
      },
      flush() {
        if (uploadedBytes > 0 && !mediaHeaderInspected) {
          throw new InvalidMediaContentError('The uploaded file content does not match the declared media format.');
        }
      },
    })
  );
  return { body: limitedBody, getUploadedBytes: () => uploadedBytes };
}

async function readUploadBody(body, type) {
  const reader = body.getReader();
  const chunks = [];
  const mediaHeader = new Uint8Array(12);
  let mediaHeaderBytes = 0;
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_UPLOAD_BYTES) {
        throw new MediaTooLargeError('Media files must be 50 MB or smaller.');
      }

      if (mediaHeaderBytes < mediaHeader.length) {
        const bytesToCopy = Math.min(mediaHeader.length - mediaHeaderBytes, value.byteLength);
        mediaHeader.set(value.subarray(0, bytesToCopy), mediaHeaderBytes);
        mediaHeaderBytes += bytesToCopy;
        if (
          mediaHeaderBytes === mediaHeader.length &&
          !validateMediaMagicBytes(mediaHeader, type)
        ) {
          throw new InvalidMediaContentError('The uploaded file content does not match the declared media format.');
        }
      }
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel(error);
    throw error;
  } finally {
    reader.releaseLock();
  }

  if (totalBytes > 0 && mediaHeaderBytes < mediaHeader.length) {
    throw new InvalidMediaContentError('The uploaded file content does not match the declared media format.');
  }

  return new Blob(chunks);
}

async function handleUpload(request, env, user, headers) {
  const type = (request.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
  const extension = MEDIA_TYPES.get(type);
  if (!extension) {
    return jsonResponse({ error: 'This media format is not supported.' }, 415, headers);
  }

  const contentLength = request.headers.get('Content-Length');
  const declaredLength = contentLength === null ? null : Number(contentLength);
  if (
    declaredLength !== null &&
    (!Number.isSafeInteger(declaredLength) || declaredLength < 0)
  ) {
    return jsonResponse({ error: 'The upload has an invalid Content-Length.' }, 400, headers);
  }
  if (declaredLength !== null && declaredLength > MAX_UPLOAD_BYTES) {
    return jsonResponse({ error: 'Media files must be 50 MB or smaller.' }, 413, headers);
  }
  if (!request.body) {
    return jsonResponse({ error: 'The upload did not include a file.' }, 400, headers);
  }

  const requestedOwnerId = request.headers.get('X-KasiVibe-Owner-Id') || user.id;
  const owner = requireOwner(user, requestedOwnerId);
  if (owner.error) return jsonResponse({ error: owner.error }, owner.status, headers);

  const key = `posts/${owner.ownerId}/${crypto.randomUUID()}.${extension}`;
  let uploadedBytes = 0;
  try {
    const options = {
      httpMetadata: {
        contentType: type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    };

    if (declaredLength === null) {
      const bytes = await readUploadBody(request.body, type);
      uploadedBytes = bytes.size;
      await env.POST_MEDIA.put(key, bytes, options);
    } else {
      const limitedBody = withUploadLimit(request.body, type);
      const fixedLength = new FixedLengthStream(declaredLength);
      const writePromise = env.POST_MEDIA.put(key, fixedLength.readable, options);
      await Promise.all([
        limitedBody.body.pipeTo(fixedLength.writable),
        writePromise,
      ]);
      uploadedBytes = limitedBody.getUploadedBytes();
    }
  } catch (error) {
    if (error instanceof InvalidMediaContentError) {
      return jsonResponse({ error: error.message }, 400, headers);
    }
    if (error instanceof MediaTooLargeError) {
      return jsonResponse({ error: error.message }, 413, headers);
    }
    throw error;
  }

  if (uploadedBytes === 0) {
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
  const video = media.key.match(
    /^posts\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(mp4|mov|webm|m4v)$/i
  );
  if (video && UUID_PATTERN.test(video[1]) && UUID_PATTERN.test(video[2])) {
    const posterKey = `posters/${video[1].toLowerCase()}/${video[2].toLowerCase()}.jpg`;
    await env.POST_MEDIA.delete(posterKey);
    await caches.default.delete(posterCacheKey(request, posterKey));
  }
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
    if (url.pathname === '/media/thumbnail') {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'Method not allowed.' }, 405, headers);
      }
      if (!env.R2_PUBLIC_BASE_URL || !env.POST_MEDIA || !env.MEDIA) {
        return jsonResponse({ error: 'Video poster generation is not configured.' }, 503, headers);
      }
      try {
        return await handleThumbnail(request, env, headers);
      } catch (error) {
        console.error('KasiVibe video poster request failed.', error);
        return jsonResponse({ error: 'Could not generate a poster for this video.' }, 500, headers);
      }
    }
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
