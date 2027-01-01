import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Edit3,
  Eye,
  ImagePlus,
  Loader2,
  LogIn,
  Minus,
  Plus,
  Save,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { ChordSheet } from '../components/ChordSheet';
import { PhotoImportPanel } from '../components/PhotoImportPanel';
import { useAuth } from '../context/AuthContext';
import {
  ALL_KEYS,
  convertPlainTextToChordPro,
  shouldPreferFlats,
  transposeKey,
} from '../lib/chords';
import {
  getAiStatus,
  type AiPublicStatus,
  type ExtractedSongData,
} from '../lib/photoImport';
import {
  deleteSong,
  listSongs,
  saveSong,
} from '../services/dataService';
import type { Song } from '../types';

const EMPTY_FORM = {
  id: '',
  title: '',
  artist: '',
  originalKey: 'G',
  defaultTransposeSteps: undefined as number | undefined,
  content: `[Intro]
[G]  [C]  [D]  [G]

[Verse 1]
[G]Write your first line [C]with inline chords,
[D]Use brackets like [G]this to align.`,
  createdAt: undefined as number | undefined,
  createdBy: undefined as string | undefined,
};

const SECTION_SNIPPETS = ['[Intro]', '[Verse 1]', '[Verse 2]', '[Hook]', '[Bridge]', '[Outro]'];

