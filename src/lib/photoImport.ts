import {
  ALL_KEYS,
  convertPlainTextToChordPro,
  isChordToken,
  normalizeAccidentals,
} from './chords';
import { auth, isFirebaseConfigured } from './firebase';

export const DEFAULT_GEMINI_MODEL = 'auto';

export const FREE_TIER_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-3-flash-preview',
] as const;

export const GEMINI_MODELS = [
  { id: 'auto', label: 'Auto — Best Free-Tier Model (Recommended)' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Free Tier — High Quota)' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Free Tier)' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (Free Tier)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview (Free Tier)' },
] as const;

export interface AiPublicStatus {
  configured: boolean;
  model: string;
  updatedAt: number | null;
}

export interface AdminAiSettings extends AiPublicStatus {
  maskedKey: string | null;
  updatedBy: string | null;
}

export interface ExtractedSongData {
  title: string;
  artist: string;
  originalKey: string;
  content: string;
  usedModel?: string;
}

export interface ExtractOptions {
  titleHint?: string;
  artistHint?: string;
}

export interface ParseResponseOptions {
  fallbackFileName?: string;
  titleHint?: string;
  artistHint?: string;
}

const DEMO_GLOBAL_AI_KEY = 'cordweb_demo_global_ai_settings_v1';

interface DemoGlobalAiRecord {
  configured: boolean;
  maskedKey: string | null;
  model: string;
  updatedAt: number | null;
  updatedBy: string | null;
}

function maskKeyForDemo(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length >= 10) {
    return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
  }
  return '••••••••';
}

function readDemoGlobalAi(): DemoGlobalAiRecord {
  try {
    const raw = localStorage.getItem(DEMO_GLOBAL_AI_KEY);
    if (!raw) {
      return { configured: false, maskedKey: null, model: DEFAULT_GEMINI_MODEL, updatedAt: null, updatedBy: null };
    }
    const parsed = JSON.parse(raw) as Partial<DemoGlobalAiRecord>;
    return {
      configured: Boolean(parsed.configured),
      maskedKey: typeof parsed.maskedKey === 'string' ? parsed.maskedKey : null,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : DEFAULT_GEMINI_MODEL,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : null,
      updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : null,
    };
  } catch {
    return { configured: false, maskedKey: null, model: DEFAULT_GEMINI_MODEL, updatedAt: null, updatedBy: null };
  }
}

function writeDemoGlobalAi(record: DemoGlobalAiRecord): void {
  localStorage.setItem(DEMO_GLOBAL_AI_KEY, JSON.stringify(record));
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use this feature.');
  }
  const token = await currentUser.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

function getAiApiBaseUrl(): string {
  return (import.meta.env.VITE_AI_API_URL || '').trim().replace(/\/+$/, '');
}

/**
 * Returns true when running in Demo Mode or when VITE_AI_API_URL points to the deployed free Worker.
 */
export function isAiBackendConfigured(): boolean {
  return !isFirebaseConfigured || Boolean(getAiApiBaseUrl());
}

function buildApiUrl(path: string): string {
  const base = getAiApiBaseUrl();
  if (base) {
    return `${base}${path}`;
  }
  if (!isFirebaseConfigured) {
    return path;
  }
  throw new Error(
    'AI backend URL (VITE_AI_API_URL) is not configured yet. Deploy the free Cloudflare Worker in worker/ first.'
  );
}

async function parseApiError(response: Response, fallback: string): Promise<string> {
  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      // Ignore parse failures
    }
  }
  if (response.status === 404) {
    return 'AI backend endpoint not found. Check VITE_AI_API_URL and deploy the free Cloudflare Worker.';
  }
  return `${fallback} (${response.status})`;
}

/**
 * Checks whether the global AI API key has been configured by an Admin.
 * Safe to call from any signed-in user; never exposes the API key.
 */
export async function getAiStatus(): Promise<AiPublicStatus> {
  if (!isFirebaseConfigured) {
    const demo = readDemoGlobalAi();
    return {
      configured: demo.configured,
      model: demo.model,
      updatedAt: demo.updatedAt,
    };
  }

  if (!getAiApiBaseUrl()) {
    return {
      configured: false,
      model: DEFAULT_GEMINI_MODEL,
      updatedAt: null,
    };
  }

  try {
    const headers = await getAuthHeaders();
    const response = await fetch(buildApiUrl('/api/ai/status'), { headers });
    if (response.ok) {
      const data = (await response.json()) as Partial<AiPublicStatus>;
      return {
        configured: Boolean(data.configured),
        model: typeof data.model === 'string' && data.model ? data.model : DEFAULT_GEMINI_MODEL,
        updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
      };
    }
  } catch {
    // Treat as unconfigured if Worker is unreachable
  }

  return {
    configured: false,
    model: DEFAULT_GEMINI_MODEL,
    updatedAt: null,
  };
}

