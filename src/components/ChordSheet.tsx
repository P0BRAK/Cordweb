import { useMemo, type Ref } from 'react';
import {
  parseChordPro,
} from '../lib/chordpro';
import type {
  ChordSegment,
  ParsedLine,
  ParsedSection,
  SectionKind,
} from '../types';

interface ChordSheetProps {
  content: string;
  transposeSteps: number;
  preferFlats: boolean;
  layout: 'portrait' | 'sections';
  fontSize?: number;
  compactFit?: boolean;
  forcedColumns?: number;
  sheetRef?: Ref<HTMLDivElement>;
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
}: {
  segments: ChordSegment[];
  isInstrumental?: boolean;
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
  compactFit = false,
}: {
  section: ParsedSection;
  mode: 'portrait' | 'sections';
  compactFit?: boolean;
}) {
  const style = SECTION_STYLES[section.kind];

  return (
    <section
      className={`section-card-break rounded-2xl border shadow-xs transition-colors ${style.card} ${
        compactFit ? 'rounded-xl p-2.5' : 'p-4'
      } ${
        mode === 'sections'
          ? compactFit
            ? 'mb-2.5 inline-block w-full align-top'
            : 'mb-4 inline-block w-full align-top'
          : ''
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 ${
          compactFit ? 'mb-1' : 'mb-2.5'
        }`}
      >
        <span
          className={`inline-flex items-center rounded-md font-bold uppercase tracking-wider ${style.badge} ${
            compactFit ? 'px-1.5 py-0.5 text-[0.72em] leading-none' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          {section.title}
        </span>
      </div>
      <div className={compactFit ? 'space-y-1' : 'space-y-2.5'}>
        {section.lines.map((line: ParsedLine, idx) =>
          line.isEmpty ? (
            <div key={idx} className={compactFit ? 'h-1.5' : 'h-2.5'} />
          ) : (
            <SegmentLine
              key={idx}
              segments={line.segments}
              isInstrumental={line.isInstrumental}
            />
          )
        )}
      </div>
    </section>
  );
}

export function ChordSheet({
  content,
  transposeSteps,
  preferFlats,
  layout,
  fontSize = 16,
  compactFit = false,
  forcedColumns,
  sheetRef,
}: ChordSheetProps) {
  const sections = useMemo(
    () => parseChordPro(content, transposeSteps, preferFlats),
    [content, transposeSteps, preferFlats]
  );

  if (sections.length === 0) {
    return (
      <div
        ref={sheetRef}
        className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 dark:border-zinc-700 dark:text-zinc-400"
      >
        No chords or lyrics to display yet.
      </div>
    );
  }

  if (layout === 'sections' || forcedColumns !== undefined) {
    return (
      <div
        ref={sheetRef}
        data-fit-sheet="true"
        className={forcedColumns !== undefined ? 'w-full' : 'sections-columns'}
        style={{
          fontSize: `${fontSize}px`,
          ...(forcedColumns !== undefined
            ? { columnCount: forcedColumns, columnGap: '0.75rem' }
            : {}),
        }}
      >
        {sections.map((section) => (
          <SectionBlock
            key={section.id}
            section={section}
            mode="sections"
            compactFit={compactFit}
          />
        ))}
      </div>
    );
  }

  // Portrait single-column reading flow
  return (
    <div
      ref={sheetRef}
      data-fit-sheet="true"
      className="mx-auto max-w-2xl space-y-4"
      style={{ fontSize: `${fontSize}px` }}
    >
      {sections.map((section) => (
        <SectionBlock
          key={section.id}
          section={section}
          mode="portrait"
          compactFit={compactFit}
        />
      ))}
    </div>
  );
}
