import { getVisualClusters } from './chords';
import type { ChordSegment } from '../types';

export interface FitCandidate {
  columns: number;
  fontSize: number;
  scale: number;
  fits: boolean;
  naturalWidth?: number;
}

const COLUMN_GAP = 12;
const MAX_COLUMNS = 6;
const COLUMN_TIE_EPSILON = 0.4;
const MIN_SCALE_FLOOR = 0.35;
const MIN_SECTION_CARD_WIDTH = 320;
const SECTION_COLUMN_GAP = 16;

const thaiWordSegmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('th', { granularity: 'word' })
    : null;

/**
 * Adaptive minimum column width across device classes:
 * - Narrow viewports / small tablets (<700px): 165px
 * - Tablets / 11" iPad portrait (700–1023px): 190px
 * - Desktop / laptop / iPad landscape (>=1024px): 210px
 */
function getMinColumnWidth(containerWidth: number): number {
  if (containerWidth < 700) return 165;
  if (containerWidth < 1024) return 190;
  return 210;
}

/**
 * Returns the maximum number of top-to-bottom columns (1..6) that fit comfortably
 * inside the available stage width for the given section count.
 */
export function computeMaxFitColumns(containerWidth: number, sectionCount: number): number {
  if (sectionCount <= 1 || containerWidth <= 0) return 1;
  const minColWidth = getMinColumnWidth(containerWidth);
  const byWidth = Math.floor((containerWidth + COLUMN_GAP) / (minColWidth + COLUMN_GAP));
  return Math.max(1, Math.min(sectionCount, MAX_COLUMNS, byWidth));
}

/**
 * Computes a proportional scale factor (<= 1, floored at 0.35) so content that still
 * exceeds the viewport at the minimum readable font size fits cleanly with zero scrollbars.
 */
export function computeScaleFactor(
  naturalWidth: number,
  naturalHeight: number,
  stageWidth: number,
  stageHeight: number
): number {
  if (naturalWidth <= 0 || naturalHeight <= 0 || stageWidth <= 0 || stageHeight <= 0) {
    return 1;
  }
  if (naturalWidth <= stageWidth && naturalHeight <= stageHeight) {
    return 1;
  }
  const raw = Math.min(stageWidth / naturalWidth, stageHeight / naturalHeight, 1);
  return Math.max(MIN_SCALE_FLOOR, Math.floor(raw * 1000) / 1000);
}

/**
 * Picks the best (columns, fontSize, scale) candidate:
 * - Among candidates that fit natively (fits: true), picks the largest fontSize.
 * - If no candidate fits natively at the readable font floor, picks the candidate
 *   with the highest effective visual size (fontSize * scale).
 * - On near-ties (within 0.4px), prefers fewer columns so lyric lines stay natural.
 */
export function pickBestFitLayout(candidates: FitCandidate[]): FitCandidate {
  if (candidates.length === 0) {
    return { columns: 1, fontSize: 12, scale: 1, fits: false };
  }

  const fitting = candidates.filter((c) => c.fits);
  const pool = fitting.length > 0 ? fitting : candidates;
  const effectiveSize = (c: FitCandidate) => (c.fits ? c.fontSize : c.fontSize * c.scale);

  let best = pool[0];
  for (let i = 1; i < pool.length; i++) {
    const candidate = pool[i];
    const candSize = effectiveSize(candidate);
    const bestSize = effectiveSize(best);

    if (candSize > bestSize + COLUMN_TIE_EPSILON) {
      best = candidate;
    } else if (
      Math.abs(candSize - bestSize) <= COLUMN_TIE_EPSILON &&
      candidate.columns < best.columns
    ) {
      best = candidate;
    }
  }

  return best;
}

export function computeResponsiveSectionColumns(
  containerWidth: number,
  sectionCount: number
): number {
  if (sectionCount <= 1 || containerWidth <= 0) return 1;
  const byWidth = Math.floor(
    (containerWidth + SECTION_COLUMN_GAP) / (MIN_SECTION_CARD_WIDTH + SECTION_COLUMN_GAP)
  );
  return Math.max(1, Math.min(sectionCount, byWidth));
}

function chunkLongToken(text: string, maxClusters: number): string[] {
  const clusters = getVisualClusters(text);
  if (clusters.length <= maxClusters) return [text];
  const chunks: string[] = [];
  for (let i = 0; i < clusters.length; i += maxClusters) {
    const start = clusters[i].start;
    const end = clusters[Math.min(i + maxClusters, clusters.length) - 1].end;
    chunks.push(text.slice(start, end));
  }
  return chunks;
}

function splitThaiWordTokens(text: string): string[] {
  if (!thaiWordSegmenter) {
    return chunkLongToken(text, 8);
  }
  const tokens: string[] = [];
  for (const part of thaiWordSegmenter.segment(text)) {
    const seg = part.segment;
    if (!seg) continue;
    if (getVisualClusters(seg).length > 12) {
      tokens.push(...chunkLongToken(seg, 10));
    } else {
      tokens.push(seg);
    }
  }
  return tokens.length > 0 ? tokens : [text];
}

