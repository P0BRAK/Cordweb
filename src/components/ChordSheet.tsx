import { useMemo } from 'react';
import {
  formatLineToMonospacePair,
  parseChordPro,
  splitLineIntoPhrases,
} from '../lib/chordpro';
import type {
  AlignmentMode,
  ChordSegment,
  ParsedLine,
  ParsedSection,
  SectionKind,
} from '../types';

interface ChordSheetProps {
  content: string;
  transposeSteps: number;
  preferFlats: boolean;
  layout: 'portrait' | 'sections' | 'phrases';
  alignmentMode?: AlignmentMode;
  fontSize?: number;
}

const SECTION_STYLES: Record<SectionKind, { card: string; badge: string }> = {
  hook: {
    card: 'border-teal-300/80 bg-teal-50/70 dark:border-teal-800/80 dark:bg-teal-950/35',
    badge: 'bg-teal-700 text-white dark:bg-teal-600',
  },
  bridge: {
    card: 'border-amber-300/80 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30',
    badge: 'bg-amber-600 text-white dark:bg-amber-600',
  },
  intro: {
    card: 'border-stone-200 bg-stone-100/70 dark:border-zinc-800 dark:bg-zinc-900/70',
    badge: 'bg-stone-600 text-white dark:bg-zinc-700 dark:text-zinc-100',
  },
  outro: {
    card: 'border-stone-200 bg-stone-100/70 dark:border-zinc-800 dark:bg-zinc-900/70',
    badge: 'bg-stone-600 text-white dark:bg-zinc-700 dark:text-zinc-100',
  },
  verse: {
    card: 'border-stone-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900/90',
    badge: 'bg-stone-200 text-stone-800 dark:bg-zinc-800 dark:text-zinc-200',
  },
  other: {
    card: 'border-stone-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900/90',
    badge: 'bg-stone-200 text-stone-800 dark:bg-zinc-800 dark:text-zinc-200',
  },
};

/**
 * Groups consecutive segments into atomic word units split only on whitespace,
 * so mid-word chords stay locked together inside .chord-word-group while preserving
 * exact leading and consecutive spaces.
 */
function groupSegmentsIntoWords(segments: ChordSegment[]): ChordSegment[][] {
  const groups: ChordSegment[][] = [];
  let current: ChordSegment[] = [];

  const flush = () => {
    if (current.length > 0) {
      groups.push(current);
      current = [];
    }
  };

  for (const seg of segments) {
    if (!seg.lyric) {
      current.push(seg);
      continue;
    }

    // Split preserving exact whitespace chunks (e.g. "   " stays intact)
    const parts = seg.lyric.split(/(\s+)/).filter((p) => p.length > 0);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const chord = i === 0 ? seg.chord : undefined;
      const isSpace = /^\s+$/.test(part);

      if (isSpace) {
        if (chord) {
          // A chord sitting directly over a space stays glued to the space before wrapping
          current.push({ chord, lyric: part });
        } else {
          flush();
          groups.push([{ lyric: part }]);
        }
      } else {
        current.push({ chord, lyric: part });
      }
    }
  }

  flush();
  return groups;
}