/**
 * Fetches global AI configuration metadata for the Admin Settings page.
 * Returns only a masked key; enforced server-side as Admin-only (403 otherwise).
 */
export async function getAdminAiSettings(): Promise<AdminAiSettings> {
  if (!isFirebaseConfigured) {
    return readDemoGlobalAi();
  }

  const headers = await getAuthHeaders();
  const response = await fetch(buildApiUrl('/api/admin/ai-settings'), { headers });
  if (!response.ok) {
    throw new Error(await parseApiError(response, 'Failed to load AI settings'));
  }
  const data = (await response.json()) as Partial<AdminAiSettings>;
  return {
    configured: Boolean(data.configured),
    maskedKey: typeof data.maskedKey === 'string' ? data.maskedKey : null,
    model: typeof data.model === 'string' && data.model ? data.model : DEFAULT_GEMINI_MODEL,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : null,
  };
}

/**
 * Updates global AI configuration via the Admin-only backend endpoint.
 */
export async function saveAdminAiSettings(input: {
  apiKey?: string;
  model?: string;
  clearKey?: boolean;
}): Promise<AdminAiSettings> {
  if (!isFirebaseConfigured) {
    const existing = readDemoGlobalAi();
    const now = Date.now();
    if (input.clearKey) {
      const cleared: DemoGlobalAiRecord = {
        configured: false,
        maskedKey: null,
        model: DEFAULT_GEMINI_MODEL,
        updatedAt: now,
        updatedBy: 'demo-admin@cordweb.local',
      };
      writeDemoGlobalAi(cleared);
      return cleared;
    }
    const nextMasked = input.apiKey?.trim() ? maskKeyForDemo(input.apiKey) : existing.maskedKey;
    if (!nextMasked) {
      throw new Error('Please provide a valid Gemini API key.');
    }
    const next: DemoGlobalAiRecord = {
      configured: true,
      maskedKey: nextMasked,
      model: input.model?.trim() || existing.model || DEFAULT_GEMINI_MODEL,
      updatedAt: now,
      updatedBy: 'demo-admin@cordweb.local',
    };
    writeDemoGlobalAi(next);
    return next;
  }

  const headers = await getAuthHeaders();
  const response = await fetch(buildApiUrl('/api/admin/ai-settings'), {
    method: 'PUT',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await parseApiError(response, 'Failed to save AI settings'));
  }

  const data = (await response.json()) as Partial<AdminAiSettings>;
  return {
    configured: Boolean(data.configured),
    maskedKey: typeof data.maskedKey === 'string' ? data.maskedKey : null,
    model: typeof data.model === 'string' && data.model ? data.model : DEFAULT_GEMINI_MODEL,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : null,
  };
}

/**
 * Discovers active Flash / Flash-Lite models via the Admin-only backend endpoint.
 */
export async function checkAdminAiModels(
  apiKey?: string
): Promise<Array<{ id: string; label: string }>> {
  if (!isFirebaseConfigured) {
    return GEMINI_MODELS.filter((m) => m.id !== 'auto').map((m) => ({
      id: m.id,
      label: m.label,
    }));
  }

  const headers = await getAuthHeaders();
  const response = await fetch(buildApiUrl('/api/admin/ai-models'), {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ apiKey: apiKey?.trim() || undefined }),
  });

  if (!response.ok) {
    throw new Error(await parseApiError(response, 'Could not list models'));
  }

  const payload = (await response.json()) as {
    models?: Array<{ id: string; label: string }>;
  };
  return Array.isArray(payload.models) ? payload.models : [];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBase64(dataUrl: string): { base64: string; mimeType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    throw new Error('Invalid image data URL.');
  }
  return { mimeType: match[1], base64: match[2] };
}

/**
 * Resizes large photos via Canvas so uploads stay fast while keeping Thai vowels
 * and chord accidentals crisp. Falls back to raw base64 if Canvas decoding fails.
 */
