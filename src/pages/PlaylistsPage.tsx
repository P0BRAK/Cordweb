import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CloudDownload,
  Globe,
  ListMusic,
  Loader2,
  Lock,
  LogIn,
  Plus,
  Share2,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  formatOfflineBundleSize,
  listOfflinePlaylistBundles,
  subscribeOfflineChanges,
  type OfflinePlaylistBundle,
} from '../lib/offlinePlaylists';
import {
  deletePlaylist,
  disableOfflinePlaylist,
  enableOfflinePlaylist,
  listPublicPlaylists,
  listUserPlaylists,
  savePlaylist,
} from '../services/dataService';
import type { Playlist } from '../types';

export function PlaylistsPage() {
  const { user, signInWithGoogle } = useAuth();
  const isOnline = useOnlineStatus();
  const [myPlaylists, setMyPlaylists] = useState<Playlist[]>([]);
  const [publicPlaylists, setPublicPlaylists] = useState<Playlist[]>([]);
  const [offlineBundles, setOfflineBundles] = useState<OfflinePlaylistBundle[]>(
    listOfflinePlaylistBundles
  );
  const [busyOfflineId, setBusyOfflineId] = useState<string | null>(null);
  const [offlineError, setOfflineError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setOfflineBundles(listOfflinePlaylistBundles());
    sync();
    return subscribeOfflineChanges(sync);
  }, []);

  const offlineIds = new Set(offlineBundles.map((b) => b.playlist.id));

  const loadData = async () => {
    setLoading(true);
    try {
      const [mine, pub] = await Promise.all([
        user ? listUserPlaylists(user.uid).catch(() => []) : Promise.resolve([]),
        listPublicPlaylists().catch(() => []),
      ]);
      setMyPlaylists(mine);
      setPublicPlaylists(pub.filter((p) => !user || p.ownerId !== user.uid));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isOnline]);

  const handleToggleOffline = async (pl: Playlist) => {
    if (busyOfflineId) return;
    setOfflineError(null);
    if (offlineIds.has(pl.id)) {
      if (
        !isOnline &&
        !window.confirm(
          "You're currently offline. Removing this offline copy means you won't be able to view it until you reconnect. Continue?"
        )
      ) {
        return;
      }
      disableOfflinePlaylist(pl.id);
      return;
    }
    if (!isOnline) {
      setOfflineError('Connect to the internet to download a playlist for offline use.');
      return;
    }
    setBusyOfflineId(pl.id);
    try {
      await enableOfflinePlaylist(pl);
    } catch (err) {
      setOfflineError(
        err instanceof Error
          ? err.message
          : 'Could not cache playlist for offline use.'
      );
    } finally {
      setBusyOfflineId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) return;
    const created = await savePlaylist({
      name: name.trim(),
      description: description.trim(),
      ownerId: user.uid,
      ownerName: user.displayName,
      isPublic,
      items: [],
    });
    setMyPlaylists((prev) => [created, ...prev]);
    setName('');
    setDescription('');
    setIsPublic(true);
    setShowCreate(false);
  };

  const handleTogglePublic = async (pl: Playlist) => {
    const updated = await savePlaylist({ ...pl, isPublic: !pl.isPublic });
    setMyPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleCopyShare = async (pl: Playlist) => {
    const url = `${window.location.origin}/playlist/${pl.id}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(pl.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this playlist permanently?')) return;
    await deletePlaylist(id);
    setMyPlaylists((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <main className="mx-auto w-full max-w-[1680px] px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-zinc-50">
            Playlists
          </h1>
          <p className="mt-0.5 text-sm text-stone-500 dark:text-zinc-400">
            Build setlists with your preferred keys and share them with a single link.
          </p>
        </div>

        {user && isOnline && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            New Playlist
          </button>
        )}
      </div>

      {!isOnline && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200 sm:text-sm"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>You&apos;re offline. Your saved offline playlists are ready below.</span>
        </div>
      )}

      {offlineError && (
        <div
          role="alert"
          className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <span>{offlineError}</span>
          <button
            type="button"
            onClick={() => setOfflineError(null)}
            className="shrink-0 text-xs font-semibold underline hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Prominent Available Offline section when offline or signed out */}
      {offlineBundles.length > 0 && (!isOnline || !user) && (
        <section className="mb-10">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-stone-900 dark:text-zinc-100">
            <CheckCircle2 className="h-4.5 w-4.5 text-teal-700 dark:text-teal-400" />
            Available Offline ({offlineBundles.length})
          </h2>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr))]">
            {offlineBundles.map((bundle) => (
              <div
                key={bundle.playlist.id}
                className="flex flex-col justify-between rounded-2xl border border-teal-200/90 bg-white p-5 shadow-xs dark:border-teal-900/70 dark:bg-zinc-900"
              >
                <Link to={`/playlist/${bundle.playlist.id}`} className="group block">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-stone-900 group-hover:text-teal-700 dark:text-zinc-100 dark:group-hover:text-teal-400">
                      {bundle.playlist.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Offline
                    </span>
                  </div>
                  {bundle.playlist.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-stone-500 dark:text-zinc-400">
                      {bundle.playlist.description}
                    </p>
                  )}
                  <p className="mt-2 text-xs font-medium text-stone-500 dark:text-zinc-400">
                    {bundle.playlist.items.length}{' '}
                    {bundle.playlist.items.length === 1 ? 'song' : 'songs'} ·{' '}
                    {formatOfflineBundleSize(bundle)}
                  </p>
                </Link>
                <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-3 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => void handleToggleOffline(bundle.playlist)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Remove Offline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create form */}
      {user && showCreate && (
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-2xl border border-teal-200 bg-teal-50/40 p-5 dark:border-teal-900/60 dark:bg-teal-950/20"
        >
          <h2 className="mb-3 text-base font-bold text-stone-900 dark:text-zinc-100">
            Create New Playlist
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                Playlist Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sunday Acoustic Set"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note for your band or friends"
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-stone-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              Make public (anyone with the link can view)
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Create Playlist
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Guest prompt */}
      {!user ? (
        <div className="mb-10 rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <ListMusic className="mx-auto mb-3 h-10 w-10 text-teal-700 dark:text-teal-400" />
          <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
            Sign in to create personal playlists
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-500 dark:text-zinc-400">
            Keep your favorite songs organized with custom transposed keys and share public
            setlist links with friends or bandmates.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <LogIn className="h-4 w-4" />
            Sign in with Google
          </button>
        </div>
      ) : (
        <section className="mb-10">
          <h2 className="mb-3 text-base font-bold text-stone-900 dark:text-zinc-100">
            My Playlists ({myPlaylists.length})
          </h2>
          {loading ? (
            <div className="h-28 animate-pulse rounded-2xl bg-stone-100 dark:bg-zinc-900" />
          ) : myPlaylists.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 dark:border-zinc-700 dark:text-zinc-400">
              You haven&apos;t created any playlists yet. Click <strong>New Playlist</strong> above to start!
            </div>
          ) : (
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr))]">
              {myPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <Link to={`/playlist/${pl.id}`} className="group block">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-stone-900 group-hover:text-teal-700 dark:text-zinc-100 dark:group-hover:text-teal-400">
                        {pl.name}
                      </h3>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        {offlineIds.has(pl.id) && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100/80 px-2 py-0.5 text-[11px] font-semibold text-teal-900 dark:bg-teal-900/50 dark:text-teal-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Offline
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            pl.isPublic
                              ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                              : 'bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-zinc-400'
                          }`}
                        >
                          {pl.isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          {pl.isPublic ? 'Public' : 'Private'}
                        </span>
                      </div>
                    </div>
                    {pl.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-stone-500 dark:text-zinc-400">
                        {pl.description}
                      </p>
                    )}
                    <p className="mt-2 text-xs font-medium text-stone-500 dark:text-zinc-400">
                      {pl.items.length} {pl.items.length === 1 ? 'song' : 'songs'}
                    </p>
                  </Link>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3 dark:border-zinc-800">
                    <button
                      type="button"
                      disabled={busyOfflineId === pl.id || (!isOnline && !offlineIds.has(pl.id))}
                      onClick={() => void handleToggleOffline(pl)}
                      title={
                        offlineIds.has(pl.id)
                          ? 'Remove offline copy'
                          : 'Make available offline'
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        offlineIds.has(pl.id)
                          ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200'
                          : 'border-stone-200 text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {busyOfflineId === pl.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : offlineIds.has(pl.id) ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                      ) : (
                        <CloudDownload className="h-3.5 w-3.5" />
                      )}
                      {offlineIds.has(pl.id) ? 'Offline' : 'Save Offline'}
                    </button>

                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => handleTogglePublic(pl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      {pl.isPublic ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                      {pl.isPublic ? 'Make Private' : 'Make Public'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyShare(pl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                    >
                      {copiedId === pl.id ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Copied!
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5" /> Share Link
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => handleDelete(pl.id)}
                      title="Delete playlist"
                      className="ml-auto inline-flex items-center rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Community / Public playlists */}
      {publicPlaylists.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-bold text-stone-900 dark:text-zinc-100">
            Community Shared Playlists
          </h2>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr))]">
            {publicPlaylists.map((pl) => (
              <div
                key={pl.id}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs transition-all hover:border-teal-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-700"
              >
                <Link to={`/playlist/${pl.id}`} className="group block">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-stone-900 group-hover:text-teal-700 dark:text-zinc-100 dark:group-hover:text-teal-400">
                      {pl.name}
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      {offlineIds.has(pl.id) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100/80 px-2 py-0.5 text-[11px] font-semibold text-teal-900 dark:bg-teal-900/50 dark:text-teal-200">
                          <CheckCircle2 className="h-3 w-3" />
                          Offline
                        </span>
                      )}
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {pl.items.length} songs
                      </span>
                    </div>
                  </div>
                  {pl.description && (
                    <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
                      {pl.description}
                    </p>
                  )}
                  <p className="mt-2.5 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                    Shared by {pl.ownerName}
                  </p>
                </Link>
                <div className="mt-4 flex items-center gap-2 border-t border-stone-100 pt-3 dark:border-zinc-800">
                  <button
                    type="button"
                    disabled={busyOfflineId === pl.id || (!isOnline && !offlineIds.has(pl.id))}
                    onClick={() => void handleToggleOffline(pl)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      offlineIds.has(pl.id)
                        ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200'
                        : 'border-stone-200 text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {busyOfflineId === pl.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : offlineIds.has(pl.id) ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    ) : (
                      <CloudDownload className="h-3.5 w-3.5" />
                    )}
                    {offlineIds.has(pl.id) ? 'Available Offline' : 'Save Offline'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
