import { useEffect, useState } from 'react';
import { Check, ListMusic, LogIn, Plus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatTransposeDelta, transposeKey } from '../lib/chords';
import { listUserPlaylists, savePlaylist } from '../services/dataService';
import type { Playlist, Song } from '../types';

interface AddToPlaylistModalProps {
  song: Song;
  transposeSteps: number;
  onClose: () => void;
  onAdded?: (playlistName: string) => void;
}

export function AddToPlaylistModal({
  song,
  transposeSteps,
  onClose,
  onAdded,
}: AddToPlaylistModalProps) {
  const { user, signInWithGoogle } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveCurrentKey, setSaveCurrentKey] = useState(transposeSteps !== 0);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let active = true;
    listUserPlaylists(user.uid)
      .then((list) => {
        if (active) setPlaylists(list);
      })
      .catch(() => {
        if (active) setError('Could not load your playlists.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const effectiveSteps = saveCurrentKey ? transposeSteps : 0;
  const targetKey = transposeKey(song.originalKey, effectiveSteps);

  const handleAddToExisting = async (pl: Playlist) => {
    setBusyId(pl.id);
    setError(null);
    try {
      const existingIdx = pl.items.findIndex((i) => i.songId === song.id);
      const nextItems = [...pl.items];
      if (existingIdx >= 0) {
        nextItems[existingIdx] = {
          ...nextItems[existingIdx],
          transposeSteps: effectiveSteps,
        };
      } else {
        nextItems.push({ songId: song.id, transposeSteps: effectiveSteps });
      }
      const updated = await savePlaylist({ ...pl, items: nextItems });
      setPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      onAdded?.(updated.name);
      onClose();
    } catch {
      setError('Failed to update playlist.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await savePlaylist({
        name: newName.trim(),
        description: '',
        ownerId: user.uid,
        ownerName: user.displayName,
        isPublic: true,
        items: [{ songId: song.id, transposeSteps: effectiveSteps }],
      });
      onAdded?.(created.name);
      onClose();
    } catch {
      setError('Failed to create playlist.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
              Add to Playlist
            </h2>
            <p className="text-xs text-stone-500 dark:text-zinc-400">
              {song.title} · {song.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!user ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-center dark:border-zinc-800 dark:bg-zinc-950/60">
            <ListMusic className="mx-auto mb-2 h-8 w-8 text-teal-700 dark:text-teal-400" />
            <p className="text-sm font-semibold text-stone-800 dark:text-zinc-200">
              Sign in to save playlists
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
              Create your own setlists with saved keys and share them via link.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <LogIn className="h-4 w-4" />
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            {transposeSteps !== 0 && (
              <label className="mb-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs font-medium text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-200">
                <input
                  type="checkbox"
                  checked={saveCurrentKey}
                  onChange={(e) => setSaveCurrentKey(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
                <span>
                  Save transposed key{' '}
                  <strong className="font-mono">
                    {targetKey} ({formatTransposeDelta(transposeSteps)})
                  </strong>
                </span>
              </label>
            )}

            {error && (
              <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {loading ? (
                <p className="py-4 text-center text-sm text-stone-500">Loading playlists...</p>
              ) : playlists.length === 0 ? (
                <p className="py-3 text-center text-xs text-stone-500 dark:text-zinc-400">
                  No playlists yet — create your first one below.
                </p>
              ) : (
                playlists.map((pl) => {
                  const alreadyIn = pl.items.some((i) => i.songId === song.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      disabled={busyId === pl.id}
                      onClick={() => handleAddToExisting(pl)}
                      className="flex w-full items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2.5 text-left transition-colors hover:border-teal-400 hover:bg-teal-50/50 dark:border-zinc-800 dark:hover:border-teal-700 dark:hover:bg-teal-950/30"
                    >
                      <div>
                        <p className="text-sm font-semibold text-stone-900 dark:text-zinc-100">
                          {pl.name}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-zinc-400">
                          {pl.items.length} {pl.items.length === 1 ? 'song' : 'songs'} ·{' '}
                          {pl.isPublic ? 'Public' : 'Private'}
                        </p>
                      </div>
                      {alreadyIn ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/60 dark:text-teal-300">
                          <Check className="h-3 w-3" /> Update key
                        </span>
                      ) : (
                        <Plus className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleCreate}
              className="mt-4 border-t border-stone-200 pt-4 dark:border-zinc-800"
            >
              <label className="mb-1.5 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                Or create a new playlist
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Friday Acoustic Set"
                  className="min-w-0 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 sm:flex-1"
                />
                <button
                  type="submit"
                  disabled={!newName.trim() || creating}
                  className="shrink-0 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
                >
                  {creating ? '...' : 'Create'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
