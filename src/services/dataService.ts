import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../lib/firebase';
import { isBrowserOnline } from '../hooks/useOnlineStatus';
import {
  getOfflinePlaylistBundle,
  getOfflineSong,
  listAllOfflineSongs,
  listOfflinePlaylistBundles,
  removeOfflinePlaylistBundle,
  saveOfflinePlaylistBundle,
  syncOfflinePlaylistIfCached,
  syncOfflineSongIfCached,
  warmAppShellCache,
  type OfflinePlaylistBundle,
} from '../lib/offlinePlaylists';
import { SEED_PLAYLIST, SEED_SONGS } from '../data/seedSongs';
import type { Playlist, SavedSongKey, Song } from '../types';

const SONGS_KEY = 'cordweb_songs_v1';
const PLAYLISTS_KEY = 'cordweb_playlists_v1';
const USER_SONG_KEYS_KEY = 'cordweb_user_song_keys_v1';

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

function readLocalSongs(): Song[] {
  try {
    const raw = localStorage.getItem(SONGS_KEY);
    if (!raw) {
      localStorage.setItem(SONGS_KEY, JSON.stringify(SEED_SONGS));
      return [...SEED_SONGS];
    }
    const parsed = JSON.parse(raw) as Song[];
    return Array.isArray(parsed) ? parsed : [...SEED_SONGS];
  } catch {
    return [...SEED_SONGS];
  }
}

function writeLocalSongs(songs: Song[]): void {
  localStorage.setItem(SONGS_KEY, JSON.stringify(songs));
}

function readLocalPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    if (!raw) {
      localStorage.setItem(PLAYLISTS_KEY, JSON.stringify([SEED_PLAYLIST]));
      return [SEED_PLAYLIST];
    }
    const parsed = JSON.parse(raw) as Playlist[];
    return Array.isArray(parsed) ? parsed : [SEED_PLAYLIST];
  } catch {
    return [SEED_PLAYLIST];
  }
}

function writeLocalPlaylists(playlists: Playlist[]): void {
  localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
}

// ---------- Admin check ----------

export async function checkIsAdminInFirestore(email: string): Promise<boolean> {
  if (!isFirebaseConfigured || !db || !email) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', email.trim().toLowerCase()));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---------- Songs ----------

export async function listSongs(): Promise<Song[]> {
  if (isFirebaseConfigured && db) {
    if (!isBrowserOnline()) {
      return listAllOfflineSongs();
    }
    try {
      const q = query(collection(db, 'songs'), orderBy('updatedAt', 'desc'));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<Song, 'id'>), id: d.id }));
    } catch {
      return listAllOfflineSongs();
    }
  }
  return readLocalSongs().sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSong(id: string, preferredPlaylistId?: string): Promise<Song | null> {
  if (isFirebaseConfigured && db) {
    if (!isBrowserOnline()) {
      return getOfflineSong(id, preferredPlaylistId);
    }
    try {
      const snap = await getDoc(doc(db, 'songs', id));
      if (!snap.exists()) return null;
      const song = { ...(snap.data() as Omit<Song, 'id'>), id: snap.id };
      syncOfflineSongIfCached(song);
      return song;
    } catch {
      return getOfflineSong(id, preferredPlaylistId);
    }
  }
  return readLocalSongs().find((s) => s.id === id) ?? null;
}

export async function saveSong(
  input: Omit<Song, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number }
): Promise<Song> {
  const now = Date.now();
  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const randomSuffix = Math.random().toString(36).slice(2, 6);
  const id = input.id || `${slugBase || 'song'}-${now.toString(36).slice(-4)}-${randomSuffix}`;

  const song: Song = {
    id,
    title: input.title.trim(),
    artist: input.artist.trim(),
    originalKey: input.originalKey.trim() || 'C',
    ...(input.defaultTransposeSteps !== undefined
      ? { defaultTransposeSteps: input.defaultTransposeSteps }
      : {}),
    content: input.content,
    createdAt: input.createdAt ?? now,
    updatedAt: now,
    ...(input.createdBy ? { createdBy: input.createdBy } : {}),
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'songs', song.id), song);
    return song;
  }

  const songs = readLocalSongs();
  const idx = songs.findIndex((s) => s.id === song.id);
  if (idx >= 0) {
    songs[idx] = song;
  } else {
    songs.unshift(song);
  }
  writeLocalSongs(songs);
  return song;
}

