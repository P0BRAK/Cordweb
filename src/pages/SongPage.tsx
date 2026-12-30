import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ListMusic,
  RotateCw,
} from 'lucide-react';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { ChordSheet } from '../components/ChordSheet';
import { TransposeBar } from '../components/TransposeBar';
import { useAuth } from '../context/AuthContext';
import { useOrientation } from '../hooks/useOrientation';
import { resolvePreferFlats, transposeKey } from '../lib/chords';
import { getPlaylist, getSong } from '../services/dataService';
import type { AlignmentMode, Playlist, Song, SpellingPreference, ViewMode } from '../types';

export function SongPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isLandscape, isCompactLandscape } = useOrientation();

  const playlistId = searchParams.get('playlist');
  const keyParam = searchParams.get('key');

  const [song, setSong] = useState<Song | null>(null);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [transposeSteps, setTransposeSteps] = useState(0);
  const [spelling, setSpelling] = useState<SpellingPreference>('auto');
  const [viewMode, setViewMode] = useState<ViewMode>('portrait');
  const [alignmentMode, setAlignmentMode] = useState<AlignmentMode>('paired');
  const [fontSize, setFontSize] = useState(16);
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(2);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const scrollAccumulatorRef = useRef(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setAutoScroll(false);

    Promise.all([
      getSong(id),
      playlistId ? getPlaylist(playlistId) : Promise.resolve(null),
    ])
      .then(([songData, playlistData]) => {
        if (!active) return;
        setSong(songData);
        setPlaylist(playlistData);

        if (playlistData) {
          const item = playlistData.items.find((i) => i.songId === id);
          if (item) {
            setTransposeSteps(item.transposeSteps);
            return;
          }
        }
        if (keyParam !== null && !Number.isNaN(Number(keyParam))) {
          setTransposeSteps(Number(keyParam));
        } else {
          setTransposeSteps(0);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, playlistId, keyParam]);

  // Smooth auto-scroll via requestAnimationFrame
  useEffect(() => {
    if (!autoScroll) return;
    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const pxPerSec = 14 + scrollSpeed * 12;
      scrollAccumulatorRef.current += dt * pxPerSec;

      if (scrollAccumulatorRef.current >= 1) {
        const delta = Math.floor(scrollAccumulatorRef.current);
        scrollAccumulatorRef.current -= delta;
        window.scrollBy(0, delta);

        const atBottom =
          window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
        if (atBottom) {
          setAutoScroll(false);
          return;
        }
      }
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [autoScroll, scrollSpeed]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const effectiveLayout: 'portrait' | 'sections' | 'phrases' = useMemo(() => {
    if (viewMode === 'auto') {
      return isLandscape ? 'sections' : 'portrait';
    }
    return viewMode;
  }, [viewMode, isLandscape]);

  const currentKey = song ? transposeKey(song.originalKey, transposeSteps, spelling) : '';
  const preferFlats = resolvePreferFlats(currentKey, spelling);

  // Playlist navigation (prev/next song)
  const playlistNav = useMemo(() => {
    if (!playlist || !id) return null;
    const idx = playlist.items.findIndex((i) => i.songId === id);
    if (idx < 0) return null;
    return {
      index: idx,
      total: playlist.items.length,
      prev: idx > 0 ? playlist.items[idx - 1].songId : null,
      next: idx < playlist.items.length - 1 ? playlist.items[idx + 1].songId : null,
    };
  }, [playlist, id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-stone-200 dark:bg-zinc-800" />
        <div className="mt-6 h-80 animate-pulse rounded-2xl bg-stone-100 dark:bg-zinc-900" />
      </div>
    );
  }

  if (!song) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">Song not found</h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-zinc-400">
          This song may have been removed or the link is incorrect.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to songs
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20">
      <TransposeBar
        originalKey={song.originalKey}
        currentKey={currentKey}
        transposeSteps={transposeSteps}
        onTransposeChange={setTransposeSteps}
        spelling={spelling}
        onSpellingChange={setSpelling}
        fontSize={fontSize}
        onFontSizeChange={setFontSize}
        viewMode={viewMode}
        effectiveLayout={effectiveLayout}
        isAutoLandscape={viewMode === 'auto' && isLandscape}
        onViewModeChange={setViewMode}
        alignmentMode={alignmentMode}
        onAlignmentModeChange={setAlignmentMode}
        autoScroll={autoScroll}
        onToggleAutoScroll={() => setAutoScroll((v) => !v)}
        scrollSpeed={scrollSpeed}
        onScrollSpeedChange={setScrollSpeed}
        onAddToPlaylist={() => setShowPlaylistModal(true)}
        compact={isCompactLandscape}
      />

      <main
        className={`safe-x mx-auto sm:px-6 lg:px-8 ${
          effectiveLayout === 'portrait' ? 'max-w-7xl' : 'w-full'
        } ${isCompactLandscape ? 'py-3' : 'py-6'}`}
      >
        {/* Playlist Setlist Navigation Bar */}
        {playlist && playlistNav && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200/80 bg-teal-50/70 px-3 py-2 text-xs dark:border-teal-900/70 dark:bg-teal-950/35">
            <Link
              to={`/playlist/${playlist.id}`}
              className="flex min-w-0 items-center gap-1.5 font-semibold text-teal-900 hover:underline dark:text-teal-200"
            >
              <ListMusic className="h-4 w-4 shrink-0" />
              <span className="truncate">{playlist.name}</span>
              <span className="shrink-0 font-mono text-teal-700 dark:text-teal-400">
                ({playlistNav.index + 1}/{playlistNav.total})
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!playlistNav.prev}
                onClick={() =>
                  playlistNav.prev &&
                  navigate(`/song/${playlistNav.prev}?playlist=${playlist.id}`)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-teal-900 shadow-xs disabled:opacity-40 dark:bg-zinc-900 dark:text-teal-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={!playlistNav.next}
                onClick={() =>
                  playlistNav.next &&
                  navigate(`/song/${playlistNav.next}?playlist=${playlist.id}`)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-teal-900 shadow-xs disabled:opacity-40 dark:bg-zinc-900 dark:text-teal-200"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Song header */}
        <div
          className={`flex flex-wrap items-end justify-between gap-3 ${
            isCompactLandscape ? 'mb-3' : 'mb-6'
          }`}
        >
          <div>
            {!isCompactLandscape && (
              <Link
                to="/"
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Library
              </Link>
            )}
            <h1
              className={`font-extrabold tracking-tight text-stone-900 dark:text-zinc-50 ${
                isCompactLandscape ? 'text-xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              {song.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-600 dark:text-zinc-400">
              <span className="font-medium">{song.artist}</span>
              {isLandscape && effectiveLayout !== 'portrait' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-100/80 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                  <RotateCw className="h-3 w-3" />
                  Landscape · {effectiveLayout === 'phrases' ? 'Phrase Rows' : 'Section Cards'}
                </span>
              )}
            </div>
          </div>

          {user?.isAdmin && (
            <Link
              to={`/admin?edit=${song.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-xs hover:border-teal-400 hover:text-teal-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Song
            </Link>
          )}
        </div>

        {/* Chord Sheet */}
        <ChordSheet
          content={song.content}
          transposeSteps={transposeSteps}
          preferFlats={preferFlats}
          layout={effectiveLayout}
          alignmentMode={alignmentMode}
          fontSize={fontSize}
        />

        {/* Helpful mobile orientation tip when in portrait */}
        {!isLandscape && (
          <p className="mt-8 text-center text-xs text-stone-400 dark:text-zinc-500">
            Tip: Rotate your phone or tablet sideways for automatic horizontal landscape sections, or tap <strong>Phrases</strong> above to split lyrics into wide horizontal lines.
          </p>
        )}
      </main>

      {showPlaylistModal && (
        <AddToPlaylistModal
          song={song}
          transposeSteps={transposeSteps}
          onClose={() => setShowPlaylistModal(false)}
          onAdded={(name) => setToast(`Saved to "${name}"`)}
        />
      )}

      {toast && (
        <div className="fixed inset-x-4 bottom-4 z-50 rounded-xl bg-stone-900 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-lg dark:bg-teal-700 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:text-left">
          {toast}
        </div>
      )}
    </div>
  );
}
