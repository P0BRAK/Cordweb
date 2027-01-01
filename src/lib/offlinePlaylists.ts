import type { Playlist, Song } from '../types';

export const OFFLINE_PLAYLISTS_KEY = 'cordweb_offline_playlists_v1';
export const OFFLINE_CHANGE_EVENT = 'cordweb-offline-playlists-change';
export const APP_SHELL_CACHE = 'cordweb-shell-v1';

export interface OfflinePlaylistBundle {
  playlist: Playlist;
  songs: Record<string, Song>;
  cachedAt: number;
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    return null;
  }
  return null;
}

function emitOfflineChange(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(OFFLINE_CHANGE_EVENT));
  }
}

export function readOfflineStore(): Record<string, OfflinePlaylistBundle> {
  const storage = getStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(OFFLINE_PLAYLISTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, OfflinePlaylistBundle>;
  } catch {
    return {};
  }
}

function writeOfflineStore(
  store: Record<string, OfflinePlaylistBundle>,
  notify = true
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(OFFLINE_PLAYLISTS_KEY, JSON.stringify(store));
  } catch (err) {
    const isQuota =
      err instanceof Error &&
      (err.name === 'QuotaExceededError' || /quota/i.test(err.message));
    if (isQuota) {
      throw new Error('Device storage is full. Remove another offline playlist and try again.');
    }
    throw err;
  }
  if (notify) {
    emitOfflineChange();
  }
}

export function getOfflinePlaylistBundle(playlistId: string): OfflinePlaylistBundle | null {
  if (!playlistId) return null;
  const store = readOfflineStore();
  return store[playlistId] ?? null;
}

export function isPlaylistOffline(playlistId: string): boolean {
  return Boolean(getOfflinePlaylistBundle(playlistId));
}

export function listOfflinePlaylistBundles(): OfflinePlaylistBundle[] {
  const store = readOfflineStore();
  return Object.values(store).sort((a, b) => (b.cachedAt ?? 0) - (a.cachedAt ?? 0));
}

export function getOfflineSong(
  songId: string,
  preferredPlaylistId?: string
): Song | null {
  if (!songId) return null;
  const store = readOfflineStore();
  if (preferredPlaylistId) {
    const preferred = store[preferredPlaylistId]?.songs?.[songId];
    if (preferred) return preferred;
  }
  for (const bundle of Object.values(store)) {
    const found = bundle?.songs?.[songId];
    if (found) return found;
  }
  return null;
}

export function listAllOfflineSongs(): Song[] {
  const store = readOfflineStore();
  const byId = new Map<string, Song>();
  for (const bundle of Object.values(store)) {
    if (!bundle?.songs) continue;
    for (const song of Object.values(bundle.songs)) {
      if (!song?.id) continue;
      const existing = byId.get(song.id);
      if (!existing || (song.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
        byId.set(song.id, song);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function saveOfflinePlaylistBundle(
  playlist: Playlist,
  songs: readonly Song[]
): OfflinePlaylistBundle {
  const store = readOfflineStore();
  const existing = store[playlist.id];

  const incomingById = new Map<string, Song>();
  for (const song of songs) {
    if (song?.id) {
      incomingById.set(song.id, song);
    }
  }

  const songsMap: Record<string, Song> = {};
  for (const item of playlist.items) {
    const song = incomingById.get(item.songId) ?? existing?.songs?.[item.songId];
    if (song) {
      songsMap[item.songId] = { ...song };
    }
  }

  const bundle: OfflinePlaylistBundle = {
    playlist: {
      ...playlist,
      items: playlist.items.map((item) => ({ ...item })),
    },
    songs: songsMap,
    cachedAt: Date.now(),
  };

  store[playlist.id] = bundle;
  writeOfflineStore(store, true);
  return bundle;
}

export function removeOfflinePlaylistBundle(playlistId: string): void {
  const store = readOfflineStore();
  if (!(playlistId in store)) return;
  delete store[playlistId];
  writeOfflineStore(store, true);
}

export function syncOfflinePlaylistIfCached(
  playlist: Playlist,
  songs?: readonly Song[]
): OfflinePlaylistBundle | null {
  if (!isPlaylistOffline(playlist.id)) return null;
  return saveOfflinePlaylistBundle(playlist, songs ?? []);
}

export function syncOfflineSongIfCached(song: Song): void {
  if (!song?.id) return;
  const store = readOfflineStore();
  let changed = false;

  for (const bundle of Object.values(store)) {
    if (bundle?.songs && song.id in bundle.songs) {
      const existing = bundle.songs[song.id];
      if (
        !existing ||
        existing.updatedAt !== song.updatedAt ||
        existing.content !== song.content ||
        existing.title !== song.title ||
        existing.artist !== song.artist ||
        existing.originalKey !== song.originalKey ||
        existing.defaultTransposeSteps !== song.defaultTransposeSteps
      ) {
        bundle.songs[song.id] = { ...song };
        changed = true;
      }
    }
  }

  if (changed) {
    try {
      writeOfflineStore(store, false);
    } catch {
      // Ignore background sync storage errors
    }
  }
}

export function formatOfflineBundleSize(bundle: OfflinePlaylistBundle): string {
  const serialized = JSON.stringify(bundle);
  const bytes =
    typeof Blob !== 'undefined'
      ? new Blob([serialized]).size
      : serialized.length;

  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function subscribeOfflineChanges(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === OFFLINE_PLAYLISTS_KEY) {
      listener();
    }
  };

  window.addEventListener(OFFLINE_CHANGE_EVENT, listener);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(OFFLINE_CHANGE_EVENT, listener);
    window.removeEventListener('storage', handleStorage);
  };
}

/**
 * Ensures core app shell assets and currently loaded JS/CSS bundles are cached
 * so reloading while offline works seamlessly even on a first visit.
 */
export async function warmAppShellCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(APP_SHELL_CACHE);
    const urls = new Set<string>(['/', '/index.html', '/manifest.json', '/favicon.svg']);

    if (typeof document !== 'undefined') {
      document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
        try {
          const u = new URL(el.src, window.location.origin);
          if (u.origin === window.location.origin) urls.add(u.pathname + u.search);
        } catch {
          // Ignore malformed script URLs
        }
      });
      document
        .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')
        .forEach((el) => {
          try {
            const u = new URL(el.href, window.location.origin);
            if (u.origin === window.location.origin) urls.add(u.pathname + u.search);
          } catch {
            // Ignore malformed stylesheet URLs
          }
        });
    }

    await Promise.allSettled(
      Array.from(urls).map((url) => cache.add(url))
    );
  } catch {
    // Ignore cache API failures (e.g. private browsing restrictions)
  }
}
