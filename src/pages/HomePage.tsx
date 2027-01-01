import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Info,
  ListPlus,
  Music2,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { transposeKey } from '../lib/chords';
import { listPublicPlaylists, listSongs, listUserSavedSongKeys } from '../services/dataService';
import type { Playlist, SavedSongKey, Song } from '../types';

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function HomePage() {
  const { isDemoMode, user } = useAuth();
  const isOnline = useOnlineStatus();
  const [songs, setSongs] = useState<Song[]>([]);
  const [publicPlaylists, setPublicPlaylists] = useState<Playlist[]>([]);
  const [savedKeys, setSavedKeys] = useState<Record<string, SavedSongKey>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalSong, setModalSong] = useState<Song | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      listSongs().catch(() => []),
      listPublicPlaylists().catch(() => []),
      listUserSavedSongKeys(user?.uid).catch(() => ({})),
    ])
      .then(([songList, plList, userKeys]) => {
        if (!active) return;
        setSongs(songList);
        setPublicPlaylists(plList);
        setSavedKeys(userKeys);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid, isOnline]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const filteredSongs = useMemo(() => {
    const q = normalizeText(search.trim());
    return songs.filter((song) => {
      if (!q) return true;

      const haystack = normalizeText(
        [song.title, song.artist, song.originalKey, song.content].join(' ')
      );
      return haystack.includes(q);
    });
  }, [songs, search]);

  return (
    <main className="mx-auto w-full max-w-[1680px] px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      {!isOnline && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200 sm:text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            You&apos;re offline — showing songs from your offline playlists.
          </span>
          <Link
            to="/playlists"
            className="shrink-0 font-bold underline hover:opacity-80"
          >
            View Offline Playlists
          </Link>
        </div>
      )}

      {/* Hero / Search Header */}
      <section className="mb-6 rounded-3xl border border-stone-200/80 bg-gradient-to-br from-white via-teal-50/40 to-amber-50/30 p-4 shadow-xs dark:border-zinc-800 dark:from-zinc-900 dark:via-teal-950/20 dark:to-zinc-900 sm:mb-8 sm:p-6 lg:p-8">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-zinc-50 sm:text-4xl">
            Find chords &amp; lyrics.
          </h1>
        </div>

        {/* Search input */}
        <div className="relative mt-5 max-w-2xl">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400 dark:text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search songs, artists, chords, or lyrics..."
            className="w-full rounded-2xl border border-stone-300/90 bg-white py-3.5 pl-12 pr-10 text-sm font-medium text-stone-900 shadow-xs placeholder:text-stone-400 focus:border-teal-600 focus:outline-none focus:ring-4 focus:ring-teal-500/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 sm:text-base"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      </section>

      {/* Demo mode notice */}
      {isDemoMode && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 sm:text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            Running in <strong>Local Demo Mode</strong> (data saved in your browser). Use the{' '}
            <strong>Demo role switcher</strong> in the top bar to test Admin, User, and Guest views.
            When ready to go live on Firebase, add your config to <code className="font-mono">.env</code>{' '}
            following <code className="font-mono">FIREBASE_SETUP.md</code>.
          </p>
        </div>
      )}

      {/* Songs grid */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
            Song Library{' '}
            <span className="ml-1 text-sm font-medium text-stone-500 dark:text-zinc-400">
              ({filteredSongs.length})
            </span>
          </h2>
        </div>

        {loading ? (
          <div className="grid gap-3.5 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-2xl border border-stone-200 bg-stone-100 dark:border-zinc-800 dark:bg-zinc-900"
              />
            ))}
          </div>
        ) : filteredSongs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/60">
            <Music2 className="mx-auto mb-2 h-8 w-8 text-stone-400" />
            <p className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
              No matching songs found
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              Try a different keyword.
            </p>
          </div>
        ) : (
          <div className="grid gap-3.5 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]">
            {filteredSongs.map((song) => {
              const personal = savedKeys[song.id];
              const effectiveSteps =
                personal?.transposeSteps ?? song.defaultTransposeSteps ?? 0;
              const displayKey = transposeKey(song.originalKey, effectiveSteps);
              const isCustomKey = effectiveSteps !== 0;

              return (
                <article
                  key={song.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-700"
                >
                  <Link to={`/song/${song.id}`} className="flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-stone-900 group-hover:text-teal-800 dark:text-zinc-100 dark:group-hover:text-teal-300">
                          {song.title}
                        </h3>
                        <p className="mt-0.5 truncate text-xs font-medium text-stone-500 dark:text-zinc-400">
                          {song.artist}
                        </p>
                      </div>
                      <span
                        title={
                          isCustomKey
                            ? `Saved default key (original: ${song.originalKey})`
                            : `Key ${song.originalKey}`
                        }
                        className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-sm font-bold ring-1 ${
                          isCustomKey
                            ? 'bg-teal-700 text-white ring-teal-700 dark:bg-teal-600 dark:ring-teal-500'
                            : 'bg-teal-50 text-teal-800 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-800/80'
                        }`}
                      >
                        {displayKey}
                      </span>
                    </div>
                  </Link>

                  <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500 dark:border-zinc-800 dark:text-zinc-400">
                    <span>Chords &amp; Lyrics</span>
                    <button
                      type="button"
                      onClick={() => setModalSong(song)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-teal-700 transition-colors hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/60"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Playlist
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Public shared playlists preview */}
      {publicPlaylists.length > 0 && (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
              Shared Setlists
            </h2>
            <Link
              to="/playlists"
              className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              Manage my playlists →
            </Link>
          </div>
          <div className="grid gap-3.5 sm:gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]">
            {publicPlaylists.slice(0, 3).map((pl) => (
              <Link
                key={pl.id}
                to={`/playlist/${pl.id}`}
                className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition-all hover:border-teal-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-stone-900 dark:text-zinc-100">{pl.name}</h3>
                  <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {pl.items.length} songs
                  </span>
                </div>
                {pl.description && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-stone-500 dark:text-zinc-400">
                    {pl.description}
                  </p>
                )}
                <p className="mt-3 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                  By {pl.ownerName} · Public link
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {modalSong && (
        <AddToPlaylistModal
          song={modalSong}
          transposeSteps={0}
          onClose={() => setModalSong(null)}
          onAdded={(name) => setToast(`Added "${modalSong.title}" to ${name}`)}
        />
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-4 z-50 rounded-xl bg-stone-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-lg dark:bg-teal-700 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:text-left">
          {toast}
        </div>
      )}
    </main>
  );
}
