import { useEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  parseChordPro,
} from '../lib/chordpro';
import {
  computeChordOverflowFlags,
  computeResponsiveSectionColumns,
  estimateSectionWeight,
  partitionSectionsIntoColumns,
  segmentLyricWords,
} from '../lib/fitLayout';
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
  scale?: number;
  naturalWidth?: number;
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

  const wordGroups = segmentLyricWords(segments);
  const freeLabels = computeChordOverflowFlags(wordGroups);

  return (
    <div className="chord-line">
      {wordGroups.map((group, gIdx) => (
        <span key={gIdx} className="chord-word-group">
          {group.map((seg, i) => (
            <span key={i} className="chord-segment">
              <span
                className={`chord-label text-teal-700 dark:text-teal-400${
                  freeLabels[gIdx][i] ? ' chord-label-free' : ''
                }`}
              >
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
  sectionIndex,
}: {
  section: ParsedSection;
  mode: 'portrait' | 'sections' | 'grid';
  compactFit?: boolean;
  sectionIndex?: number;
}) {
  const style = SECTION_STYLES[section.kind];

  return (
    <section
      data-section-index={compactFit && sectionIndex !== undefined ? sectionIndex : undefined}
      className={`section-card-break min-w-0 rounded-2xl border shadow-xs transition-colors ${style.card} ${
        compactFit ? 'rounded-xl' : 'p-4'
      } ${
        mode === 'grid'
          ? 'w-full'
          : mode === 'sections'
          ? compactFit
            ? 'inline-block w-full align-top'
            : 'mb-4 inline-block w-full align-top'
          : ''
      }`}
      style={
        compactFit
          ? {
              padding: 'var(--fit-card-pad)',
              ...(mode === 'sections' ? { marginBottom: 'var(--fit-card-gap)' } : {}),
            }
          : undefined
      }
    >
      <div
        className={`flex items-center justify-between gap-2 ${
          compactFit ? '' : 'mb-2.5'
        }`}
        style={compactFit ? { marginBottom: 'var(--fit-line-gap)' } : undefined}
      >
        <span
          className={`inline-flex items-center rounded-md font-bold uppercase tracking-wider ${style.badge} ${
            compactFit ? 'px-1.5 py-0.5 text-[0.72em] leading-none' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          {section.title}
        </span>
      </div>
      <div
        className={compactFit ? 'flex flex-col' : 'space-y-2.5'}
        style={compactFit ? { gap: 'var(--fit-line-gap)' } : undefined}
      >
        {section.lines.map((line: ParsedLine, idx) =>
          line.isEmpty ? (
            <div key={idx} className={compactFit ? 'h-1' : 'h-2.5'} />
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
  scale = 1,
  naturalWidth,
  sheetRef,
}: ChordSheetProps) {
  const sections = useMemo(
    () => parseChordPro(content, transposeSteps, preferFlats),
    [content, transposeSteps, preferFlats]
  );

  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const sectionsContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (compactFit || layout !== 'sections' || forcedColumns !== undefined) return;
    const el = sectionsContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) {
        setContainerWidth((prev) => (prev === next ? prev : next));
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    window.addEventListener('resize', updateWidth);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, [compactFit, layout, forcedColumns, sections.length]);

  const setMergedRef = (node: HTMLDivElement | null) => {
    sectionsContainerRef.current = node;
    if (typeof sheetRef === 'function') {
      sheetRef(node);
    } else if (sheetRef && typeof sheetRef === 'object' && 'current' in sheetRef) {
      (sheetRef as { current: HTMLDivElement | null }).current = node;
    }
  };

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

  if (compactFit && forcedColumns !== undefined) {
    const indexedSections = sections.map((section, originalIndex) => ({
      section,
      originalIndex,
    }));
    const weights = sections.map((section) => estimateSectionWeight(section));
    const columns = partitionSectionsIntoColumns(indexedSections, weights, forcedColumns);

    const scaleStyle =
      scale < 1
        ? naturalWidth
          ? {
              width: `${naturalWidth}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left' as const,
            }
          : {
              transform: `scale(${scale})`,
              transformOrigin: 'top center' as const,
            }
        : {};

    return (
      <div
        ref={sheetRef}
        data-fit-sheet="true"
        className="fit-grid"
        style={{
          fontSize: `${fontSize}px`,
          gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
          ...scaleStyle,
        }}
      >
        {columns.map((colSections, colIdx) => (
          <div key={colIdx} data-fit-col="true" className="fit-column">
            {colSections.map(({ section, originalIndex }) => (
              <SectionBlock
                key={section.id}
                section={section}
                sectionIndex={originalIndex}
                mode="grid"
                compactFit
              />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (layout === 'sections' || forcedColumns !== undefined) {
    const targetCols =
      forcedColumns ?? computeResponsiveSectionColumns(containerWidth, sections.length);
    const weights = sections.map((section) => estimateSectionWeight(section));
    const columns = partitionSectionsIntoColumns(sections, weights, targetCols);

    return (
      <div
        ref={setMergedRef}
        data-fit-sheet="true"
        className="sections-grid"
        style={{
          fontSize: `${fontSize}px`,
          gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`,
        }}
      >
        {columns.map((colSections, colIdx) => (
          <div key={colIdx} className="sections-column">
            {colSections.map((section) => (
              <SectionBlock
                key={section.id}
                section={section}
                mode="grid"
                compactFit={compactFit}
              />
            ))}
          </div>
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