function SegmentLine({
  segments,
  isInstrumental = false,
  alignmentMode = 'paired',
}: {
  segments: ChordSegment[];
  isInstrumental?: boolean;
  alignmentMode?: AlignmentMode;
}) {
  if (isInstrumental) {
    return (
      <div className="flex flex-wrap items-center gap-2 py-0.5">
        {segments.map((seg, i) => {
          const separators = seg.lyric.match(/[\/|]/g) ?? [];
          if (!seg.chord && separators.length === 0) return null;
          return (
            <span key={i} className="inline-flex items-center gap-2">
              {seg.chord && (
                <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[0.88em] font-bold text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300">
                  {seg.chord}
                </span>
              )}
              {separators.map((sep, j) => (
                <span
                  key={j}
                  className="px-0.5 font-mono font-bold text-stone-400 dark:text-zinc-500"
                >
                  {sep}
                </span>
              ))}
            </span>
          );
        })}
      </div>
    );
  }

  if (alignmentMode === 'mono') {
    const { chordLine, lyricLine } = formatLineToMonospacePair({
      segments,
      isInstrumental: false,
      isEmpty: false,
    });
    return (
      <div className="overflow-x-auto pb-0.5">
        {chordLine && (
          <div className="mono-sheet-line font-bold text-teal-700 dark:text-teal-400">
            {chordLine}
          </div>
        )}
        <div className="mono-sheet-line text-stone-900 dark:text-zinc-100">
          {lyricLine || '\u00A0'}
        </div>
      </div>
    );
  }

  const wordGroups = groupSegmentsIntoWords(segments);

  return (
    <div className="chord-line">
      {wordGroups.map((group, gIdx) => (
        <span key={gIdx} className="chord-word-group">
          {group.map((seg, i) => (
            <span key={i} className="chord-segment">
              <span className="chord-label text-teal-700 dark:text-teal-400">
                {seg.chord ?? '\u00A0'}
              </span>
              <span className="lyric-text text-stone-900 dark:text-zinc-100">
                {seg.lyric || '\u00A0'}
              </span>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

function SectionBlock({
  section,
  mode,
  alignmentMode,
}: {
  section: ParsedSection;
  mode: 'portrait' | 'sections';
  alignmentMode: AlignmentMode;
}) {
  const style = SECTION_STYLES[section.kind];

  return (
    <section
      className={`section-card-break rounded-2xl border p-4 shadow-xs transition-colors ${style.card} ${
        mode === 'sections' ? 'mb-4 inline-block w-full align-top' : ''
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${style.badge}`}
        >
          {section.title}
        </span>
      </div>
      <div className="space-y-2.5">
        {section.lines.map((line: ParsedLine, idx) =>
          line.isEmpty ? (
            <div key={idx} className="h-2.5" />
          ) : (
            <SegmentLine
              key={idx}
              segments={line.segments}
              isInstrumental={line.isInstrumental}
              alignmentMode={alignmentMode}
            />
          )
        )}
      </div>
    </section>
  );
}

function PhraseSectionBlock({
  section,
  alignmentMode,
}: {
  section: ParsedSection;
  alignmentMode: AlignmentMode;
}) {
  const style = SECTION_STYLES[section.kind];

  // Expand all lines inside this section into clear horizontal phrase blocks
  const phraseItems = section.lines.flatMap((line, lineIdx) => {
    if (line.isEmpty) return [];
    const phrases = splitLineIntoPhrases(line, 34);
    return phrases.map((p) => ({
      key: `${lineIdx}-${p.id}`,
      segments: p.segments,
      isInstrumental: line.isInstrumental,
    }));
  });

  return (
    <section className={`rounded-2xl border p-4 shadow-xs ${style.card}`}>
      <div className="mb-3 flex items-center gap-2 border-b border-stone-200/70 pb-2 dark:border-zinc-700/70">
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${style.badge}`}
        >
          {section.title}
        </span>
      </div>

      {/* Horizontal phrase-by-phrase grid: fills available width dynamically */}
      <div className="grid gap-x-4 gap-y-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
        {phraseItems.map((item) => (
          <div
            key={item.key}
            className="flex items-end overflow-x-auto rounded-xl border border-stone-200/60 bg-white/75 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-950/45"
          >
            <SegmentLine
              segments={item.segments}
              isInstrumental={item.isInstrumental}
              alignmentMode={alignmentMode}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ChordSheet({
  content,
  transposeSteps,
  preferFlats,
  layout,
  alignmentMode = 'paired',
  fontSize = 16,
}: ChordSheetProps) {
  const sections = useMemo(
    () => parseChordPro(content, transposeSteps, preferFlats),
    [content, transposeSteps, preferFlats]
  );

  if (sections.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 dark:border-zinc-700 dark:text-zinc-400">
        No chords or lyrics to display yet.
      </div>
    );
  }

  if (layout === 'phrases') {
    return (
      <div className="space-y-4" style={{ fontSize: `${Math.max(fontSize, 15)}px` }}>
        {sections.map((section) => (
          <PhraseSectionBlock
            key={section.id}
            section={section}
            alignmentMode={alignmentMode}
          />
        ))}
      </div>
    );
  }

  if (layout === 'sections') {
    return (
      <div className="sections-columns" style={{ fontSize: `${fontSize}px` }}>
        {sections.map((section) => (
          <SectionBlock
            key={section.id}
            section={section}
            mode="sections"
            alignmentMode={alignmentMode}
          />
        ))}
      </div>
    );
  }

  // Portrait single-column reading flow
  return (
    <div className="mx-auto max-w-2xl space-y-4" style={{ fontSize: `${fontSize}px` }}>
      {sections.map((section) => (
        <SectionBlock
          key={section.id}
          section={section}
          mode="portrait"
          alignmentMode={alignmentMode}
        />
      ))}
    </div>
  );
}
