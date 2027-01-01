import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  checkAdminAiModels,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  getAdminAiSettings,
  isAiBackendConfigured,
  saveAdminAiSettings,
  type AdminAiSettings,
} from '../lib/photoImport';

export function AdminSettingsPage() {
  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const backendReady = isAiBackendConfigured();
  const [settings, setSettings] = useState<AdminAiSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [modelOptions, setModelOptions] = useState<Array<{ id: string; label: string }>>(() => [
    ...GEMINI_MODELS,
  ]);
  const [saving, setSaving] = useState(false);
  const [checkingModels, setCheckingModels] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [modelsStatus, setModelsStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (authLoading || !user || !user.isAdmin || !backendReady) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setFeedback(null);

    getAdminAiSettings()
      .then((data) => {
        if (!active) return;
        setSettings(data);
        setModel(data.model || DEFAULT_GEMINI_MODEL);
      })
      .catch((err) => {
        if (!active) return;
        setFeedback({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Failed to load AI settings.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user, backendReady]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim() && !settings?.configured) {
      setFeedback({ kind: 'error', text: 'Paste a Gemini API key before saving.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await saveAdminAiSettings({
        apiKey: apiKeyInput.trim() || undefined,
        model,
      });
      setSettings(updated);
      setApiKeyInput('');
      setFeedback({
        kind: 'ok',
        text: 'Global AI settings saved securely. All signed-in users can now use image-to-chords.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to save global AI settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    if (
      !window.confirm(
        'Remove the global Gemini API key? The AI image-to-chords feature will be disabled for all users until a new key is saved.'
      )
    ) {
      return;
    }
    setSaving(true);
    setFeedback(null);
    setModelsStatus(null);
    try {
      const updated = await saveAdminAiSettings({ clearKey: true });
      setSettings(updated);
      setApiKeyInput('');
      setModel(DEFAULT_GEMINI_MODEL);
      setFeedback({
        kind: 'ok',
        text: 'Global API key removed. AI image-to-chords is now disabled for all users.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove global API key.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCheckModels = async () => {
    if (!apiKeyInput.trim() && !settings?.configured) {
      setModelsStatus({ kind: 'error', text: 'Enter or save a Gemini API key first.' });
      return;
    }
    setCheckingModels(true);
    setModelsStatus(null);
    try {
      const discovered = await checkAdminAiModels(apiKeyInput.trim() || undefined);
      const merged = new Map<string, { id: string; label: string }>();
      for (const m of GEMINI_MODELS) merged.set(m.id, m);
      for (const m of discovered) {
        if (!merged.has(m.id)) merged.set(m.id, m);
      }
      setModelOptions(Array.from(merged.values()));
      setModelsStatus({
        kind: 'ok',
        text: `Found ${discovered.length} active Flash model${discovered.length === 1 ? '' : 's'} for this key.`,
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

  if (authLoading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-stone-200 dark:bg-zinc-800" />
        <div className="mt-6 h-56 animate-pulse rounded-2xl bg-stone-100 dark:bg-zinc-900" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20 text-center">
        <LogIn className="mx-auto mb-3 h-12 w-12 text-teal-600 dark:text-teal-400" />
        <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
          Admin Sign In Required
        </h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-zinc-400">
          Sign in with an administrator account to manage global AI API settings.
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

  if (!user.isAdmin) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20 text-center">
        <ShieldAlert className="mx-auto mb-3 h-12 w-12 text-red-500" />
        <h1 className="text-xl font-bold text-stone-900 dark:text-zinc-100">
          Access Denied
        </h1>
        <p className="mt-2 text-sm text-stone-500 dark:text-zinc-400">
          Only administrators can access global API settings. You can still add and edit songs or
          use AI image-to-chords on the Add Song page once configured.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Back to Songs
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-3 py-6 sm:px-6 sm:py-8">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-zinc-50">
              Admin Settings
            </h1>
            <p className="text-sm text-stone-500 dark:text-zinc-400">
              Manage the global AI API configuration used by all signed-in users.
            </p>
          </div>
        </div>
      </div>

      {!backendReady && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-amber-300/80 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200"
        >
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Free-Tier AI Backend Not Connected Yet
          </p>
          <p className="mt-1.5 leading-relaxed">
            Your Firebase project stays on the <strong>free Spark plan</strong> (no credit card).
            To keep the Gemini API key hidden from users, deploy the included free{' '}
            <code className="font-mono">worker/</code> Cloudflare Worker (100,000 free requests/day):
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-[11px]">
            <li>cd worker &amp;&amp; npx wrangler login</li>
            <li>npx wrangler kv namespace create AI_CONFIG (paste id into worker/wrangler.toml)</li>
            <li>npx wrangler deploy</li>
            <li>Add VITE_AI_API_URL=&lt;your-worker-url&gt; to .env, rebuild, and deploy Hosting</li>
          </ol>
        </div>
      )}

      {/* Status summary card */}
      <section className="mb-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-stone-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading global AI configuration...
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    settings?.configured
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  {settings?.configured ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Configured
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5" />
                      Not Configured
                    </>
                  )}
                </span>
                <span className="font-mono text-xs text-stone-600 dark:text-zinc-400">
                  Model: <strong>{settings?.model || DEFAULT_GEMINI_MODEL}</strong>
                </span>
              </div>
              <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
                API Key: {settings?.maskedKey || 'None saved'}
              </p>
              {settings?.updatedAt && (
                <p className="text-[11px] text-stone-400 dark:text-zinc-500">
                  Last updated {new Date(settings.updatedAt).toLocaleString()}
                  {settings.updatedBy ? ` by ${settings.updatedBy}` : ''}
                </p>
              )}
            </div>

            {settings?.configured && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClearKey()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear API Key
              </button>
            )}
          </div>
        )}
      </section>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`mb-5 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Global Gemini Vision config form */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-stone-800 dark:text-zinc-200">
            <KeyRound className="h-4 w-4 text-teal-700 dark:text-teal-400" />
            Gemini Vision API (Global)
          </h2>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline dark:text-teal-300"
          >
            Get API key at Google AI Studio
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <p className="mb-4 rounded-xl border border-teal-200/70 bg-teal-50/60 px-3.5 py-2.5 text-xs text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/30 dark:text-teal-200">
          Your API key is stored privately in your free Cloudflare Worker backend (
          <code className="font-mono">worker/</code>, encrypted in Cloudflare KV) so Firebase stays
          on the free Spark plan and regular users never see or receive the key.
        </p>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
              {settings?.configured
                ? 'Replace Gemini API Key (leave blank to keep current key)'
                : 'Gemini API Key *'}
            </label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                settings?.configured
                  ? `Saved (${settings.maskedKey}) — paste new key to replace`
                  : 'Paste AIza... Gemini API key'
              }
              autoComplete="off"
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 font-mono text-xs text-stone-900 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600 dark:text-zinc-400">
              Default Vision Model
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {modelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {modelsStatus && (
          <p
            className={`mt-3 text-xs font-medium ${
              modelsStatus.kind === 'ok'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {modelsStatus.text}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4 dark:border-zinc-800">
          <button
            type="submit"
            disabled={saving || loading || !backendReady}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? 'Saving...' : 'Save Global Settings'}
          </button>
          <button
            type="button"
            onClick={() => void handleCheckModels()}
            disabled={checkingModels || loading || !backendReady}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {checkingModels && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Check Models
          </button>
        </div>
      </form>
    </main>
  );
}
