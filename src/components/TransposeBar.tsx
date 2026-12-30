import {
  AlignJustify,
  Bookmark,
  BookmarkCheck,
  Columns2,
  EyeOff,
  Globe,
  ListPlus,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Rows3,
  Smartphone,
} from 'lucide-react';
import { formatTransposeDelta, getCapoSuggestion } from '../lib/chords';
import type { AlignmentMode, SpellingPreference, ViewMode } from '../types';

interface TransposeBarProps {
  originalKey: string;
  currentKey: string;
  transposeSteps: number;
  onTransposeChange: (nextSteps: number) => void;
  spelling: SpellingPreference;
  onSpellingChange: (next: SpellingPreference) => void;
  fontSize: number;
  displayFontSize?: number;
  onFontSizeChange: (next: number) => void;
  viewMode: ViewMode;
  effectiveLayout: 'portrait' | 'sections' | 'phrases';
  isAutoLandscape: boolean;
  onViewModeChange: (mode: ViewMode) => void;
  alignmentMode: AlignmentMode;
  onAlignmentModeChange: (mode: AlignmentMode) => void;
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  scrollSpeed: number;
  onScrollSpeedChange: (speed: number) => void;
  onAddToPlaylist: () => void;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
  onHideControls?: () => void;
  fitToPage?: boolean;
  onToggleFitToPage?: () => void;
  isKeySaved?: boolean;
  isAdmin?: boolean;
  savingKey?: boolean;
  onSavePersonalKey?: () => void;
  onSaveGlobalKey?: () => void;
  compact?: boolean;
}