export async function deleteSong(id: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'songs', id));
    return;
  }
  const next = readLocalSongs().filter((s) => s.id !== id);
  writeLocalSongs(next);
}

/**
 * Updates a song's global default transposed key (Admin-only via Firestore rules).
 */
export async function updateSongGlobalDefaultKey(
  song: Song,
  transposeSteps: number
): Promise<Song> {
  return saveSong({
    ...song,
    defaultTransposeSteps: transposeSteps,
  });
}

// ---------- Per-user saved default song keys ----------

function getLocalSongKeysStorageKey(userId?: string): string {
  return `${USER_SONG_KEYS_KEY}_${userId || 'guest'}`;
}

function readLocalSongKeys(userId?: string): Record<string, SavedSongKey> {
  try {
    const raw = localStorage.getItem(getLocalSongKeysStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SavedSongKey>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalSongKeys(map: Record<string, SavedSongKey>, userId?: string): void {
  try {
    localStorage.setItem(getLocalSongKeysStorageKey(userId), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export async function listUserSavedSongKeys(
  userId?: string
): Promise<Record<string, SavedSongKey>> {
  const localMap = readLocalSongKeys(userId);

  if (isFirebaseConfigured && db && userId) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'songKeys'));
      const merged: Record<string, SavedSongKey> = { ...localMap };
      snap.docs.forEach((d) => {
        const data = d.data() as Omit<SavedSongKey, 'songId'>;
        merged[d.id] = {
          songId: d.id,
          transposeSteps: data.transposeSteps ?? 0,
          updatedAt: data.updatedAt ?? Date.now(),
        };
      });
      writeLocalSongKeys(merged, userId);
      return merged;
    } catch {
      // Gracefully fall back to localStorage if updated firestore.rules aren't deployed yet
      return localMap;
    }
  }

  return localMap;
}

export async function getUserSavedSongKey(
  songId: string,
  userId?: string
): Promise<SavedSongKey | null> {
  const localEntry = readLocalSongKeys(userId)[songId] ?? null;

  if (isFirebaseConfigured && db && userId) {
    try {
      const snap = await getDoc(doc(db, 'users', userId, 'songKeys', songId));
      if (!snap.exists()) return localEntry;
      const data = snap.data() as Omit<SavedSongKey, 'songId'>;
      const entry: SavedSongKey = {
        songId,
        transposeSteps: data.transposeSteps ?? 0,
        updatedAt: data.updatedAt ?? Date.now(),
      };
      const map = readLocalSongKeys(userId);
      map[songId] = entry;
      writeLocalSongKeys(map, userId);
      return entry;
    } catch {
      return localEntry;
    }
  }

  return localEntry;
}

export async function saveUserSongKey(
  songId: string,
  transposeSteps: number,
  userId?: string
): Promise<SavedSongKey> {
  const entry: SavedSongKey = {
    songId,
    transposeSteps,
    updatedAt: Date.now(),
  };

  // Persist locally immediately so the key always sticks across reloads
  const map = readLocalSongKeys(userId);
  map[songId] = entry;
  writeLocalSongKeys(map, userId);

  if (isFirebaseConfigured && db && userId) {
    try {
      await setDoc(doc(db, 'users', userId, 'songKeys', songId), entry);
    } catch {
      // Keep localStorage copy if Firestore rules for /users/{uid}/songKeys aren't deployed yet
    }
  }

  return entry;
}

export async function clearUserSongKey(songId: string, userId?: string): Promise<void> {
  const map = readLocalSongKeys(userId);
  if (songId in map) {
    delete map[songId];
    writeLocalSongKeys(map, userId);
  }

  if (isFirebaseConfigured && db && userId) {
    try {
      await deleteDoc(doc(db, 'users', userId, 'songKeys', songId));
    } catch {
      // Ignore if rules aren't deployed yet
    }
  }
}

// ---------- Playlists ----------

export async function listUserPlaylists(ownerId: string): Promise<Playlist[]> {
  if (isFirebaseConfigured && db) {
    const getOfflineMine = () =>
      listOfflinePlaylistBundles()
        .map((b) => b.playlist)
        .filter((p) => p.ownerId === ownerId)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    if (!isBrowserOnline()) {
      return getOfflineMine();
    }
    try {
      const q = query(
        collection(db, 'playlists'),
        where('ownerId', '==', ownerId),
        orderBy('updatedAt', 'desc')
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...(d.data() as Omit<Playlist, 'id'>), id: d.id }));
    } catch {
      return getOfflineMine();
    }
  }
  return readLocalPlaylists()
    .filter((p) => p.ownerId === ownerId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listPublicPlaylists(): Promise<Playlist[]> {
  if (isFirebaseConfigured && db) {
    const getOfflinePublic = () =>
      listOfflinePlaylistBundles()
        .map((b) => b.playlist)
        .filter((p) => p.isPublic)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    if (!isBrowserOnline()) {
      return getOfflinePublic();
    }
    try {
      const q = query(collection(db, 'playlists'), where('isPublic', '==', true));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...(d.data() as Omit<Playlist, 'id'>), id: d.id }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return getOfflinePublic();
    }
  }
  return readLocalPlaylists()
    .filter((p) => p.isPublic)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getPlaylist(id: string): Promise<Playlist | null> {
  if (isFirebaseConfigured && db) {
    if (!isBrowserOnline()) {
      return getOfflinePlaylistBundle(id)?.playlist ?? null;
    }
    try {
      const snap = await getDoc(doc(db, 'playlists', id));
      if (!snap.exists()) return null;
      const pl = { ...(snap.data() as Omit<Playlist, 'id'>), id: snap.id };
      syncOfflinePlaylistIfCached(pl);
      return pl;
    } catch {
      return getOfflinePlaylistBundle(id)?.playlist ?? null;
    }
  }
  return readLocalPlaylists().find((p) => p.id === id) ?? null;
}

export async function savePlaylist(
  input: Omit<Playlist, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number }
): Promise<Playlist> {
  const now = Date.now();
  const id = input.id || generateId('pl');
  const playlist: Playlist = {
    ...input,
    id,
    name: input.name.trim(),
    description: input.description.trim(),
    createdAt: input.createdAt ?? now,
    updatedAt: now,
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, 'playlists', playlist.id), playlist);
    syncOfflinePlaylistIfCached(playlist);
    return playlist;
  }

  const playlists = readLocalPlaylists();
  const idx = playlists.findIndex((p) => p.id === playlist.id);
  if (idx >= 0) {
    playlists[idx] = playlist;
  } else {
    playlists.unshift(playlist);
  }
  writeLocalPlaylists(playlists);
  syncOfflinePlaylistIfCached(playlist);
  return playlist;
}

