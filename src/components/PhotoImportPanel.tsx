import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Loader2,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  extractSongFromImage,
  fetchAvailableGeminiModels,
  GEMINI_MODELS,
  getEffectiveGeminiApiKey,
  getStoredGeminiApiKey,
  getStoredGeminiModel,
  setStoredGeminiApiKey,
  setStoredGeminiModel,
  type ExtractedSongData,
} from '../lib/photoImport';
import { saveSong } from '../services/dataService';
import type { Song } from '../types';

interface PhotoImportPanelProps {
  onSongsSaved: (songs: Song[]) => void;
  onLoadIntoEditor: (data: ExtractedSongData, existingSong?: Song) => void;
  createdBy?: string;
  onClose: () => void;
}

type QueueStatus = 'processing' | 'saved' | 'review' | 'error';

interface QueueItem {
  id: string;
  fileName: string;
  previewUrl: string;
  status: QueueStatus;
  extracted?: ExtractedSongData;
  savedSong?: Song;
  error?: string;
}

export function PhotoImportPanel({
  onSongsSaved,
  onLoadIntoEditor,
  createdBy,
  onClose,
}: PhotoImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState(getStoredGeminiApiKey);
  const [hasEnvKey] = useState(() => !getStoredGeminiApiKey() && Boolean(getEffectiveGeminiApiKey()));
  const [model, setModel] = useState(getStoredGeminiModel);
  const [showSettings, setShowSettings] = useState(() => !getEffectiveGeminiApiKey());
  const [autoSave, setAutoSave] = useState(true);
  const [titleHint, setTitleHint] = useState('');
  const [artistHint, setArtistHint] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [keySavedFlash, setKeySavedFlash] = useState(false);
  const [modelOptions, setModelOptions] = useState<Array<{ id: string; label: string }>>(() => [
    ...GEMINI_MODELS,
  ]);
  const [checkingModels, setCheckingModels] = useState(false);
  const [modelsStatus, setModelsStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null
  );

  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current = [];
    };
  }, []);

  const effectiveKey = apiKeyInput.trim() || getEffectiveGeminiApiKey();

  const handleSaveKey = () => {
    setStoredGeminiApiKey(apiKeyInput);
    setStoredGeminiModel(model);
    setKeySavedFlash(true);
    setTimeout(() => setKeySavedFlash(false), 2000);
    if (apiKeyInput.trim()) {
      setShowSettings(false);
    }
  };

  const handleClearKey = () => {
    setApiKeyInput('');
    setStoredGeminiApiKey('');
    setModelsStatus(null);
    setShowSettings(true);
  };

  const handleCheckModels = async () => {
    const activeKey = apiKeyInput.trim() || getEffectiveGeminiApiKey();
    if (!activeKey) {
      setModelsStatus({ kind: 'error', text: 'Paste your Gemini API key first.' });
      return;
    }
    setCheckingModels(true);
    setModelsStatus(null);
    try {
      const discovered = await fetchAvailableGeminiModels(activeKey);
      const merged = new Map<string, { id: string; label: string }>();
      for (const m of GEMINI_MODELS) merged.set(m.id, m);
      for (const m of discovered) {
        if (!merged.has(m.id)) merged.set(m.id, m);
      }
      setModelOptions(Array.from(merged.values()));
      setModelsStatus({
        kind: 'ok',
        text: `Found ${discovered.length} active Flash model${discovered.length === 1 ? '' : 's'} for your key.`,
      });
    } catch (err) {
      setModelsStatus({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to check available models.',
      });
    } finally {
      setCheckingModels(false);
    }
  };

  const processFiles = async (fileList: File[]) => {
    const images = fileList.filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return;

    const activeKey = getEffectiveGeminiApiKey() || apiKeyInput.trim();
    if (!activeKey) {
      setShowSettings(true);
      setQueue((prev) => [
        {
          id: `err-${Date.now()}`,
          fileName: images[0].name,
          previewUrl: '',
          status: 'error',
          error: 'Add your free Gemini API key above before uploading photos.',
        },
        ...prev,
      ]);
      return;
    }

    // Apply hints only for single-photo uploads so batch imports detect each song's own info
    const applyHints = images.length === 1;
    const savedBatch: Song[] = [];

    for (const file of images) {
      const itemId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);

      setQueue((prev) => [
        {
          id: itemId,
          fileName: file.name || 'pasted-image.png',
          previewUrl,
          status: 'processing',
        },
        ...prev,
      ]);

      try {
        const extracted = await extractSongFromImage(file, {
          apiKey: activeKey,
          model,
          titleHint: applyHints ? titleHint : undefined,
          artistHint: applyHints ? artistHint : undefined,
        });

        if (autoSave) {
          const saved = await saveSong({
            title: extracted.title,
            artist: extracted.artist,
            originalKey: extracted.originalKey,
            content: extracted.content,
            createdBy,
          });
          savedBatch.push(saved);

          setQueue((prev) =>
            prev.map((item) =>
              item.id === itemId
                ? { ...item, status: 'saved', extracted, savedSong: saved }
                : item
            )
          );
        } else {
          setQueue((prev) =>
            prev.map((item) =>
              item.id === itemId ? { ...item, status: 'review', extracted } : item
            )
          );
          if (applyHints) {
            onLoadIntoEditor(extracted);
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to extract song from image.';
        setQueue((prev) =>
          prev.map((item) =>
            item.id === itemId ? { ...item, status: 'error', error: message } : item
          )
        );
      }
    }

    if (savedBatch.length > 0) {
      onSongsSaved(savedBatch);
    }
    if (applyHints) {
      setTitleHint('');
      setArtistHint('');
    }
  };

  // Support Ctrl+V pasting screenshots directly while panel is open
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const items = Array.from(e.clipboardData?.items || []);
      const files: File[] = [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void processFiles(files);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKeyInput, model, autoSave, titleHint, artistHint, createdBy]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    void processFiles(files);
  };

  return (
    <section className="mb-8 rounded-3xl border border-teal-200 bg-white p-5 shadow-sm dark:border-teal-900/70 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">
              Import Song from Photo
            </h2>
          </div>
          <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
            Upload Thai or English chord sheet screenshots (like chordtabs.in.th). AI extracts
            aligned ChordPro chords &amp; lyrics, strips watermarks, detects the key, and saves to
            your database automatically.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              showSettings || !effectiveKey
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            {effectiveKey ? 'API Settings' : 'Setup API Key'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo import panel"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Collapsible Gemini API Key & Model settings */}
      {showSettings && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/25">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
              <KeyRound className="h-3.5 w-3.5" />
              Gemini Vision API Key (Free Tier)
            </h3>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline dark:text-teal-300"
            >
              Get free API key at Google AI Studio
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <p className="mb-3 text-xs text-amber-900/80 dark:text-amber-200/80">
            Your key is saved <strong>only in this browser</strong> (<code className="font-mono">localStorage</code>)
            and is never bundled into your public website or visible to regular visitors.
            {hasEnvKey && ' Currently using VITE_GEMINI_API_KEY from local .env.'}
          </p>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste AIza... Gemini API key"
              className="rounded-xl border border-amber-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus:border-teal-600 focus:outline-none sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <select
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setStoredGeminiModel(e.target.value);
              }}
              aria-label="Select Gemini model"
              className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {modelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveKey}
              className="rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
            >
              {keySavedFlash ? 'Saved!' : 'Save Key in Browser'}
            </button>
            <button
              type="button"
              onClick={() => void handleCheckModels()}
              disabled={checkingModels}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-amber-200"
            >
              {checkingModels && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Check Models
            </button>
            {apiKeyInput && (
              <button
                type="button"
                onClick={handleClearKey}
                className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                Clear Key
              </button>
            )}
          </div>

          {modelsStatus && (
            <p
              className={`mt-2.5 text-xs font-medium ${
                modelsStatus.kind === 'ok'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {modelsStatus.text}
            </p>
          )}
        </div>
      )}

      {/* Optional hints & Auto-save toggle */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
            Title override (optional, single photo)
          </label>
          <input
            type="text"
            value={titleHint}
            onChange={(e) => setTitleHint(e.target.value)}
            placeholder="Auto-detect from photo"
            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
            Artist override (optional, single photo)
          </label>
          <input
            type="text"
            value={artistHint}
            onChange={(e) => setArtistHint(e.target.value)}
            placeholder="Auto-detect from photo"
            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />
        </div>
        <div className="flex items-end">
          <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={autoSave}
              onChange={(e) => setAutoSave(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-700"
            />
            <span>Auto-add to database after scan</span>
          </label>
        </div>
      </div>

      {/* Drag & drop / file picker zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          isDragging
            ? 'border-teal-600 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
            : 'border-stone-300 bg-stone-50/70 hover:border-teal-500 hover:bg-teal-50/30 dark:border-zinc-700 dark:bg-zinc-950/50 dark:hover:border-teal-700'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            void processFiles(files);
            e.target.value = '';
          }}
        />
        <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
          {isDragging ? <Upload className="h-6 w-6" /> : <ImagePlus className="h-6 w-6" />}
        </div>
        <p className="text-sm font-bold text-stone-800 dark:text-zinc-100">
          Drop chord sheet photo(s) here, click to browse, or press Ctrl+V to paste
        </p>
        <p className="mt-1 text-xs text-stone-500 dark:text-zinc-400">
          Supports JPG, PNG, WebP · Multiple photos allowed · Works with Thai &amp; English lyrics
        </p>
      </div>

      {/* Live queue */}
      {queue.length > 0 && (
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
              Import Queue ({queue.length})
            </h3>
            <button
              type="button"
              onClick={() => setQueue([])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear list
            </button>
          </div>

          {queue.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              {item.previewUrl ? (
                <img
                  src={item.previewUrl}
                  alt={item.fileName}
                  className="h-12 w-12 shrink-0 rounded-lg border border-stone-200 object-cover dark:border-zinc-700"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-stone-200 dark:bg-zinc-800">
                  <ImagePlus className="h-5 w-5 text-stone-500" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-stone-900 dark:text-zinc-100">
                  {item.savedSong?.title || item.extracted?.title || item.fileName}
                </p>

                {item.status === 'processing' && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Reading chords &amp; lyrics with Gemini Vision...
                  </p>
                )}

                {item.status === 'saved' && item.savedSong && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Saved to database · {item.savedSong.artist} ·{' '}
                      <span className="font-mono font-bold">Key {item.savedSong.originalKey}</span>
                      {item.extracted?.usedModel && (
                        <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          {item.extracted.usedModel}
                        </span>
                      )}
                    </span>
                  </p>
                )}

                {item.status === 'review' && item.extracted && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Ready for review · Key{' '}
                      <span className="font-mono font-bold">{item.extracted.originalKey}</span>
                      {item.extracted.usedModel && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          {item.extracted.usedModel}
                        </span>
                      )}
                    </span>
                  </p>
                )}

                {item.status === 'error' && (
                  <p className="mt-0.5 flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{item.error}</span>
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {item.status === 'saved' && item.savedSong && (
                  <>
                    <Link
                      to={`/song/${item.savedSong.id}`}
                      className="rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      View Song
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        onLoadIntoEditor(
                          {
                            title: item.savedSong!.title,
                            artist: item.savedSong!.artist,
                            originalKey: item.savedSong!.originalKey,
                            content: item.savedSong!.content,
                          },
                          item.savedSong!
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </>
                )}

                {item.status === 'review' && item.extracted && (
                  <button
                    type="button"
                    onClick={() => onLoadIntoEditor(item.extracted!)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Open in Editor
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
