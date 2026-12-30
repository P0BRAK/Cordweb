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
import { SEED_PLAYLIST, SEED_SONGS } from '../data/seedSongs';
import type { Playlist, Song } from '../types';

const SONGS_KEY = 'cordweb_songs_v1';
const PLAYLISTS_KEY = 'cordweb_playlists_v1';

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
    const q = query(collection(db, 'songs'), orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Song, 'id'>), id: d.id }));
  }
  return readLocalSongs().sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSong(id: string): Promise<Song | null> {
  if (isFirebaseConfigured && db) {
    const snap = await getDoc(doc(db, 'songs', id));
    if (!snap.exists()) return null;
    return { ...(snap.data() as Omit<Song, 'id'>), id: snap.id };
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

// ---------- Playlists ----------

export async function listUserPlaylists(ownerId: string): Promise<Playlist[]> {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, 'playlists'),
      where('ownerId', '==', ownerId),
      orderBy('updatedAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Playlist, 'id'>), id: d.id }));
  }
  return readLocalPlaylists()
    .filter((p) => p.ownerId === ownerId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listPublicPlaylists(): Promise<Playlist[]> {
  if (isFirebaseConfigured && db) {
    const q = query(collection(db, 'playlists'), where('isPublic', '==', true));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<Playlist, 'id'>), id: d.id }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return readLocalPlaylists()
    .filter((p) => p.isPublic)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getPlaylist(id: string): Promise<Playlist | null> {
  if (isFirebaseConfigured && db) {
    const snap = await getDoc(doc(db, 'playlists', id));
    if (!snap.exists()) return null;
    return { ...(snap.data() as Omit<Playlist, 'id'>), id: snap.id };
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
  return playlist;
}

export async function deletePlaylist(id: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, 'playlists', id));
    return;
  }
  const next = readLocalPlaylists().filter((p) => p.id !== id);
  writeLocalPlaylists(next);
}
