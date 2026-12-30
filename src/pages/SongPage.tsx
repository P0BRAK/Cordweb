import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ListMusic,
  Minimize2,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import { AddToPlaylistModal } from '../components/AddToPlaylistModal';
import { ChordSheet } from '../components/ChordSheet';
import { TransposeBar } from '../components/TransposeBar';
import { useAuth } from '../context/AuthContext';
import { useOrientation } from '../hooks/useOrientation';
import { parseChordPro } from '../lib/chordpro';
import { resolvePreferFlats, transposeKey } from '../lib/chords';
import { computeMaxFitColumns, pickBestFitLayout, roundFontSize } from '../lib/fitLayout';
import { resolveInitialSongKey } from '../lib/songKeyPrefs';
import {
  clearUserSongKey,
  getPlaylist,
  getSong,
  getUserSavedSongKey,
  saveUserSongKey,
  updateSongGlobalDefaultKey,
} from '../services/dataService';
import type { AlignmentMode, Playlist, SavedSongKey, Song, SpellingPreference, ViewMode } from '../types';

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
  const [savedPersonalKey, setSavedPersonalKey] = useState<SavedSongKey | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [transposeSteps, setTransposeSteps] = useState(0);
  const [spelling, setSpelling] = useState<SpellingPreference>('auto');
  const [viewMode, setViewMode] = useState<ViewMode>('portrait');
  const [alignmentMode, setAlignmentMode] = useState<AlignmentMode>('paired');
  const [fontSize, setFontSize] = useState(16);
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(2);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [controlsHidden, setControlsHidden] = useState(false);
  const [fitToPage, setFitToPage] = useState(true);
  const [fitResult, setFitResult] = useState<{ fontSize: number; columns: number; overflow: boolean }>({
    fontSize: 14,
    columns: 2,
    overflow: false,
  });
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [toast, setToast] = useState<string | null>(null);

  const scrollAccumulatorRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const usedNativeFullscreenRef = useRef(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const enterFullScreen = useCallback(async () => {
    setAutoScroll(false);
    setIsFullScreen(true);
    setControlsHidden(false);
    setFitToPage(true);
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        usedNativeFullscreenRef.current = true;
      }
    } catch {
      // Fallback to viewport stage full-screen when native Fullscreen API is unavailable (e.g. iOS Safari)
      usedNativeFullscreenRef.current = false;
    }
  }, []);

  const exitFullScreen = useCallback(async () => {
    setIsFullScreen(false);
    setControlsHidden(false);
    usedNativeFullscreenRef.current = false;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit fullscreen errors
    }
  }, []);

  const toggleFullScreen = useCallback(() => {
    if (isFullScreen) {
      void exitFullScreen();
    } else {
      void enterFullScreen();
    }
  }, [isFullScreen, enterFullScreen, exitFullScreen]);

  // Manage navbar hiding, Escape key, native fullscreen sync, and Wake Lock
  useEffect(() => {
    const root = document.documentElement;
    if (isFullScreen) {
      root.classList.add('song-fullscreen');
    } else {
      root.classList.remove('song-fullscreen');
    }

    if (!isFullScreen) return;

    const releaseWakeLock = () => {
      const lock = wakeLockRef.current;
      wakeLockRef.current = null;
      if (lock) {
        void lock.release().catch(() => {});
      }
    };

    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          const sentinel = await navigator.wakeLock.request('screen');
          wakeLockRef.current = sentinel;
        }
      } catch {
        // Wake Lock API unsupported or blocked by power-saving mode
      }
    };

    const handleFullscreenChange = () => {
      if (usedNativeFullscreenRef.current && !document.fullscreenElement) {
        usedNativeFullscreenRef.current = false;
        setIsFullScreen(false);
        setControlsHidden(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setIsFullScreen(false);
        setControlsHidden(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseWakeLock();
    };
  }, [isFullScreen]);

  // Always clean up stage full-screen when leaving the song page
  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('song-fullscreen');
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setAutoScroll(false);

    Promise.all([
      getSong(id),
      playlistId ? getPlaylist(playlistId) : Promise.resolve(null),
      getUserSavedSongKey(id, user?.uid),
    ])
      .then(([songData, playlistData, personalKey]) => {
        if (!active) return;
        setSong(songData);
        setPlaylist(playlistData);
        setSavedPersonalKey(personalKey);

        const playlistItem = playlistData?.items.find((i) => i.songId === id);
        const resolved = resolveInitialSongKey({
          playlistTransposeSteps: playlistItem?.transposeSteps,
          urlKeyParam: keyParam,
          personalSavedKey: personalKey,
          song: songData,
        });
        setTransposeSteps(resolved.transposeSteps);
        setSpelling(resolved.spelling);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, playlistId, keyParam, user?.uid]);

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

  const sectionCount = useMemo(() => {
    if (!song) return 0;
    return parseChordPro(song.content, transposeSteps, preferFlats).length;
  }, [song, transposeSteps, preferFlats]);

  const isFitActive = isFullScreen && fitToPage;

  // Track available full-screen stage size (automatically updates on resize, rotation, or hiding toolbar)
  useEffect(() => {
    if (!isFitActive) return;
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      setStageSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFitActive, controlsHidden, song?.id]);

  // Synchronously calculate the largest readable font size & best column count to fit everything on 1 page
  useLayoutEffect(() => {
    if (!isFitActive || !song || stageSize.width <= 0 || stageSize.height <= 0) return;
    const el = sheetRef.current;
    if (!el) return;

    const stageW = stageSize.width;
    const stageH = stageSize.height;
    const isPhrases = effectiveLayout === 'phrases';

    const prevFontSize = el.style.fontSize;
    const prevColCount = el.style.columnCount;

    const measureFits = (size: number, cols: number): boolean => {
      el.style.fontSize = `${size}px`;
      if (!isPhrases) {
        el.style.columnCount = String(cols);
      }
      // Small 2px tolerance prevents sub-pixel rounding from flickering overflow
      return el.scrollHeight <= stageH + 1 && el.scrollWidth <= stageW + 2;
    };

    const minSize = 7;
    const maxSize = isPhrases ? 22 : 24;
    const maxCols = isPhrases ? 1 : computeMaxFitColumns(stageW, sectionCount);

    const candidates: Array<{ columns: number; fontSize: number; fits: boolean }> = [];

    for (let cols = 1; cols <= maxCols; cols++) {
      // Quick check: if minimum font size doesn't fit, record non-fitting candidate
      if (!measureFits(minSize, cols)) {
        candidates.push({ columns: cols, fontSize: minSize, fits: false });
        continue;
      }

      // Binary search largest fitting font size in [minSize, maxSize]
      let lo = minSize;
      let hi = maxSize;
      let best = minSize;
      for (let step = 0; step < 9; step++) {
        const mid = (lo + hi) / 2;
        if (measureFits(mid, cols)) {
          best = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      candidates.push({ columns: cols, fontSize: roundFontSize(best), fits: true });
    }

    const winner = pickBestFitLayout(candidates);
    const nextResult = {
      fontSize: winner.fontSize,
      columns: isPhrases ? 1 : winner.columns,
      overflow: !winner.fits,
    };

    // Apply winning styles immediately to avoid any visual flicker
    el.style.fontSize = `${nextResult.fontSize}px`;
    if (!isPhrases) {
      el.style.columnCount = String(nextResult.columns);
    } else {
      el.style.columnCount = prevColCount;
    }

    setFitResult((prev) =>
      prev.fontSize === nextResult.fontSize &&
      prev.columns === nextResult.columns &&
      prev.overflow === nextResult.overflow
        ? prev
        : nextResult
    );

    if (!el.style.fontSize) {
      el.style.fontSize = prevFontSize;
    }
  }, [
    isFitActive,
    song,
    stageSize.width,
    stageSize.height,
    effectiveLayout,
    alignmentMode,
    transposeSteps,
    preferFlats,
    sectionCount,
  ]);

  const handleFontSizeChange = (next: number) => {
    const clamped = Math.max(8, Math.min(28, Math.round(next)));
    if (isFitActive) {
      setFitToPage(false);
    }
    setFontSize(clamped);
  };

  const handleToggleFitToPage = () => {
    setFitToPage((prev) => !prev);
  };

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

  const activeDefaultSteps = savedPersonalKey?.transposeSteps ?? song?.defaultTransposeSteps ?? 0;
  const activeDefaultSpelling = savedPersonalKey?.spelling ?? song?.defaultSpelling ?? 'auto';
  const isKeySaved =
    transposeSteps === activeDefaultSteps && spelling === activeDefaultSpelling;

  const handleSavePersonalKey = async () => {
    if (!song) return;
    setSavingKey(true);
    try {
      const saved = await saveUserSongKey(song.id, transposeSteps, spelling, user?.uid);
      setSavedPersonalKey(saved);
      setToast(
        transposeSteps === 0
          ? `Reset default key to ${song.originalKey}`
          : `Saved key ${currentKey} as your default`
      );
    } catch {
      setToast('Could not save default key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleSaveGlobalKey = async () => {
    if (!song || !user?.isAdmin) return;
    setSavingKey(true);
    try {
      const updated = await updateSongGlobalDefaultKey(song, transposeSteps, spelling);
      setSong(updated);
      // Clear personal override so global default takes effect cleanly for the admin too
      if (savedPersonalKey) {
        await clearUserSongKey(song.id, user.uid);
        setSavedPersonalKey(null);
      }
      setToast(`Saved key ${currentKey} as default for everyone`);
    } catch {
      setToast('Could not update global default key.');
    } finally {
      setSavingKey(false);
    }
  };

  const compactHeader = isFullScreen || isCompactLandscape;

  return (
    <div
      className={
        isFitActive
          ? 'flex h-dvh flex-col overflow-hidden'
          : isFullScreen
          ? 'min-h-dvh pb-16'
          : 'min-h-screen pb-20'
      }
    >
      {isFullScreen && controlsHidden ? (
        <div className="fixed right-3 top-2 z-40 flex items-center gap-1 rounded-full border border-stone-200/90 bg-white/90 p-1 shadow-md backdrop-blur-md dark:border-zinc-700/90 dark:bg-zinc-900/90">
          <button
            type="button"
            onClick={() => setControlsHidden(false)}
            aria-label="Show controls"
            title="Show controls"
            className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Controls</span>
          </button>
          <button
            type="button"
            onClick={toggleFullScreen}
            aria-label="Exit full screen"
            title="Exit full screen"
            className="inline-flex h-8 items-center gap-1 rounded-full bg-teal-700 px-2.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      ) : (
        <TransposeBar
          originalKey={song.originalKey}
          currentKey={currentKey}
          transposeSteps={transposeSteps}
          onTransposeChange={setTransposeSteps}
          spelling={spelling}
          onSpellingChange={setSpelling}
          fontSize={fontSize}
          displayFontSize={isFitActive ? fitResult.fontSize : fontSize}
          onFontSizeChange={handleFontSizeChange}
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
          isFullScreen={isFullScreen}
          onToggleFullScreen={toggleFullScreen}
          onHideControls={() => setControlsHidden(true)}
          fitToPage={fitToPage}
          onToggleFitToPage={handleToggleFitToPage}
          isKeySaved={isKeySaved}
          isAdmin={Boolean(user?.isAdmin)}
          savingKey={savingKey}
          onSavePersonalKey={() => {
            void handleSavePersonalKey();
          }}
          onSaveGlobalKey={() => {
            void handleSaveGlobalKey();
          }}
          compact={isCompactLandscape}
        />
      )}

      <main
        className={`safe-x mx-auto sm:px-6 lg:px-8 ${
          effectiveLayout === 'portrait' && !isFullScreen ? 'max-w-7xl' : 'w-full'
        } ${
          isFitActive
            ? 'flex min-h-0 flex-1 flex-col py-2'
            : compactHeader
            ? 'py-3'
            : 'py-6'
        }`}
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
        {isFitActive ? (
          <div
            className={`mb-2 flex shrink-0 items-center gap-2.5 ${
              controlsHidden ? 'pr-24 sm:pr-40' : ''
            }`}
          >
            <h1 className="truncate text-base font-extrabold tracking-tight text-stone-900 dark:text-zinc-50 sm:text-lg">
              {song.title}
            </h1>
            <span className="hidden truncate text-xs font-medium text-stone-500 dark:text-zinc-400 sm:inline">
              {song.artist}
            </span>
            <span className="shrink-0 rounded-md bg-teal-50 px-1.5 py-0.5 font-mono text-xs font-bold text-teal-800 ring-1 ring-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-800/80">
              {currentKey}
            </span>
          </div>
        ) : (
          <div
            className={`flex flex-wrap items-end justify-between gap-3 ${
              compactHeader ? 'mb-3' : 'mb-6'
            } ${isFullScreen && controlsHidden ? 'pr-24 sm:pr-40' : ''}`}
          >
            <div>
              {!compactHeader && (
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
                  isFullScreen ? 'text-lg sm:text-xl' : isCompactLandscape ? 'text-xl' : 'text-2xl sm:text-3xl'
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

            {user?.isAdmin && !isFullScreen && (
              <Link
                to={`/admin?edit=${song.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-xs hover:border-teal-400 hover:text-teal-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Song
              </Link>
            )}
          </div>
        )}

        {/* Chord Sheet */}
        {isFitActive ? (
          <div
            ref={stageRef}
            className={`min-h-0 flex-1 pb-1 ${
              fitResult.overflow ? 'overflow-y-auto' : 'overflow-hidden'
            }`}
          >
            <ChordSheet
              sheetRef={sheetRef}
              content={song.content}
              transposeSteps={transposeSteps}
              preferFlats={preferFlats}
              layout={effectiveLayout}
              alignmentMode={alignmentMode}
              fontSize={fitResult.fontSize}
              compactFit
              forcedColumns={effectiveLayout === 'phrases' ? undefined : fitResult.columns}
            />
          </div>
        ) : (
          <ChordSheet
            content={song.content}
            transposeSteps={transposeSteps}
            preferFlats={preferFlats}
            layout={effectiveLayout}
            alignmentMode={alignmentMode}
            fontSize={fontSize}
          />
        )}

        {/* Helpful mobile orientation tip when in portrait */}
        {!isLandscape && !isFullScreen && (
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
