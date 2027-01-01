interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  AI_CONFIG: KVNamespaceLike;
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS?: string;
  ADMIN_EMAILS?: string;
}

interface AuthUser {
  uid: string;
  email: string;
  token: string;
}

interface StoredAiConfig {
  apiKey: string;
  model: string;
  updatedAt: number;
  updatedBy: string;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
  alg?: string;
}

const KV_AI_CONFIG_KEY = 'ai_config';
const DEFAULT_MODEL = 'auto';
const JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const FREE_TIER_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
] as const;

const EXTRACTION_PROMPT = `You are a precise music transcription assistant for a guitar chord & lyric app.
Analyze the attached guitar chord sheet photo and return ONLY a single valid JSON object matching this exact schema:
{
  "title": string,
  "artist": string,
  "originalKey": string,
  "content": string
}

Strict rules:
1. Transcribe ALL lyrics accurately in their original language (Thai, English, or mixed). Do NOT translate. Pay extra attention to Thai tone marks and vowels.
2. Ignore website watermarks, URLs (such as "www.chordtabs.in.th"), page numbers, and background clef/logo graphics.
3. Format "content" in inline ChordPro: place each [Chord] immediately BEFORE the exact character or syllable it sits directly above in the image. Use ASCII "#" and "b" (not ♯/♭).
4. Use clean section headers on their own line: [Intro], [Verse 1], [Verse 2], [Hook], [Instrumental], [Bridge], [Outro].
5. Convert instrumental lines like "Intro / A B / G#m C#m / F#m B / E B /" or "Instru / E C#m / F#m B /" into [Intro] or [Instrumental] sections with bracketed chords separated by slashes, e.g. "[A] [B] / [G#m] [C#m] / [F#m] [B] / [E] [B]".
6. When a section starts with "*" (a hook/chorus marker), label it [Hook]. When "(*)" appears later as a repeat marker, expand it with the full chords and lyrics of that [Hook] section so players do not need to scroll back.
7. Detect "originalKey" from the chord progression (e.g. "E", "G", "Am", "F", "C", "Dm"). Use a standard major or minor key name.
8. If the song title or artist is visible in the image or clearly recognizable from well-known lyrics, fill them in; otherwise use an empty string "".
9. Output valid JSON only, with newlines escaped as "\\n" inside "content".`;

let cachedJwks: { keys: JwkKey[]; expiresAt: number } | null = null;

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  if (!origin) return {};

  const allowedList = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (!isLocal && !allowedList.includes(origin)) {
    return {};
  }

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  status: number,
  body: unknown,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(input: string): T {
  const text = new TextDecoder().decode(base64UrlToUint8Array(input));
  return JSON.parse(text) as T;
}

async function fetchJwks(forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }

  const res = await fetch(JWKS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Google public keys.');
  }

  const cacheControl = res.headers.get('Cache-Control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;

  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedJwks = { keys, expiresAt: now + Math.max(60_000, ttlMs) };
  return keys;
}

async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<{ uid: string; email: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token.');
  }
  const [headerPart, payloadPart, sigPart] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerPart);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing kid.');
  }

  let keys = await fetchJwks(false);
  let matchingKey = keys.find((k) => k.kid === header.kid);
  if (!matchingKey) {
    keys = await fetchJwks(true);
    matchingKey = keys.find((k) => k.kid === header.kid);
  }
  if (!matchingKey) {
    throw new Error('Matching signing key not found.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    matchingKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signedBytes = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const signatureBytes = base64UrlToUint8Array(sigPart);
  const isValid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signedBytes
  );
  if (!isValid) {
    throw new Error('Invalid token signature.');
  }

  const payload = decodeBase64UrlJson<{
    sub?: string;
    aud?: string;
    iss?: string;
    exp?: number;
    iat?: number;
    email?: string;
  }>(payloadPart);

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Invalid audience.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Invalid issuer.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Token issued in the future.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
  };
}

async function authenticate(request: Request, env: Env): Promise<AuthUser | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !env.FIREBASE_PROJECT_ID) return null;

  try {
    const decoded = await verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID);
    return { ...decoded, token };
  } catch {
    return null;
  }
}