export async function deletePlaylist(id: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'playlists', id));
    removeOfflinePlaylistBundle(id);
    return;
  }
  const next = readLocalPlaylists().filter((p) => p.id !== id);
  writeLocalPlaylists(next);
  removeOfflinePlaylistBundle(id);
}

// ---------- Offline Playlist Management ----------

export async function enableOfflinePlaylist(
  playlist: Playlist,
  knownSongs?: readonly Song[]
): Promise<OfflinePlaylistBundle> {
  const knownById = new Map<string, Song>();
  for (const s of knownSongs ?? []) {
    if (s?.id) knownById.set(s.id, s);
  }

  const uniqueSongIds = Array.from(new Set(playlist.items.map((item) => item.songId)));
  const resolvedSongs: Song[] = [];

  await Promise.all(
    uniqueSongIds.map(async (songId) => {
      const existing = knownById.get(songId);
      if (existing) {
        resolvedSongs.push(existing);
        return;
      }
      const fetched = await getSong(songId, playlist.id);
      if (fetched) {
        resolvedSongs.push(fetched);
      }
    })
  );

  const bundle = saveOfflinePlaylistBundle(playlist, resolvedSongs);
  void warmAppShellCache();
  return bundle;
}

export async function refreshOfflinePlaylist(
  playlistId: string
): Promise<OfflinePlaylistBundle | null> {
  const latest = await getPlaylist(playlistId);
  if (!latest) return null;

  const uniqueSongIds = Array.from(new Set(latest.items.map((item) => item.songId)));
  const fetchedSongs = await Promise.all(
    uniqueSongIds.map((songId) => getSong(songId, playlistId))
  );
  const resolved = fetchedSongs.filter((s): s is Song => s !== null);
  const bundle = saveOfflinePlaylistBundle(latest, resolved);
  void warmAppShellCache();
  return bundle;
}

export function disableOfflinePlaylist(playlistId: string): void {
  removeOfflinePlaylistBundle(playlistId);
}
