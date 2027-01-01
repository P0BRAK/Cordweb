import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  CloudDownload,
  Copy,
  Globe,
  GripVertical,
  Loader2,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatTransposeDelta, transposeKey } from '../lib/chords';
import {
  formatOfflineBundleSize,
  getOfflinePlaylistBundle,
  subscribeOfflineChanges,
  syncOfflinePlaylistIfCached,
  type OfflinePlaylistBundle,
} from '../lib/offlinePlaylists';
import {
  computeDropSlotFromMidpoints,
  isNoOpDrop,
  reorderPlaylistItems,
} from '../lib/playlistOrder';
import {
  disableOfflinePlaylist,
  enableOfflinePlaylist,
  getPlaylist,
  listSongs,
  refreshOfflinePlaylist,
  savePlaylist,
} from '../services/dataService';
import type { Playlist, Song } from '../types';

interface DragState {
  fromIndex: number;
  dropSlot: number;
  clientY: number;
  offsetY: number;
  left: number;
  width: number;
}

function DropIndicator() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex items-center py-0.5"
    >
      <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-teal-600 bg-white dark:border-teal-400 dark:bg-zinc-900" />
      <span className="h-1 flex-1 rounded-full bg-teal-600 dark:bg-teal-400" />
      <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-teal-600 bg-white dark:border-teal-400 dark:bg-zinc-900" />
    </div>
  );
}