export function AddSongPage() {
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState<AiPublicStatus | null>(null);
  const [checkingAi, setCheckingAi] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [previewSteps, setPreviewSteps] = useState(0);
  const [previewLayout, setPreviewLayout] = useState<'portrait' | 'sections'>('portrait');
  const [showConverter, setShowConverter] = useState(false);
  const [showPhotoImport, setShowPhotoImport] = useState(false);
  const [plainInput, setPlainInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadSongs = async () => {
    setLoading(true);
    try {
      const list = await listSongs();
      setSongs(list);
      return list;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSongs().then((list) => {
      const editId = searchParams.get('edit');
      if (editId) {
        const match = list.find((s) => s.id === editId);
        if (match) startEdit(match);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) {
      setAiStatus(null);
      setCheckingAi(false);
      return;
    }
    let active = true;
    setCheckingAi(true);
    getAiStatus()
      .then((status) => {
        if (!active) return;
        setAiStatus(status);
        if (!status.configured) {
          setShowPhotoImport(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setAiStatus({ configured: false, model: 'auto', updatedAt: null });
        setShowPhotoImport(false);
      })
      .finally(() => {
        if (active) setCheckingAi(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const showStatus = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const startNew = () => {
    setForm(EMPTY_FORM);
    setPreviewSteps(0);
    setEditing(true);
    setSearchParams({});
  };

  const startEdit = (song: Song) => {
    setForm({
      id: song.id,
      title: song.title,
      artist: song.artist,
      originalKey: song.originalKey,
      defaultTransposeSteps: song.defaultTransposeSteps,
      content: song.content,
      createdAt: song.createdAt,
      createdBy: song.createdBy,
    });
    setPreviewSteps(0);
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.artist.trim()) return;
    setSaving(true);
    try {
      const saved = await saveSong({
        id: form.id || undefined,
        title: form.title,
        artist: form.artist,
        originalKey: form.originalKey,
        defaultTransposeSteps: form.defaultTransposeSteps,
        content: form.content,
        createdAt: form.createdAt,
        createdBy: form.createdBy || user?.email,
      });
      await loadSongs();
      setEditing(false);
      setForm(EMPTY_FORM);
      setSearchParams({});
      showStatus(`Saved "${saved.title}"`);
    } catch (err) {
      showStatus(err instanceof Error ? `Error: ${err.message}` : 'Failed to save song');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (song: Song) => {
    if (!window.confirm(`Delete "${song.title}" from the song library?`)) return;
    try {
      await deleteSong(song.id);
      await loadSongs();
      if (form.id === song.id) {
        setEditing(false);
        setForm(EMPTY_FORM);
      }
      showStatus(`Deleted "${song.title}"`);
    } catch (err) {
      showStatus(err instanceof Error ? `Error: ${err.message}` : 'Failed to delete song');
    }
  };

  const handleConvertPlainText = () => {
    if (!plainInput.trim()) return;
    const converted = convertPlainTextToChordPro(plainInput);
    setForm((prev) => ({ ...prev, content: converted }));
    setShowConverter(false);
    setPlainInput('');
    showStatus('Converted plain-text chords to ChordPro');
  };

  const handleLoadFromPhoto = (data: ExtractedSongData, existingSong?: Song) => {
    setForm({
      id: existingSong?.id || '',
      title: data.title,
      artist: data.artist,
      originalKey: data.originalKey,
      defaultTransposeSteps: existingSong?.defaultTransposeSteps,
      content: data.content,
      createdAt: existingSong?.createdAt,
      createdBy: existingSong?.createdBy,
    });
    setPreviewSteps(0);
    setEditing(true);
    setShowPhotoImport(false);
  };

  const handleSongsSavedFromPhoto = async (savedBatch: Song[]) => {
    await loadSongs();
    showStatus(
      savedBatch.length === 1
        ? `Added "${savedBatch[0].title}" from photo`
        : `Added ${savedBatch.length} songs from photos`
    );
  };

  const insertSnippet = (snippet: string) => {
    setForm((prev) => ({
      ...prev,
      content: `${prev.content.trimEnd()}\n\n${snippet}\n`,
    }));
  };

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-stone-200 dark:bg-zinc-800" />
        <div className="mt-6 h-64 animate-pulse rounded-2xl bg-stone-100 dark:bg-zinc-900" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20 text-center">
        <LogIn className="mx-auto mb-3 h-12 w-12 text-teal-600 dark:text-teal-400" />
        <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
          Sign In to Add or Edit Songs
        </h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-zinc-400">
          Sign in with your Google account to add new songs, import from photos, or edit chords
          and lyrics in the shared library.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Sign in with Google
        </button>
      </main>
    );
  }

  const canDelete = (song: Song) =>
    Boolean(user.isAdmin) ||
    (Boolean(user.email) &&
      Boolean(song.createdBy) &&
      song.createdBy!.toLowerCase() === user.email.toLowerCase());

  const isAiConfigured = Boolean(aiStatus?.configured);
  const previewKey = transposeKey(form.originalKey, previewSteps);

  return (
    <main className="mx-auto w-full max-w-[1680px] px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-zinc-50">
            เพิ่มเพลงใหม่
          </h1>
          <p className="mt-0.5 text-sm text-stone-500 dark:text-zinc-400">
            เพิ่มหรือแก้ไขเพลงในฐานข้อมูล และสามารถนำเข้าจากรูปภาพได้
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingAi || !isAiConfigured}
            onClick={() => setShowPhotoImport((s) => !s)}
            title={
              !isAiConfigured
                ? 'AI feature is not configured yet. Please contact an administrator.'
                : 'Convert chord sheet photo into chords and lyrics'
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 shadow-xs hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-950"
          >
            {checkingAi ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="h-4 w-4" />
            )}
            เพิ่มเพลงจากรูปภาพ
          </button>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            เพิ่มเพลง
          </button>
        </div>
      </div>

      {/* Graceful fallback banner when Admin has not configured the AI API key yet */}
      {!checkingAi && aiStatus !== null && !aiStatus.configured && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200 sm:text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            AI feature is not configured yet. Please contact an administrator.
          </span>
          {user.isAdmin && (
            <Link
              to="/admin/settings"
              className="shrink-0 font-bold underline hover:opacity-80"
            >
              Configure in Admin Settings →
            </Link>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-900 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200">
          {statusMsg}
        </div>
      )}

      {/* Photo Import panel */}
      {showPhotoImport && isAiConfigured && (
        <PhotoImportPanel
          onSongsSaved={(batch) => {
            void handleSongsSavedFromPhoto(batch);
          }}
          onLoadIntoEditor={handleLoadFromPhoto}
          createdBy={user?.email}
          onClose={() => setShowPhotoImport(false)}
        />
      )}

      {/* Editor panel */}
      {editing && (
        <div className="mb-8 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
              {form.id ? `Editing: ${form.title}` : 'รายละเอียดเพลง'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setSearchParams({});
              }}
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                  ชื่อเพลง *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Amazing Grace"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                  ศิลปิน *
                </label>
                <input
                  type="text"
                  required
                  value={form.artist}
                  onChange={(e) => setForm({ ...form, artist: e.target.value })}
                  placeholder="Artist or composer"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
                  Key
                </label>
                <select
                  value={form.originalKey}
                  onChange={(e) => setForm({ ...form, originalKey: e.target.value })}
                  className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  {ALL_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Editor + Live Preview side-by-side */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="flex flex-col">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-stone-600 dark:text-zinc-400">
                    ChordPro Content
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowConverter(true)}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-300"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Convert Plain Chords → ChordPro
                  </button>
                </div>

                <div className="mb-2 flex flex-wrap gap-1">
                  {SECTION_SNIPPETS.map((sn) => (
                    <button
                      key={sn}
                      type="button"
                      onClick={() => insertSnippet(sn)}
                      className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-stone-600 hover:border-teal-400 hover:text-teal-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    >
                      +{sn}
                    </button>
                  ))}
                </div>

                <textarea
                  wrap="off"
                  spellCheck={false}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  rows={16}
                  className="w-full flex-1 overflow-x-auto whitespace-pre rounded-2xl border border-stone-300 bg-stone-50 p-3.5 font-mono text-xs leading-relaxed text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div className="flex flex-col">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 dark:text-zinc-400">
                    <Eye className="h-3.5 w-3.5" />
                    Live Preview
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-800">
                      <button
                        type="button"
                        onClick={() => setPreviewSteps((s) => s - 1)}
                        className="rounded px-1 py-0.5 hover:bg-white dark:hover:bg-zinc-900"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[32px] text-center font-mono font-bold text-teal-800 dark:text-teal-300">
                        {previewKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewSteps((s) => s + 1)}
                        className="rounded px-1 py-0.5 hover:bg-white dark:hover:bg-zinc-900"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <select
                      value={previewLayout}
                      onChange={(e) =>
                        setPreviewLayout(e.target.value as 'portrait' | 'sections')
                      }
                      className="rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="sections">Landscape: Sections</option>
                    </select>
                  </div>
                </div>

                <div className="max-h-[430px] flex-1 overflow-auto rounded-2xl border border-stone-200 bg-stone-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                  <ChordSheet
                    content={form.content}
                    transposeSteps={previewSteps}
                    preferFlats={shouldPreferFlats(previewKey)}
                    layout={previewLayout}
                    fontSize={14}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 pt-4 dark:border-zinc-800">
              {form.id && (
                <Link
                  to={`/song/${form.id}`}
                  className="mr-auto text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
                >
                  Open song page →
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setSearchParams({});
                }}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Song'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Existing songs table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs font-bold uppercase tracking-wider text-stone-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <tr>
                <th className="px-3 py-2.5 sm:px-4 sm:py-3">Song</th>
                <th className="px-3 py-2.5 sm:px-4 sm:py-3">Key</th>
                <th className="px-3 py-2.5 text-right sm:px-4 sm:py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-stone-500">
                    Loading songs...
                  </td>
                </tr>
              ) : songs.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-stone-500">
                    No songs yet. Click <strong>New Song</strong> to add one.
                  </td>
                </tr>
              ) : (
                songs.map((song) => (
                  <tr
                    key={song.id}
                    className="transition-colors hover:bg-stone-50/70 dark:hover:bg-zinc-800/40"
                  >
                    <td className="px-3 py-2.5 sm:px-4 sm:py-3">
                      <div className="min-w-0 max-w-[170px] sm:max-w-none">
                        <Link
                          to={`/song/${song.id}`}
                          className="block truncate font-bold text-stone-900 hover:text-teal-700 dark:text-zinc-100 dark:hover:text-teal-400"
                        >
                          {song.title}
                        </Link>
                        <p className="truncate text-xs text-stone-500 dark:text-zinc-400">
                          {song.artist}
                        </p>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 sm:px-4 sm:py-3">
                      <span className="rounded-lg bg-teal-50 px-2 py-0.5 font-mono text-xs font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                        {song.originalKey}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right sm:px-4 sm:py-3">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(song)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {canDelete(song) && (
                          <button
                            type="button"
                            onClick={() => handleDelete(song)}
                            aria-label={`Delete ${song.title}`}
                            className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plain-text chord converter modal */}
      {showConverter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900 dark:text-zinc-100">
                Convert Plain-Text Chords → ChordPro
              </h3>
              <button
                type="button"
                onClick={() => setShowConverter(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-stone-500 dark:text-zinc-400">
              Paste a song where chord lines sit directly above lyric lines. Section headers like{' '}
              <code>Verse 1:</code> or <code>Hook</code> are converted automatically.
            </p>
            <textarea
              value={plainInput}
              onChange={(e) => setPlainInput(e.target.value)}
              rows={12}
              placeholder={`Verse 1:\nG        C       G\nAmazing grace how sweet the sound\nG              D\nThat saved a wretch like me`}
              className="w-full rounded-xl border border-stone-300 bg-stone-50 p-3 font-mono text-xs text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConverter(false)}
                className="rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-700 dark:border-zinc-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConvertPlainText}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Convert &amp; Insert
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
