import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./firebase', () => ({
  isFirebaseConfigured: true,
  db: null,
  auth: {
    currentUser: {
      getIdToken: vi.fn().mockResolvedValue('mock-id-token'),
    },
  },
}));

import {
  checkAdminAiModels,
  DEFAULT_GEMINI_MODEL,
  FREE_TIER_FALLBACK_MODELS,
  parseGeminiSongResponse,
} from './photoImport';

describe('parseGeminiSongResponse', () => {
  it('parses clean Thai chord sheet JSON response', () => {
    const raw = JSON.stringify({
      title: 'เศษใจเหลือเหลือ',
      artist: 'Dr. Fuu',
      originalKey: 'E',
      content: '[Intro]\n[A] [B] / [G#m] [C#m]\n\n[Hook]\n[A]เศษใจเหลือ[B]เหลือ',
    });

    const parsed = parseGeminiSongResponse(raw);
    expect(parsed.title).toBe('เศษใจเหลือเหลือ');
    expect(parsed.artist).toBe('Dr. Fuu');
    expect(parsed.originalKey).toBe('E');
    expect(parsed.content).toContain('[A]เศษใจเหลือ[B]เหลือ');
  });

  it('strips markdown code fences if present', () => {
    const raw = '```json\n{"title":"Demo","artist":"Tester","originalKey":"G","content":"[G]Hello [D]world"}\n```';
    const parsed = parseGeminiSongResponse(raw);
    expect(parsed.title).toBe('Demo');
    expect(parsed.originalKey).toBe('G');
    expect(parsed.content).toBe('[G]Hello [D]world');
  });

  it('applies titleHint and artistHint overrides', () => {
    const raw = JSON.stringify({
      title: 'Wrong Title',
      artist: 'Wrong Artist',
      originalKey: 'Am',
      content: '[Am]Test line',
    });

    const parsed = parseGeminiSongResponse(raw, {
      titleHint: 'My Song Title',
      artistHint: 'My Band',
    });
    expect(parsed.title).toBe('My Song Title');
    expect(parsed.artist).toBe('My Band');
  });

  it('falls back to cleaned filename when title is blank', () => {
    const raw = JSON.stringify({
      title: '',
      artist: '',
      originalKey: 'F',
      content: '[F]Oh Danny boy',
    });

    const parsed = parseGeminiSongResponse(raw, {
      fallbackFileName: 'my_favorite-song.jpg',
    });
    expect(parsed.title).toBe('my favorite song');
    expect(parsed.artist).toBe('Unknown Artist');
  });

  it('normalizes invalid or decorated keys safely', () => {
    const rawEm = JSON.stringify({
      title: 'Minor Tune',
      artist: 'Artist',
      originalKey: 'Key: Em7',
      content: '[Em]Line one',
    });
    expect(parseGeminiSongResponse(rawEm).originalKey).toBe('Em');

    const rawBad = JSON.stringify({
      title: 'Bad Key',
      artist: 'Artist',
      originalKey: 'Unknown',
      content: '[C]Line one',
    });
    expect(parseGeminiSongResponse(rawBad).originalKey).toBe('C');
  });

  it('converts plain-text chords-over-lyrics automatically when brackets are missing', () => {
    const raw = JSON.stringify({
      title: 'Plain Song',
      artist: 'Artist',
      originalKey: 'G',
      content: 'Verse 1:\nG       C\nAmazing grace',
    });

    const parsed = parseGeminiSongResponse(raw);
    expect(parsed.content).toContain('[Verse 1]');
    expect(parsed.content).toContain('[G]Amazing [C]grace');
  });

  it('throws a clear error on invalid JSON or empty content', () => {
    expect(() => parseGeminiSongResponse('not json')).toThrow(/invalid JSON/i);
    expect(() =>
      parseGeminiSongResponse(JSON.stringify({ title: 'Empty', content: '' }))
    ).toThrow(/No chords or lyrics/i);
  });

  it('defaults to auto mode and excludes deprecated gemini-2.0-flash', () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('auto');
    expect(FREE_TIER_FALLBACK_MODELS).not.toContain('gemini-2.0-flash');
    expect(FREE_TIER_FALLBACK_MODELS.length).toBeGreaterThan(0);
  });
});

describe('checkAdminAiModels', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('calls the backend Worker /api/admin/ai-models endpoint with Bearer auth', async () => {
    vi.stubEnv('VITE_AI_API_URL', 'https://cordweb-ai-proxy.example.workers.dev/');
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        models: [
          { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (gemini-2.5-flash)' },
        ],
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const models = await checkAdminAiModels('  test-secret-key  ');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://cordweb-ai-proxy.example.workers.dev/api/admin/ai-models');
    expect(url).not.toContain('generativelanguage.googleapis.com');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer mock-id-token');
    expect(JSON.parse(String(init?.body))).toEqual({ apiKey: 'test-secret-key' });
    expect(models).toEqual([
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (gemini-2.5-flash)' },
    ]);
  });

  it('surfaces backend 403 access denied errors clearly', async () => {
    vi.stubEnv('VITE_AI_API_URL', 'https://cordweb-ai-proxy.example.workers.dev');
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => 'application/json' },
      json: async () => ({
        error: 'Access denied. Admin privileges required.',
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await expect(checkAdminAiModels()).rejects.toThrow(/Access denied/i);
  });
});