/**
 * Groups consecutive chord/lyric segments into wrappable word units while:
 * - keeping exact leading and consecutive whitespace intact,
 * - preserving atomic English mid-word chords (e.g. A[G]mazing),
 * - splitting continuous Thai phrases on word boundaries so cards never clip wide lines.
 */
export function segmentLyricWords(segments: readonly ChordSegment[]): ChordSegment[][] {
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

    const parts = seg.lyric.split(/(\s+)/).filter((p) => p.length > 0);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const chord = i === 0 ? seg.chord : undefined;
      const isSpace = /^\s+$/.test(part);

      if (isSpace) {
        if (chord) {
          current.push({ chord, lyric: part });
        } else {
          flush();
          groups.push([{ lyric: part }]);
        }
      } else if (/[\u0E00-\u0E7F]/.test(part)) {
        flush();
        const tokens = splitThaiWordTokens(part);
        for (let ti = 0; ti < tokens.length; ti++) {
          groups.push([{ chord: ti === 0 ? chord : undefined, lyric: tokens[ti] }]);
        }
      } else if (part.length > 20) {
        flush();
        const chunks = chunkLongToken(part, 12);
        for (let ci = 0; ci < chunks.length; ci++) {
          groups.push([{ chord: ci === 0 ? chord : undefined, lyric: chunks[ci] }]);
        }
      } else {
        current.push({ chord, lyric: part });
      }
    }
  }

  flush();
  return groups;
}

export function roundFontSize(size: number): number {
  return Math.floor(size * 4) / 4;
}

/**
 * Decides, per segment, whether its chord label may render at zero layout width
 * (visually overflowing to the right) instead of reserving horizontal space.
 *
 * - Chordless segments always return true: their invisible placeholder must never
 *   widen the lyric text (this caused gaps between consecutive Thai/English characters).
 * - A chord may overflow only when its own lyric plus the following chordless text
 *   (up to the next chord) is comfortably wider than the chord name, so chords never collide.
 */
export function computeChordOverflowFlags(
  groups: readonly (readonly ChordSegment[])[]
): boolean[][] {
  const flat: Array<{ g: number; i: number; seg: ChordSegment }> = [];
  groups.forEach((group, g) => group.forEach((seg, i) => flat.push({ g, i, seg })));
  const flags = groups.map((group) => group.map((seg) => !seg.chord));

  for (let k = 0; k < flat.length; k++) {
    const { g, i, seg } = flat[k];
    if (!seg.chord || !seg.lyric) continue;

    let columns = getVisualClusters(seg.lyric).length;
    for (let j = k + 1; j < flat.length && !flat[j].seg.chord; j++) {
      columns += getVisualClusters(flat[j].seg.lyric).length;
    }

    const needed = Math.ceil(seg.chord.length * 1.5) + 1;
    flags[g][i] = columns >= needed;
  }

  return flags;
}

/**
 * Estimates a section card's relative vertical weight (in lyric-line units)
 * for balanced multi-column partitioning.
 */
export function estimateSectionWeight(section: {
  lines: ReadonlyArray<{ isEmpty: boolean }>;
}): number {
  let nonEmpty = 0;
  let empty = 0;
  for (const line of section.lines) {
    if (line.isEmpty) {
      empty++;
    } else {
      nonEmpty++;
    }
  }
  return Math.max(2.5, 2 + nonEmpty + empty * 0.4);
}

/**
 * Partitions an ordered list of items into balanced contiguous columns
 * (preserving strict top-to-bottom, left-to-right song order) using exact
 * dynamic programming to minimize the tallest column's total weight.
 */
export function partitionSectionsIntoColumns<T>(
  items: readonly T[],
  weights: readonly number[],
  columnCount: number
): T[][] {
  const n = items.length;
  if (n === 0) return [];
  const k = Math.max(1, Math.min(columnCount, n));
  if (k === 1) return [items.slice()];
  if (k === n) return items.map((item) => [item]);

  const prefix = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    const w = weights[i] !== undefined && weights[i] > 0 ? weights[i] : 1;
    prefix[i + 1] = prefix[i] + w;
  }

  const dp: number[][] = Array.from({ length: k + 1 }, () =>
    new Array<number>(n + 1).fill(Infinity)
  );
  const split: number[][] = Array.from({ length: k + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 1; i <= n; i++) {
    dp[1][i] = prefix[i];
  }

  for (let c = 2; c <= k; c++) {
    for (let i = c; i <= n; i++) {
      let bestCost = Infinity;
      let bestJ = c - 1;
      for (let j = c - 1; j < i; j++) {
        const lastCol = prefix[i] - prefix[j];
        const cost = Math.max(dp[c - 1][j], lastCol);
        if (cost < bestCost) {
          bestCost = cost;
          bestJ = j;
        }
      }
      dp[c][i] = bestCost;
      split[c][i] = bestJ;
    }
  }

  const columns: T[][] = new Array(k);
  let end = n;
  for (let c = k; c >= 1; c--) {
    const start = c === 1 ? 0 : split[c][end];
    columns[c - 1] = items.slice(start, end);
    end = start;
  }
  return columns;
}