export async function prepareImageForVision(
  file: File,
  maxDimension = 1800
): Promise<{ base64: string; mimeType: string }> {
  const dataUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrlToBase64(dataUrl);
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed.'));
      el.src = dataUrl;
    });

    const largestSide = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (largestSide <= maxDimension && file.size <= 1_800_000) {
      return dataUrlToBase64(dataUrl);
    }

    const scale = largestSide > maxDimension ? maxDimension / largestSide : 1;
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrlToBase64(dataUrl);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    return dataUrlToBase64(jpegDataUrl);
  } catch {
    return dataUrlToBase64(dataUrl);
  }
}

function cleanFileNameToTitle(fileName?: string): string {
  if (!fileName) return '';
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDetectedKey(rawKey: unknown): string {
  if (typeof rawKey !== 'string') return 'C';
  const cleaned = normalizeAccidentals(rawKey.trim())
    .replace(/^key\s*:?\s*/i, '')
    .trim();
  if (!cleaned) return 'C';

  // Exact match against supported keys first
  const exact = ALL_KEYS.find((k) => k.toLowerCase() === cleaned.toLowerCase());
  if (exact) return exact;

  // Match root + optional minor indicator (e.g. "Em7" -> "Em", "Gmaj" -> "G")
  const match = /^([A-G][#b]?)(m(?!aj))?/i.exec(cleaned);
  if (match) {
    const root = match[1].charAt(0).toUpperCase() + match[1].slice(1);
    const candidate = `${root}${match[2] ? 'm' : ''}`;
    if (ALL_KEYS.includes(candidate as (typeof ALL_KEYS)[number]) || isChordToken(candidate)) {
      return candidate;
    }
  }

  return 'C';
}

function stripMarkdownCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * Pure parser for Gemini Vision JSON output. Applies hints, filename fallbacks,
 * key normalization, and a plain-text-to-ChordPro safety net if brackets are missing.
 */
export function parseGeminiSongResponse(
  rawText: string,
  options: ParseResponseOptions = {}
): ExtractedSongData {
  const cleanedJson = stripMarkdownCodeFences(rawText);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
  } catch {
    throw new Error('AI returned an invalid JSON response. Please try again.');
  }

  const rawTitle = typeof parsed.title === 'string' ? parsed.title.trim() : '';
  const rawArtist = typeof parsed.artist === 'string' ? parsed.artist.trim() : '';
  const hintTitle = options.titleHint?.trim() || '';
  const hintArtist = options.artistHint?.trim() || '';

  const title = hintTitle || rawTitle || cleanFileNameToTitle(options.fallbackFileName) || 'Untitled Song';
  const artist = hintArtist || rawArtist || 'Unknown Artist';
  const originalKey = normalizeDetectedKey(parsed.originalKey);

  let content = typeof parsed.content === 'string' ? parsed.content.replace(/\r\n/g, '\n').trim() : '';
  if (!content) {
    throw new Error('No chords or lyrics could be extracted from this image.');
  }

  // Safety net: if Gemini returned chords-above-lyrics without inline [Chord] brackets
  const hasInlineChords = /\[[A-G][#b]?[^\]]*\]/.test(content);
  if (!hasInlineChords) {
    content = convertPlainTextToChordPro(content);
  }

  return {
    title,
    artist,
    originalKey,
    content,
  };
}

/**
 * Sends a chord sheet photo to the free Cloudflare Worker backend so the
 * Admin's Gemini API key is never exposed to client browsers.
 */
export async function extractSongFromImage(
  file: File,
  options: ExtractOptions = {}
): Promise<ExtractedSongData> {
  if (!isFirebaseConfigured) {
    throw new Error(
      'AI image scanning requires the free Cloudflare Worker backend (VITE_AI_API_URL).'
    );
  }

  const headers = await getAuthHeaders();
  const { base64, mimeType } = await prepareImageForVision(file);

  const response = await fetch(buildApiUrl('/api/ai/extract-song'), {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      base64,
      mimeType,
      titleHint: options.titleHint?.trim() || undefined,
      artistHint: options.artistHint?.trim() || undefined,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await parseApiError(response, 'Failed to extract chords from image')
    );
  }

  const data = (await response.json()) as {
    rawText?: string;
    usedModel?: string;
  };

  if (!data.rawText) {
    throw new Error('AI returned an empty response for this photo. Try a clearer image.');
  }

  const parsed = parseGeminiSongResponse(data.rawText, {
    fallbackFileName: file.name,
    titleHint: options.titleHint,
    artistHint: options.artistHint,
  });

  return { ...parsed, usedModel: data.usedModel };
}
