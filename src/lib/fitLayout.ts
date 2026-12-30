export interface FitCandidate {
  columns: number;
  fontSize: number;
  fits: boolean;
}

const MIN_COLUMN_WIDTH = 210;
const COLUMN_GAP = 12;
const MAX_COLUMNS = 6;
const COLUMN_TIE_EPSILON = 0.4;

/**
 * Returns the maximum number of top-to-bottom columns (1..6) that fit comfortably
 * inside the available stage width for the given section count.
 */
export function computeMaxFitColumns(containerWidth: number, sectionCount: number): number {
  if (sectionCount <= 1 || containerWidth <= 0) return 1;
  const byWidth = Math.floor((containerWidth + COLUMN_GAP) / (MIN_COLUMN_WIDTH + COLUMN_GAP));
  return Math.max(1, Math.min(sectionCount, MAX_COLUMNS, byWidth));
}

/**
 * Picks the best (columns, fontSize) candidate:
 * - Among candidates that fit completely inside the stage, picks the largest fontSize.
 * - On near-ties (within 0.4px), prefers fewer columns so lyric lines stay natural and readable.
 * - If nothing fits even at minimum font size, returns the best-effort candidate with fits: false.
 */
export function pickBestFitLayout(candidates: FitCandidate[]): FitCandidate {
  if (candidates.length === 0) {
    return { columns: 1, fontSize: 12, fits: false };
  }

  const fitting = candidates.filter((c) => c.fits);
  const pool = fitting.length > 0 ? fitting : candidates;

  let best = pool[0];
  for (let i = 1; i < pool.length; i++) {
    const candidate = pool[i];
    if (candidate.fontSize > best.fontSize + COLUMN_TIE_EPSILON) {
      best = candidate;
    } else if (
      Math.abs(candidate.fontSize - best.fontSize) <= COLUMN_TIE_EPSILON &&
      candidate.columns < best.columns
    ) {
      best = candidate;
    }
  }

  return best;
}

export function roundFontSize(size: number): number {
  return Math.round(size * 4) / 4;
}