async function isAdminUser(user: AuthUser, env: Env): Promise<boolean> {
  if (!user.email) return false;

  const envAdmins = (env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (envAdmins.includes(user.email)) {
    return true;
  }

  // Reuses existing Firestore rules (users can read only their own /admins/{email} doc)
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    env.FIREBASE_PROJECT_ID
  )}/databases/(default)/documents/admins/${encodeURIComponent(user.email)}`;

  try {
    const res = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
  }
  return '••••••••';
}

async function readStoredConfig(env: Env): Promise<StoredAiConfig | null> {
  try {
    const raw = await env.AI_CONFIG.get(KV_AI_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAiConfig>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : DEFAULT_MODEL,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
    };
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = buildCorsHeaders(request, env);
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    // ---------- GET /api/ai/status (any signed-in user) ----------
    if (path === '/api/ai/status' && method === 'GET') {
      const user = await authenticate(request, env);
      if (!user) return jsonResponse(401, { error: 'Authentication required.' }, cors);

      const config = await readStoredConfig(env);
      const configured = Boolean(config?.apiKey);
      return jsonResponse(
        200,
        {
          configured,
          model: config?.model || DEFAULT_MODEL,
          updatedAt: config?.updatedAt ?? null,
        },
        cors
      );
    }

    // ---------- GET /api/admin/ai-settings (admin only) ----------
    if (path === '/api/admin/ai-settings' && method === 'GET') {
      const user = await authenticate(request, env);
      if (!user) return jsonResponse(401, { error: 'Authentication required.' }, cors);
      if (!(await isAdminUser(user, env))) {
        return jsonResponse(403, { error: 'Access denied. Admin privileges required.' }, cors);
      }

      const config = await readStoredConfig(env);
      const key = config?.apiKey || '';
      return jsonResponse(
        200,
        {
          configured: Boolean(key),
          maskedKey: key ? maskApiKey(key) : null,
          model: config?.model || DEFAULT_MODEL,
          updatedAt: config?.updatedAt ?? null,
          updatedBy: config?.updatedBy || null,
        },
        cors
      );
    }

    // ---------- PUT /api/admin/ai-settings (admin only) ----------
    if (path === '/api/admin/ai-settings' && method === 'PUT') {
      const user = await authenticate(request, env);
      if (!user) return jsonResponse(401, { error: 'Authentication required.' }, cors);
      if (!(await isAdminUser(user, env))) {
        return jsonResponse(403, { error: 'Access denied. Admin privileges required.' }, cors);
      }

      let body: { apiKey?: unknown; model?: unknown; clearKey?: unknown } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return jsonResponse(400, { error: 'Invalid JSON request body.' }, cors);
      }

      const now = Date.now();
      if (body.clearKey === true) {
        await env.AI_CONFIG.delete(KV_AI_CONFIG_KEY);
        return jsonResponse(
          200,
          {
            configured: false,
            maskedKey: null,
            model: DEFAULT_MODEL,
            updatedAt: now,
            updatedBy: user.email,
          },
          cors
        );
      }

      const existing = await readStoredConfig(env);
      const incomingKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      const nextKey = incomingKey || existing?.apiKey || '';
      if (!nextKey) {
        return jsonResponse(400, { error: 'Please provide a valid Gemini API key.' }, cors);
      }

      const incomingModel = typeof body.model === 'string' ? body.model.trim() : '';
      const nextModel = incomingModel || existing?.model || DEFAULT_MODEL;

      const record: StoredAiConfig = {
        apiKey: nextKey,
        model: nextModel,
        updatedAt: now,
        updatedBy: user.email,
      };
      await env.AI_CONFIG.put(KV_AI_CONFIG_KEY, JSON.stringify(record));

      return jsonResponse(
        200,
        {
          configured: true,
          maskedKey: maskApiKey(nextKey),
          model: nextModel,
          updatedAt: now,
          updatedBy: user.email,
        },
        cors
      );
    }

    // ---------- POST /api/admin/ai-models (admin only) ----------
    if (path === '/api/admin/ai-models' && method === 'POST') {
      const user = await authenticate(request, env);
      if (!user) return jsonResponse(401, { error: 'Authentication required.' }, cors);
      if (!(await isAdminUser(user, env))) {
        return jsonResponse(403, { error: 'Access denied. Admin privileges required.' }, cors);
      }

      let body: { apiKey?: unknown } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        // Optional body
      }

      let key = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      if (!key) {
        const existing = await readStoredConfig(env);
        key = existing?.apiKey || '';
      }
      if (!key) {
        return jsonResponse(400, { error: 'Enter or save a Gemini API key first.' }, cors);
      }

      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        headers: { 'x-goog-api-key': key },
      });

      if (!response.ok) {
        let apiMsg = '';
        try {
          const errBody = (await response.json()) as { error?: { message?: string } };
          apiMsg = errBody.error?.message || '';
        } catch {
          // Ignore parse errors
        }
        return jsonResponse(
          response.status === 401 || response.status === 403 ? 400 : 502,
          {
            error: apiMsg
              ? `Could not list models (${response.status}): ${apiMsg}`
              : `Could not list models (${response.status}). Check your API key.`,
          },
          cors
        );
      }

      const payload = (await response.json()) as {
        models?: Array<{
          name?: string;
          displayName?: string;
          supportedGenerationMethods?: string[];
        }>;
      };

      const excluded = /(tts|audio|image|thinking|live|2\.0)/i;
      const discovered: Array<{ id: string; label: string }> = [];

      for (const m of payload.models || []) {
        const methods = m.supportedGenerationMethods || [];
        if (!methods.includes('generateContent')) continue;
        const rawId = (m.name || '').replace(/^models\//, '').trim();
        if (!rawId.startsWith('gemini-') || !/flash/i.test(rawId) || excluded.test(rawId)) {
          continue;
        }
        discovered.push({
          id: rawId,
          label: m.displayName ? `${m.displayName} (${rawId})` : rawId,
        });
      }

      discovered.sort((a, b) => a.id.localeCompare(b.id));
      return jsonResponse(200, { models: discovered }, cors);
    }

    // ---------- POST /api/ai/extract-song (any signed-in user) ----------
    if (path === '/api/ai/extract-song' && method === 'POST') {
      const user = await authenticate(request, env);
      if (!user) return jsonResponse(401, { error: 'Authentication required.' }, cors);

      const config = await readStoredConfig(env);
      const apiKey = config?.apiKey || '';
      if (!apiKey) {
        return jsonResponse(
          503,
          { error: 'AI feature is not configured yet. Please contact an administrator.' },
          cors
        );
      }

      let body: {
        base64?: unknown;
        mimeType?: unknown;
        titleHint?: unknown;
        artistHint?: unknown;
      } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        return jsonResponse(400, { error: 'Invalid JSON request body.' }, cors);
      }

      const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const titleHint = typeof body.titleHint === 'string' ? body.titleHint.trim() : '';
      const artistHint = typeof body.artistHint === 'string' ? body.artistHint.trim() : '';

      if (!base64 || !mimeType.startsWith('image/')) {
        return jsonResponse(400, { error: 'Please provide a valid image payload.' }, cors);
      }
      if (base64.length > 10_000_000) {
        return jsonResponse(
          413,
          { error: 'Image is too large. Please upload a smaller image.' },
          cors
        );
      }

      const hintLines: string[] = [];
      if (titleHint) hintLines.push(`User-provided title: ${titleHint}`);
      if (artistHint) hintLines.push(`User-provided artist: ${artistHint}`);
      const promptText =
        hintLines.length > 0 ? `${EXTRACTION_PROMPT}\n\n${hintLines.join('\n')}` : EXTRACTION_PROMPT;

      const requestedModel = config?.model || DEFAULT_MODEL;
      const candidateModels =
        requestedModel === 'auto' ? [...FREE_TIER_FALLBACK_MODELS] : [requestedModel];

      let lastErrorMessage = 'No available free-tier Gemini model could process this image.';

      for (let i = 0; i < candidateModels.length; i++) {
        const candidate = candidateModels[i];
        const hasNext = i < candidateModels.length - 1;
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          candidate
        )}:generateContent`;

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: promptText },
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: base64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
        });

        if (!response.ok) {
          let apiMsg = '';
          try {
            const errBody = (await response.json()) as { error?: { message?: string } };
            apiMsg = errBody.error?.message || '';
          } catch {
            // Ignore parse errors
          }

          if (response.status === 401 || response.status === 403) {
            return jsonResponse(
              502,
              {
                error:
                  'AI API key configured by admin is invalid or lacks permission. Please contact an administrator.',
              },
              cors
            );
          }

          if (hasNext && (response.status === 404 || response.status === 429)) {
            lastErrorMessage = apiMsg
              ? `${candidate} (${response.status}): ${apiMsg}`
              : `${candidate} returned ${response.status}`;
            continue;
          }

          if (response.status === 400) {
            return jsonResponse(
              400,
              {
                error: apiMsg
                  ? `AI request error (400): ${apiMsg}`
                  : 'Invalid image request sent to AI service.',
              },
              cors
            );
          }

          if (response.status === 429) {
            return jsonResponse(
              429,
              { error: 'AI free-tier rate limit reached. Wait a few seconds and try again.' },
              cors
            );
          }

          return jsonResponse(
            502,
            {
              error: apiMsg
                ? `AI service error (${response.status}) on ${candidate}: ${apiMsg}`
                : `AI service failed (${response.status}) on ${candidate}.`,
            },
            cors
          );
        }

        const data = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };

        const rawText =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('')
            .trim() || '';

        if (!rawText) {
          if (hasNext) {
            lastErrorMessage = `Model ${candidate} returned an empty response.`;
            continue;
          }
          return jsonResponse(
            502,
            { error: 'AI returned an empty response for this photo. Try a clearer image.' },
            cors
          );
        }

        return jsonResponse(200, { rawText, usedModel: candidate }, cors);
      }

      return jsonResponse(502, { error: lastErrorMessage }, cors);
    }

    return jsonResponse(404, { error: 'Not found.' }, cors);
  },
};