export function PlaylistDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isOnline = useOnlineStatus();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [addSongId, setAddSongId] = useState('');
  const [copied, setCopied] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [offlineBundle, setOfflineBundle] = useState<OfflinePlaylistBundle | null>(() =>
    id ? getOfflinePlaylistBundle(id) : null
  );
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragStateRef = useRef<DragState | null>(null);
  const playlistRef = useRef<Playlist | null>(null);

  dragStateRef.current = dragState;
  playlistRef.current = playlist;

  useEffect(() => {
    if (!id) {
      setOfflineBundle(null);
      return;
    }
    const sync = () => setOfflineBundle(getOfflinePlaylistBundle(id));
    sync();
    return subscribeOfflineChanges(sync);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    Promise.all([
      getPlaylist(id).catch(() => null),
      listSongs().catch(() => []),
    ])
      .then(([pl, allSongs]) => {
        if (!active) return;
        const cached = getOfflinePlaylistBundle(id);
        setPlaylist(pl ?? cached?.playlist ?? null);
        setSongs(allSongs);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, isOnline]);

  const songMap = useMemo(() => {
    const map = new Map<string, Song>();
    if (offlineBundle?.songs) {
      Object.values(offlineBundle.songs).forEach((s) => {
        if (s?.id) map.set(s.id, s);
      });
    }
    songs.forEach((s) => map.set(s.id, s));
    return map;
  }, [songs, offlineBundle]);

  const isOwner = Boolean(user && playlist && user.uid === playlist.ownerId);
  const canEdit = isOwner && isOnline;
  const canView = Boolean(playlist && (playlist.isPublic || isOwner || Boolean(offlineBundle)));

  const persist = async (next: Playlist, knownSongs?: readonly Song[]): Promise<boolean> => {
    const previous = playlistRef.current;
    setSaveError(null);
    setPlaylist(next);
    try {
      const saved = await savePlaylist(next);
      setPlaylist(saved);
      syncOfflinePlaylistIfCached(saved, knownSongs ?? songs);
      return true;
    } catch {
      if (previous) {
        setPlaylist(previous);
      }
      setSaveError('Could not save playlist changes. Please try again.');
      return false;
    }
  };

  const handleToggleOffline = async () => {
    if (!playlist || offlineBusy) return;
    setSaveError(null);

    if (offlineBundle) {
      if (
        !isOnline &&
        !window.confirm(
          "You're currently offline. Removing this offline copy means you won't be able to view it until you reconnect. Continue?"
        )
      ) {
        return;
      }
      disableOfflinePlaylist(playlist.id);
      setOfflineBundle(null);
      return;
    }

    if (!isOnline) {
      setSaveError('Connect to the internet to download this playlist for offline use.');
      return;
    }

    setOfflineBusy(true);
    try {
      const bundle = await enableOfflinePlaylist(playlist, Array.from(songMap.values()));
      setOfflineBundle(bundle);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not save playlist for offline use. Please try again.'
      );
    } finally {
      setOfflineBusy(false);
    }
  };

  const handleRefreshOffline = async () => {
    if (!playlist || !isOnline || offlineBusy) return;
    setSaveError(null);
    setOfflineBusy(true);
    try {
      const updated = await refreshOfflinePlaylist(playlist.id);
      if (updated) {
        setOfflineBundle(updated);
        setPlaylist(updated.playlist);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Could not sync offline playlist. Please try again.'
      );
    } finally {
      setOfflineBusy(false);
    }
  };

  const isDragging = dragState !== null;

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      const pl = playlistRef.current;
      if (!current || !pl) return;

      // Auto-scroll smoothly when dragging near top or bottom viewport edges
      const edgeThreshold = 64;
      if (e.clientY < edgeThreshold) {
        window.scrollBy(0, -10);
      } else if (e.clientY > window.innerHeight - edgeThreshold) {
        window.scrollBy(0, 10);
      }

      const rects = pl.items.map((_, i) => {
        const el = rowRefs.current[i];
        if (!el) return { top: 0, height: 0 };
        const r = el.getBoundingClientRect();
        return { top: r.top, height: r.height };
      });
      const dropSlot = computeDropSlotFromMidpoints(e.clientY, rects);

      setDragState((prev) =>
        prev ? { ...prev, clientY: e.clientY, dropSlot } : null
      );
    };

    const finishDrag = () => {
      const current = dragStateRef.current;
      const pl = playlistRef.current;
      setDragState(null);
      if (!current || !pl) return;
      if (isNoOpDrop(current.fromIndex, current.dropSlot)) return;

      const nextItems = reorderPlaylistItems(
        pl.items,
        current.fromIndex,
        current.dropSlot
      );
      void persist({ ...pl, items: nextItems });
    };

    const cancelDrag = () => {
      setDragState(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelDrag();
      }
    };

    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', cancelDrag);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', cancelDrag);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDragging]);

  const startDrag = (idx: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rowEl = rowRefs.current[idx];
    if (!rowEl) return;

    e.preventDefault();
    const rect = rowEl.getBoundingClientRect();
    setDragState({
      fromIndex: idx,
      dropSlot: idx,
      clientY: e.clientY,
      offsetY: e.clientY - rect.top,
      left: rect.left,
      width: rect.width,
    });
  };

  const handleCopyShare = async () => {
    if (!playlist) return;
    if (!playlist.isPublic && isOwner) {
      const ok = await persist({ ...playlist, isPublic: true });
      if (!ok) return;
    }
    const url = `${window.location.origin}/playlist/${playlist.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setSaveError('Could not copy share link to clipboard. Please copy the URL from your browser.');
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    if (!playlist) return;
    const target = idx + dir;
    if (target < 0 || target >= playlist.items.length) return;
    const items = [...playlist.items];
    [items[idx], items[target]] = [items[target], items[idx]];
    await persist({ ...playlist, items });
  };

  const handleKeyDelta = async (idx: number, delta: number) => {
    if (!playlist) return;
    const items = [...playlist.items];
    const nextSteps = items[idx].transposeSteps + delta;
    items[idx] = { ...items[idx], transposeSteps: nextSteps };
    await persist({ ...playlist, items });
  };

  const handleRemove = async (idx: number) => {
    if (!playlist) return;
    const items = playlist.items.filter((_, i) => i !== idx);
    await persist({ ...playlist, items });
  };

  const handleAddSong = async () => {
    if (!playlist || !addSongId) return;
    if (playlist.items.some((i) => i.songId === addSongId)) {
      setAddSongId('');
      return;
    }
    const items = [...playlist.items, { songId: addSongId, transposeSteps: 0 }];
    const ok = await persist({ ...playlist, items }, songs);
    if (ok) {
      setAddSongId('');
    }
  };

  const handleDuplicate = async () => {
    if (!playlist || !user) return;
    setSaveError(null);
    try {
      const copy = await savePlaylist({
        name: `${playlist.name} (Copy)`,
        description: playlist.description,
        ownerId: user.uid,
        ownerName: user.displayName,
        isPublic: false,
        items: playlist.items.map((item) => ({ ...item })),
      });
      navigate(`/playlist/${copy.id}`);
    } catch {
      setSaveError('Could not duplicate playlist. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-stone-200 dark:bg-zinc-800" />
        <div className="mt-6 h-64 animate-pulse rounded-2xl bg-stone-100 dark:bg-zinc-900" />
      </div>
    );
  }

  if (!playlist || !canView) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Lock className="mx-auto mb-3 h-10 w-10 text-stone-400" />
        <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
          {!playlist ? 'Playlist not found' : 'This playlist is private'}
        </h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-zinc-400">
          {!playlist
            ? 'The playlist link may be invalid or deleted.'
            : 'Ask the owner to make this playlist public to view it.'}
        </p>
        <Link
          to="/playlists"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Playlists
        </Link>
      </div>
    );
  }

  const availableSongs = songs.filter(
    (s) => !playlist.items.some((item) => item.songId === s.id)
  );

  return (
    <main className="mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
      <Link
        to="/playlists"
        className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-teal-700 dark:text-zinc-400 dark:hover:text-teal-400"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Playlists
      </Link>

      {/* Header card */}
      <div className="mb-6 rounded-3xl border border-stone-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  playlist.isPublic
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                    : 'bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-zinc-400'
                }`}
              >
                {playlist.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                {playlist.isPublic ? 'Public & Shareable' : 'Private'}
              </span>
              {offlineBundle && (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-100/80 px-2.5 py-0.5 text-[11px] font-semibold text-teal-900 dark:bg-teal-900/50 dark:text-teal-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Offline ready · {Object.keys(offlineBundle.songs).length}{' '}
                  {Object.keys(offlineBundle.songs).length === 1 ? 'song' : 'songs'} (
                  {formatOfflineBundleSize(offlineBundle)})
                </span>
              )}
              <span className="text-xs text-stone-500 dark:text-zinc-400">
                by {playlist.ownerName}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-zinc-50 sm:text-3xl">
              {playlist.name}
            </h1>
            {playlist.description && (
              <p className="mt-1.5 text-sm text-stone-600 dark:text-zinc-400">
                {playlist.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(offlineBundle)}
              disabled={offlineBusy || (!isOnline && !offlineBundle)}
              onClick={handleToggleOffline}
              title={
                !isOnline && !offlineBundle
                  ? 'Connect to the internet to download for offline use'
                  : offlineBundle
                  ? 'Remove offline copy'
                  : 'Cache all songs, lyrics, chords, and order for offline use'
              }
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                offlineBundle
                  ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200 dark:hover:bg-teal-900/60'
                  : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              {offlineBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : offlineBundle ? (
                <CheckCircle2 className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              ) : (
                <CloudDownload className="h-4 w-4" />
              )}
              <span>{offlineBusy ? 'Saving...' : 'Available Offline'}</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  offlineBundle ? 'bg-teal-700 dark:bg-teal-500' : 'bg-stone-300 dark:bg-zinc-600'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                    offlineBundle ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>

            {offlineBundle && isOnline && (
              <button
                type="button"
                disabled={offlineBusy}
                onClick={handleRefreshOffline}
                title="Refresh offline cache with latest songs and lyrics"
                aria-label="Sync offline playlist"
                className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 hover:text-teal-700 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${offlineBusy ? 'animate-spin' : ''}`} />
              </button>
            )}

            {(playlist.isPublic || isOwner) && (isOnline || playlist.isPublic) && (
              <button
                type="button"
                onClick={handleCopyShare}
                disabled={!playlist.isPublic && !isOnline}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" /> Link Copied!
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" />
                    {playlist.isPublic ? 'Copy Share Link' : 'Make Public & Copy Link'}
                  </>
                )}
              </button>
            )}

            {user && !isOwner && playlist.isPublic && isOnline && (
              <button
                type="button"
                onClick={handleDuplicate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <Copy className="h-4 w-4" />
                Save a Copy
              </button>
            )}
          </div>
        </div>
      </div>

      {!isOnline && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200 sm:text-sm"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Offline mode — viewing cached setlist. Reconnect to edit order or add songs.
          </span>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <span>{saveError}</span>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="shrink-0 text-xs font-semibold underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Song list */}
      {canEdit && playlist.items.length > 1 && (
        <p className="mb-2 flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
          <GripVertical className="h-3.5 w-3.5" />
          Drag the handle to reorder songs
        </p>
      )}

      <div className="space-y-2.5">
        {playlist.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            No songs in this playlist yet.
          </div>
        ) : (
          playlist.items.map((item, idx) => {
            const song = songMap.get(item.songId);
            const isBeingDragged = dragState?.fromIndex === idx;
            const showDropBefore =
              dragState !== null &&
              dragState.dropSlot === idx &&
              !isNoOpDrop(dragState.fromIndex, dragState.dropSlot);
            const canDrag = canEdit && playlist.items.length > 1;

            if (!song) {
              return (
                <div key={`${item.songId}-${idx}`}>
                  {showDropBefore && <DropIndicator />}
                  <div
                    ref={(el) => {
                      rowRefs.current[idx] = el;
                    }}
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs text-stone-500 transition-all ${
                      isBeingDragged
                        ? 'border-dashed border-teal-400 bg-teal-50/40 opacity-45 dark:border-teal-600 dark:bg-teal-950/20'
                        : 'border-stone-200 bg-stone-50 dark:border-zinc-800 dark:bg-zinc-900/60'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {canDrag && (
                        <button
                          type="button"
                          onPointerDown={(e) => startDrag(idx, e)}
                          aria-label="Drag to reorder song"
                          title="Drag to reorder"
                          className="flex h-7 w-7 shrink-0 touch-none select-none cursor-grab items-center justify-center rounded-lg text-stone-400 hover:bg-stone-200/70 hover:text-stone-700 active:cursor-grabbing dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <GripVertical className="h-4 w-4" />
                        </button>
                      )}
                      <span>Unavailable song ({item.songId})</span>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleRemove(idx)}
                        className="text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const targetKey = transposeKey(song.originalKey, item.transposeSteps);

            return (
              <div key={`${item.songId}-${idx}`}>
                {showDropBefore && <DropIndicator />}
                <div
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-xs transition-all ${
                    isBeingDragged
                      ? 'border-dashed border-teal-400 bg-teal-50/40 opacity-45 dark:border-teal-600 dark:bg-teal-950/20'
                      : 'border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
                    {canDrag && (
                      <button
                        type="button"
                        onPointerDown={(e) => startDrag(idx, e)}
                        aria-label={`Drag to reorder ${song.title}`}
                        title="Drag to reorder"
                        className="flex h-8 w-7 shrink-0 touch-none select-none cursor-grab items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-stone-100 hover:text-teal-700 active:cursor-grabbing dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-teal-400"
                      >
                        <GripVertical className="h-4.5 w-4.5" />
                      </button>
                    )}
                    <Link
                      to={`/song/${song.id}?playlist=${playlist.id}`}
                      className="group flex min-w-0 flex-1 items-center gap-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-100 font-mono text-xs font-bold text-stone-500 dark:bg-zinc-800 dark:text-zinc-400">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-stone-900 group-hover:text-teal-700 dark:text-zinc-100 dark:group-hover:text-teal-400">
                          {song.title}
                        </h3>
                        <p className="truncate text-xs text-stone-500 dark:text-zinc-400">
                          {song.artist}
                          {item.note ? ` · ${item.note}` : ''}
                        </p>
                      </div>
                    </Link>
                  </div>

                  {/* Saved key display / inline transpose controls for owner */}
                  <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
                    {canEdit ? (
                      <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-0.5 dark:border-zinc-700 dark:bg-zinc-800">
                        <button
                          type="button"
                          onClick={() => handleKeyDelta(idx, -1)}
                          aria-label="Lower key"
                          className="flex h-6.5 w-6.5 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-zinc-900"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-[54px] text-center font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                          {targetKey}
                          {item.transposeSteps !== 0 && (
                            <span className="ml-1 text-[10px] opacity-75">
                              ({formatTransposeDelta(item.transposeSteps)})
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleKeyDelta(idx, 1)}
                          aria-label="Raise key"
                          className="flex h-6.5 w-6.5 items-center justify-center rounded-lg hover:bg-white dark:hover:bg-zinc-900"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                        Key {targetKey}
                      </span>
                    )}

                    {canEdit && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          aria-label="Move song up"
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === playlist.items.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          aria-label="Move song down"
                          className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(idx)}
                          aria-label="Remove song"
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {dragState !== null &&
          dragState.dropSlot === playlist.items.length &&
          !isNoOpDrop(dragState.fromIndex, dragState.dropSlot) && <DropIndicator />}
      </div>

      {/* Floating drag preview card */}
      {dragState !== null && (() => {
        const draggedItem = playlist.items[dragState.fromIndex];
        if (!draggedItem) return null;
        const draggedSong = songMap.get(draggedItem.songId);
        const draggedKey = draggedSong
          ? transposeKey(draggedSong.originalKey, draggedItem.transposeSteps)
          : null;

        return (
          <div
            aria-hidden="true"
            style={{
              top: `${dragState.clientY - dragState.offsetY}px`,
              left: `${dragState.left}px`,
              width: `${dragState.width}px`,
            }}
            className="pointer-events-none fixed z-50 flex items-center justify-between gap-3 rounded-2xl border border-teal-500 bg-white/95 px-4 py-3 shadow-xl ring-2 ring-teal-600/30 backdrop-blur-xs dark:bg-zinc-900/95"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <GripVertical className="h-4.5 w-4.5 shrink-0 text-teal-700 dark:text-teal-400" />
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-100 font-mono text-xs font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                {dragState.fromIndex + 1}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-stone-900 dark:text-zinc-100">
                  {draggedSong ? draggedSong.title : `Unavailable song (${draggedItem.songId})`}
                </p>
                {draggedSong && (
                  <p className="truncate text-xs text-stone-500 dark:text-zinc-400">
                    {draggedSong.artist}
                  </p>
                )}
              </div>
            </div>
            {draggedKey && (
              <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                {draggedKey}
              </span>
            )}
          </div>
        );
      })()}

      {/* Add song bar (owner only while online) */}
      {canEdit && availableSongs.length > 0 && (
        <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row">
          <select
            value={addSongId}
            onChange={(e) => setAddSongId(e.target.value)}
            className="min-w-0 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 sm:flex-1"
          >
            <option value="">Select a song to add...</option>
            {availableSongs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} — {s.artist} ({s.originalKey})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!addSongId}
            onClick={handleAddSong}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Song
          </button>
        </div>
      )}
    </main>
  );
}
