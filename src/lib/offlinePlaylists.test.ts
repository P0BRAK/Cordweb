import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Playlist, Song } from '../types';
import {
  formatOfflineBundleSize,
  getOfflinePlaylistBundle,
  getOfflineSong,
  isPlaylistOffline,
  listAllOfflineSongs,
  listOfflinePlaylistBundles,
  OFFLINE_PLAYLISTS_KEY,
  removeOfflinePlaylistBundle,
  saveOfflinePlaylistBundle,
  syncOfflinePlaylistIfCached,
  syncOfflineSongIfCached,
} from './offlinePlaylists';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function makeSong(overrides: Partial<Song> & { id: string }): Song {
  return {
    title: `Song ${overrides.id}`,
    artist: 'Artist',
    originalKey: 'C',
    content: '[C]Hello [G]world',
    createdAt: 100,
    updatedAt: 200,
    ...overrides,
  };
}

function makePlaylist(overrides: Partial<Playlist> & { id: string }): Playlist {
  return {
    name: `Playlist ${overrides.id}`,
    description: '',
    ownerId: 'u1',
    ownerName: 'Player',
    isPublic: true,
    items: [],
    createdAt: 100,
    updatedAt: 200,
    ...overrides,
  };
}

describe('offlinePlaylists', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('caches exact playlist order, transpose steps, and only referenced songs', () => {
    const s1 = makeSong({ id: 's1', content: '[G]First' });
    const s2 = makeSong({ id: 's2', content: '[D]Second' });
    const unreferenced = makeSong({ id: 's3', content: '[A]Ignore me' });

    const pl = makePlaylist({
      id: 'pl1',
      name: 'Sunday Set',
      items: [
        { songId: 's2', transposeSteps: 2, note: 'Capo 2' },
        { songId: 's1', transposeSteps: -1 },
      ],
    });

    const bundle = saveOfflinePlaylistBundle(pl, [s1, s2, unreferenced]);
    expect(isPlaylistOffline('pl1')).toBe(true);
    expect(bundle.playlist.items).toEqual([
      { songId: 's2', transposeSteps: 2, note: 'Capo 2' },
      { songId: 's1', transposeSteps: -1 },
    ]);
    expect(Object.keys(bundle.songs).sort()).toEqual(['s1', 's2']);
    expect(bundle.songs.s3).toBeUndefined();

    // Mutating original playlist items must not alter stored bundle
    pl.items.reverse();
    expect(getOfflinePlaylistBundle('pl1')?.playlist.items[0].songId).toBe('s2');
  });

  it('lists offline bundles sorted by most recently cached first', () => {
    const pl1 = makePlaylist({ id: 'pl1' });
    const pl2 = makePlaylist({ id: 'pl2' });

    vi.setSystemTime(new Date('2027-01-01T00:01:00Z'));
    saveOfflinePlaylistBundle(pl1, []);

    vi.setSystemTime(new Date('2027-01-01T00:05:00Z'));
    saveOfflinePlaylistBundle(pl2, []);

    expect(listOfflinePlaylistBundles().map((b) => b.playlist.id)).toEqual(['pl2', 'pl1']);
  });

  it('resolves songs from preferred playlist first and deduplicates across bundles', () => {
    const s1Old = makeSong({ id: 's1', content: '[C]Old', updatedAt: 100 });
    const s1New = makeSong({ id: 's1', content: '[C]New', updatedAt: 300 });
    const s2 = makeSong({ id: 's2', content: '[Em]Two', updatedAt: 250 });

    saveOfflinePlaylistBundle(
      makePlaylist({ id: 'plA', items: [{ songId: 's1', transposeSteps: 0 }] }),
      [s1Old]
    );
    saveOfflinePlaylistBundle(
      makePlaylist({
        id: 'plB',
        items: [
          { songId: 's1', transposeSteps: 1 },
          { songId: 's2', transposeSteps: 0 },
        ],
      }),
      [s1New, s2]
    );

    expect(getOfflineSong('s1', 'plA')?.content).toBe('[C]Old');
    expect(getOfflineSong('s1', 'plB')?.content).toBe('[C]New');
    expect(getOfflineSong('s2')?.id).toBe('s2');
    expect(getOfflineSong('missing')).toBeNull();

    const all = listAllOfflineSongs();
    expect(all.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(all[0].content).toBe('[C]New');
  });

  it('syncs cached playlists without dropping existing songs and ignores non-offline ones', () => {
    const s1 = makeSong({ id: 's1', content: '[C]Lyrics kept' });
    const pl = makePlaylist({
      id: 'pl1',
      name: 'Original Name',
      items: [{ songId: 's1', transposeSteps: 0 }],
    });
    const nonOffline = makePlaylist({ id: 'pl-online', name: 'Online Only' });

    expect(syncOfflinePlaylistIfCached(nonOffline)).toBeNull();
    expect(isPlaylistOffline('pl-online')).toBe(false);

    saveOfflinePlaylistBundle(pl, [s1]);
    const updated = syncOfflinePlaylistIfCached({
      ...pl,
      name: 'Renamed Set',
      items: [{ songId: 's1', transposeSteps: 3 }],
    });

    expect(updated?.playlist.name).toBe('Renamed Set');
    expect(updated?.playlist.items[0].transposeSteps).toBe(3);
    expect(updated?.songs.s1.content).toBe('[C]Lyrics kept');
  });

  it('syncs updated song lyrics across all offline bundles containing that song', () => {
    const s1 = makeSong({ id: 's1', content: '[C]Old lyrics', updatedAt: 100 });
    saveOfflinePlaylistBundle(
      makePlaylist({ id: 'pl1', items: [{ songId: 's1', transposeSteps: 0 }] }),
      [s1]
    );
    saveOfflinePlaylistBundle(
      makePlaylist({ id: 'pl2', items: [{ songId: 's1', transposeSteps: 2 }] }),
      [s1]
    );

    syncOfflineSongIfCached(makeSong({ id: 's1', content: '[D]Fresh lyrics', updatedAt: 500 }));
    expect(getOfflinePlaylistBundle('pl1')?.songs.s1.content).toBe('[D]Fresh lyrics');
    expect(getOfflinePlaylistBundle('pl2')?.songs.s1.content).toBe('[D]Fresh lyrics');
  });

  it('removes only the target playlist bundle without deleting shared songs from others', () => {
    const shared = makeSong({ id: 's1', content: '[G]Shared' });
    saveOfflinePlaylistBundle(
      makePlaylist({ id: 'pl1', items: [{ songId: 's1', transposeSteps: 0 }] }),
      [shared]
    );
    saveOfflinePlaylistBundle(
      makePlaylist({ id: 'pl2', items: [{ songId: 's1', transposeSteps: 1 }] }),
      [shared]
    );

    removeOfflinePlaylistBundle('pl1');
    expect(isPlaylistOffline('pl1')).toBe(false);
    expect(isPlaylistOffline('pl2')).toBe(true);
    expect(getOfflineSong('s1')?.content).toBe('[G]Shared');
  });

  it('recovers gracefully from corrupt localStorage JSON and formats bundle size', () => {
    storage.setItem(OFFLINE_PLAYLISTS_KEY, '{not-valid-json');
    expect(listOfflinePlaylistBundles()).toEqual([]);
    expect(isPlaylistOffline('pl1')).toBe(false);

    const smallBundle = saveOfflinePlaylistBundle(
      makePlaylist({ id: 'pl1', items: [{ songId: 's1', transposeSteps: 0 }] }),
      [makeSong({ id: 's1', content: '[C]Short' })]
    );
    expect(formatOfflineBundleSize(smallBundle)).toMatch(/^\d+ (B|KB|MB)$/);
  });
});