export function TransposeBar({
  originalKey,
  currentKey,
  transposeSteps,
  onTransposeChange,
  spelling,
  onSpellingChange,
  fontSize,
  displayFontSize,
  onFontSizeChange,
  viewMode,
  effectiveLayout,
  isAutoLandscape,
  onViewModeChange,
  alignmentMode,
  onAlignmentModeChange,
  autoScroll,
  onToggleAutoScroll,
  scrollSpeed,
  onScrollSpeedChange,
  onAddToPlaylist,
  isFullScreen = false,
  onToggleFullScreen,
  onHideControls,
  fitToPage = false,
  onToggleFitToPage,
  isKeySaved = false,
  isAdmin = false,
  savingKey = false,
  onSavePersonalKey,
  onSaveGlobalKey,
  compact = false,
}: TransposeBarProps) {
  const deltaLabel = formatTransposeDelta(transposeSteps);
  const capoHint = getCapoSuggestion(currentKey);

  const cycleSpelling = () => {
    const order: SpellingPreference[] = ['auto', 'flat', 'sharp'];
    const next = order[(order.indexOf(spelling) + 1) % order.length];
    onSpellingChange(next);
  };

  return (
    <div
      className={`sticky z-30 border-b border-stone-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 ${
        isFullScreen ? 'top-0 py-1.5' : compact ? 'top-11 py-1.5' : 'top-14 py-2.5'
      }`}
    >
      <div className="safe-x mx-auto flex w-full touch-pan-x items-center gap-2 overflow-x-auto no-scrollbar sm:px-6 lg:px-8">
        {/* Key Transpose Controls */}
        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/80">
          <button
            type="button"
            onClick={() => onTransposeChange(transposeSteps - 1)}
            aria-label="Transpose down one semitone"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-white text-stone-800 shadow-xs transition-colors hover:bg-teal-50 hover:text-teal-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-teal-950"
          >
            <Minus className="h-4 w-4" />
          </button>

          <div className="flex min-w-[78px] flex-col items-center justify-center px-1.5 leading-none">
            <div className="flex items-center gap-1">
              <span className="font-mono text-sm font-bold text-teal-800 dark:text-teal-300">
                {currentKey}
              </span>
              {transposeSteps !== 0 && (
                <span className="rounded bg-teal-100 px-1 py-0.5 font-mono text-[10px] font-bold text-teal-800 dark:bg-teal-900/70 dark:text-teal-200">
                  {deltaLabel}
                </span>
              )}
            </div>
            {transposeSteps !== 0 && (
              <span className="mt-0.5 text-[10px] text-stone-500 dark:text-zinc-400">
                orig {originalKey}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onTransposeChange(transposeSteps + 1)}
            aria-label="Transpose up one semitone"
            className="flex h-7.5 w-7.5 items-center justify-center rounded-lg bg-white text-stone-800 shadow-xs transition-colors hover:bg-teal-50 hover:text-teal-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-teal-950"
          >
            <Plus className="h-4 w-4" />
          </button>

          {transposeSteps !== 0 && (
            <button
              type="button"
              onClick={() => onTransposeChange(0)}
              title="Reset to original key"
              className="flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-stone-600 transition-colors hover:bg-stone-200/70 hover:text-stone-900 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}

          {onSavePersonalKey &&
            (isKeySaved ? (
              transposeSteps !== 0 && (
                <span
                  title={`Key ${currentKey} is saved as default`}
                  className="flex h-7.5 items-center gap-1 rounded-lg bg-teal-50 px-2 text-[11px] font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300"
                >
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Saved</span>
                </span>
              )
            ) : (
              <>
                <button
                  type="button"
                  disabled={savingKey}
                  onClick={onSavePersonalKey}
                  title={`Save ${currentKey} as your default key for this song`}
                  className="flex h-7.5 items-center gap-1 rounded-lg bg-teal-700 px-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Save Key</span>
                </button>
                {isAdmin && onSaveGlobalKey && (
                  <button
                    type="button"
                    disabled={savingKey}
                    onClick={onSaveGlobalKey}
                    title={`Set ${currentKey} as the default key for everyone`}
                    className="flex h-7.5 items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2 text-xs font-semibold text-teal-900 transition-colors hover:bg-teal-100 disabled:opacity-60 dark:border-teal-700 dark:bg-teal-950/70 dark:text-teal-200 dark:hover:bg-teal-950"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">For All</span>
                  </button>
                )}
              </>
            ))}
        </div>

        {/* Spelling toggle */}
        <button
          type="button"
          onClick={cycleSpelling}
          title="Toggle accidental spelling (Auto / Flats / Sharps)"
          className="flex h-9.5 shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-700"
        >
          <span className="font-mono text-sm">
            {spelling === 'flat' ? '♭' : spelling === 'sharp' ? '♯' : '♯/♭'}
          </span>
          <span className="hidden capitalize lg:inline">{spelling}</span>
        </button>

        {/* Capo suggestion pill */}
        {capoHint && !compact && (
          <span className="hidden shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300 xl:inline-flex">
            {capoHint}
          </span>
        )}

        <div className="h-6 w-px shrink-0 bg-stone-200 dark:bg-zinc-700" />

        {/* Layout / Landscape mode selector */}
        <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/80">
          <button
            type="button"
            onClick={() => onViewModeChange('auto')}
            title="Auto-switch layout when rotating to landscape"
            className={`flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
              viewMode === 'auto'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-zinc-900 dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Auto</span>
            {isAutoLandscape && (
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" title="Landscape active" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onViewModeChange('portrait')}
            title="Single-column portrait flow"
            className={`flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
              viewMode === 'portrait'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-zinc-900 dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <AlignJustify className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Single</span>
          </button>

          <button
            type="button"
            onClick={() => onViewModeChange('sections')}
            title="Landscape multi-column section cards"
            className={`flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
              effectiveLayout === 'sections' && viewMode !== 'auto'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-zinc-900 dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sections</span>
          </button>

          <button
            type="button"
            onClick={() => onViewModeChange('phrases')}
            title="Landscape phrase-by-phrase horizontal rows"
            className={`flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
              effectiveLayout === 'phrases'
                ? 'bg-white text-teal-800 shadow-xs dark:bg-zinc-900 dark:text-teal-300'
                : 'text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            <Rows3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Phrases</span>
          </button>
        </div>

        {/* Monospace 1:1 alignment toggle */}
        <button
          type="button"
          onClick={() =>
            onAlignmentModeChange(alignmentMode === 'mono' ? 'paired' : 'mono')
          }
          title={
            alignmentMode === 'mono'
              ? 'Switch to paired word-unit alignment'
              : 'Switch to exact 1:1 monospace alignment (horizontal scroll on narrow screens)'
          }
          className={`flex h-9.5 shrink-0 items-center gap-1 rounded-xl border px-2.5 font-mono text-xs font-bold transition-colors ${
            alignmentMode === 'mono'
              ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-600 dark:bg-teal-950/70 dark:text-teal-300'
              : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-700'
          }`}
        >
          Mono
        </button>

        <div className="h-6 w-px shrink-0 bg-stone-200 dark:bg-zinc-700" />

        {/* Font size */}
        <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/80">
          <button
            type="button"
            onClick={() => onFontSizeChange(Math.max(8, (displayFontSize ?? fontSize) - 1))}
            aria-label="Decrease text size"
            className="flex h-7.5 w-7 items-center justify-center rounded-lg text-xs font-bold text-stone-700 hover:bg-white dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            A−
          </button>
          <span className="min-w-[26px] text-center font-mono text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
            {Math.round(displayFontSize ?? fontSize)}
          </span>
          <button
            type="button"
            onClick={() => onFontSizeChange(Math.min(28, (displayFontSize ?? fontSize) + 1))}
            aria-label="Increase text size"
            className="flex h-7.5 w-7 items-center justify-center rounded-lg text-xs font-bold text-stone-700 hover:bg-white dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            A+
          </button>
          {isFullScreen && onToggleFitToPage && (
            <button
              type="button"
              onClick={onToggleFitToPage}
              title={fitToPage ? 'Auto-fit all content on one page (on)' : 'Fit all content on one page'}
              className={`ml-0.5 flex h-7.5 items-center rounded-lg px-2 text-xs font-bold transition-colors ${
                fitToPage
                  ? 'bg-teal-700 text-white'
                  : 'text-stone-700 hover:bg-white dark:text-zinc-200 dark:hover:bg-zinc-900'
              }`}
            >
              Fit
            </button>
          )}
        </div>

        {/* Auto-scroll */}
        <div className="flex shrink-0 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 p-1 dark:border-zinc-700 dark:bg-zinc-800/80">
          <button
            type="button"
            onClick={onToggleAutoScroll}
            title={autoScroll ? 'Pause auto-scroll' : 'Start auto-scroll'}
            className={`flex h-7.5 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors ${
              autoScroll
                ? 'bg-teal-700 text-white'
                : 'text-stone-700 hover:bg-white dark:text-zinc-200 dark:hover:bg-zinc-900'
            }`}
          >
            {autoScroll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden lg:inline">Scroll</span>
          </button>
          {autoScroll && (
            <input
              type="range"
              min={1}
              max={6}
              step={0.5}
              value={scrollSpeed}
              onChange={(e) => onScrollSpeedChange(Number(e.target.value))}
              aria-label="Auto-scroll speed"
              className="mx-1 h-1.5 w-16 accent-teal-600"
            />
          )}
        </div>

        {/* Full-screen stage mode controls */}
        {isFullScreen && onHideControls && (
          <button
            type="button"
            onClick={onHideControls}
            title="Hide toolbar"
            aria-label="Hide toolbar"
            className="ml-auto flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 transition-colors hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <EyeOff className="h-4 w-4" />
          </button>
        )}

        {onToggleFullScreen && (
          <button
            type="button"
            onClick={onToggleFullScreen}
            title={isFullScreen ? 'Exit full screen' : 'Full screen'}
            aria-label={isFullScreen ? 'Exit full screen' : 'Full screen'}
            className={`${
              isFullScreen && onHideControls ? '' : 'ml-auto'
            } flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
              isFullScreen
                ? 'border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-600 dark:bg-teal-950/70 dark:text-teal-300'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200 dark:hover:bg-zinc-700'
            }`}
          >
            {isFullScreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{isFullScreen ? 'Exit' : 'Full'}</span>
          </button>
        )}

        {/* Add to playlist */}
        <button
          type="button"
          onClick={onAddToPlaylist}
          className={`${
            onToggleFullScreen ? '' : 'ml-auto'
          } flex h-9.5 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-teal-800`}
        >
          <ListPlus className="h-4 w-4" />
          <span className="hidden sm:inline">Add to Playlist</span>
        </button>
      </div>
    </div>
  );
}
