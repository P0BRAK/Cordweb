import {
  ALL_KEYS,
  convertPlainTextToChordPro,
  isChordToken,
  normalizeAccidentals,
} from './chords';

export const GEMINI_API_KEY_STORAGE = 'cordweb_gemini_api_key';
export const GEMINI_MODEL_STORAGE = 'cordweb_gemini_model';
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

export interface ExtractedSongData {
  title: string;
  artist: string;
  originalKey: string;
  content: string;
  usedModel?: string;
}

export interface ExtractOptions {
  apiKey: string;
  model?: string;
  titleHint?: string;
  artistHint?: string;
}

export interface ParseResponseOptions {
  fallbackFileName?: string;
  titleHint?: string;
  artistHint?: string;
}

export function getStoredGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(GEMINI_API_KEY_STORAGE)?.trim() || '';
}

export function setStoredGeminiApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = key.trim();
  if (trimmed) {
    localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  }
}

export function getEffectiveGeminiApiKey(): string {
  const stored = getStoredGeminiApiKey();
  if (stored) return stored;
  return import.meta.env.VITE_GEMINI_API_KEY?.trim() || '';
}

export function getStoredGeminiModel(): string {
  if (typeof window === 'undefined') return DEFAULT_GEMINI_MODEL;
  const stored = localStorage.getItem(GEMINI_MODEL_STORAGE)?.trim() || '';
  if (!stored || stored === 'gemini-2.0-flash') return DEFAULT_GEMINI_MODEL;
  return stored;
}

export function setStoredGeminiModel(model: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(GEMINI_MODEL_STORAGE, model.trim() || DEFAULT_GEMINI_MODEL);
}

/**
 * Discovers active Flash / Flash-Lite models enabled for the provided Gemini API key.
 */
export async function fetchAvailableGeminiModels(
  apiKey: string
): Promise<Array<{ id: string; label: string }>> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Enter your Gemini API key first.');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`
  );

  if (!response.ok) {
    let apiMsg = '';
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      apiMsg = errBody.error?.message || '';
    } catch {
      // Ignore parse errors
    }
    throw new Error(
      apiMsg
        ? `Could not list models (${response.status}): ${apiMsg}`
        : `Could not list models (${response.status}). Check your API key.`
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
  return discovered;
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

export async function extractSongFromImage(
  file: File,
  options: ExtractOptions
): Promise<ExtractedSongData> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error('Please add your Gemini API key in the settings panel first.');
  }

  const requestedModel = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const { base64, mimeType } = await prepareImageForVision(file);

  const hintLines: string[] = [];
  if (options.titleHint?.trim()) hintLines.push(`User-provided title: ${options.titleHint.trim()}`);
  if (options.artistHint?.trim()) hintLines.push(`User-provided artist: ${options.artistHint.trim()}`);
  const promptText =
    hintLines.length > 0 ? `${EXTRACTION_PROMPT}\n\n${hintLines.join('\n')}` : EXTRACTION_PROMPT;

  const candidateModels =
    requestedModel === 'auto' ? [...FREE_TIER_FALLBACK_MODELS] : [requestedModel];

  let lastError: Error | null = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const candidate = candidateModels[i];
    const hasNext = i < candidateModels.length - 1;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidate
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        // Ignore JSON error parse failure
      }

      // Hard auth error: stop immediately instead of retrying other models
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          apiMsg
            ? `Gemini API key error (${response.status}): ${apiMsg}`
            : 'Invalid Gemini API key or permission denied. Check your key in AI Studio.'
        );
      }

      // In Auto mode, fall through to next free-tier model if unavailable or rate-limited
      if (hasNext && (response.status === 404 || response.status === 429)) {
        lastError = new Error(
          apiMsg ? `${candidate} (${response.status}): ${apiMsg}` : `${candidate} returned ${response.status}`
        );
        continue;
      }

      if (response.status === 400) {
        throw new Error(
          apiMsg
            ? `Gemini API request error (400): ${apiMsg}`
            : 'Invalid Gemini API key or request format. Check your key in AI Studio.'
        );
      }
      if (response.status === 429) {
        throw new Error('Gemini free-tier rate limit reached. Wait a few seconds and retry.');
      }
      throw new Error(
        apiMsg
          ? `Gemini API error (${response.status}) on ${candidate}: ${apiMsg}`
          : `Gemini API failed (${response.status}) on ${candidate}.`
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        finishReason?: string;
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (!text) {
      if (hasNext) {
        lastError = new Error(`Model ${candidate} returned an empty response.`);
        continue;
      }
      throw new Error('Gemini returned an empty response for this photo. Try a clearer image.');
    }

    const parsed = parseGeminiSongResponse(text, {
      fallbackFileName: file.name,
      titleHint: options.titleHint,
      artistHint: options.artistHint,
    });
    return { ...parsed, usedModel: candidate };
  }

  throw lastError ?? new Error('No available free-tier Gemini model could process this image.');
}
