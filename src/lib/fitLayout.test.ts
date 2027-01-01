import { describe, expect, it } from 'vitest';
import {
  computeChordOverflowFlags,
  computeMaxFitColumns,
  computeResponsiveSectionColumns,
  computeScaleFactor,
  estimateSectionWeight,
  partitionSectionsIntoColumns,
  pickBestFitLayout,
  roundFontSize,
  segmentLyricWords,
} from './fitLayout';

describe('computeMaxFitColumns', () => {
  it('returns 1 for narrow viewports or single-section songs', () => {
    expect(computeMaxFitColumns(320, 6)).toBe(1);
    expect(computeMaxFitColumns(1920, 1)).toBe(1);
    expect(computeMaxFitColumns(0, 5)).toBe(1);
  });

  it('adapts column ranges cleanly across desktop, iPad, tablet, and narrow widths', () => {
    // Narrow viewport / small tablet (<700px uses 165px min col)
    expect(computeMaxFitColumns(360, 6)).toBe(2);
    expect(computeMaxFitColumns(540, 6)).toBe(3);

    // 11" iPad portrait (834px uses 190px min col)
    expect(computeMaxFitColumns(834, 8)).toBe(4);

    // 11" iPad landscape (1194px uses 210px min col)
    expect(computeMaxFitColumns(1194, 8)).toBe(5);

    // Desktop / laptop monitors
    expect(computeMaxFitColumns(1280, 8)).toBe(5);
    expect(computeMaxFitColumns(1440, 8)).toBe(6);
    expect(computeMaxFitColumns(1920, 12)).toBe(6);

    // Never exceeds section count
    expect(computeMaxFitColumns(1440, 3)).toBe(3);
  });
});

describe('computeScaleFactor', () => {
  it('returns 1 when content already fits inside the stage', () => {
    expect(computeScaleFactor(1000, 600, 1200, 720)).toBe(1);
    expect(computeScaleFactor(800, 500, 800, 500)).toBe(1);
  });

  it('scales proportionally by the tightest axis (width or height)', () => {
    expect(computeScaleFactor(1000, 1000, 1000, 800)).toBe(0.8);
    expect(computeScaleFactor(1200, 600, 900, 800)).toBe(0.75);
    expect(computeScaleFactor(2000, 1600, 1000, 600)).toBe(0.375);
  });

  it('floors extreme scale ratios at 0.35', () => {
    expect(computeScaleFactor(1000, 4000, 1000, 720)).toBe(0.35);
  });
});

describe('pickBestFitLayout', () => {
  it('selects the fitting candidate with the largest font size', () => {
    const winner = pickBestFitLayout([
      { columns: 1, fontSize: 9.5, scale: 1, fits: true },
      { columns: 2, fontSize: 13.75, scale: 1, fits: true },
      { columns: 3, fontSize: 15.5, scale: 1, fits: true },
      { columns: 4, fontSize: 14.0, scale: 1, fits: true },
    ]);
    expect(winner).toEqual({ columns: 3, fontSize: 15.5, scale: 1, fits: true });
  });

  it('prefers fewer columns when font sizes are nearly tied (within 0.4px)', () => {
    const winner = pickBestFitLayout([
      { columns: 2, fontSize: 14.0, scale: 1, fits: true },
      { columns: 3, fontSize: 14.25, scale: 1, fits: true },
      { columns: 4, fontSize: 14.25, scale: 1, fits: true },
    ]);
    expect(winner).toEqual({ columns: 2, fontSize: 14.0, scale: 1, fits: true });
  });

  it('picks the highest effective visual size (fontSize * scale) when scaling is needed', () => {
    const winner = pickBestFitLayout([
      { columns: 1, fontSize: 9, scale: 0.45, fits: false }, // 4.05
      { columns: 2, fontSize: 9, scale: 0.72, fits: false }, // 6.48
      { columns: 3, fontSize: 9, scale: 0.88, fits: false }, // 7.92
      { columns: 4, fontSize: 9, scale: 0.85, fits: false }, // 7.65
    ]);
    expect(winner).toEqual({ columns: 3, fontSize: 9, scale: 0.88, fits: false });
  });
});

describe('estimateSectionWeight', () => {
  it('computes relative vertical weight with a minimum floor and reduced empty-line cost', () => {
    expect(estimateSectionWeight({ lines: [] })).toBe(2.5);
    expect(
      estimateSectionWeight({
        lines: [{ isEmpty: false }, { isEmpty: false }, { isEmpty: true }],
      })
    ).toBeCloseTo(4.4);
  });
});

describe('partitionSectionsIntoColumns', () => {
  it('handles empty, single-column, and columnCount >= items edge cases', () => {
    expect(partitionSectionsIntoColumns([], [], 3)).toEqual([]);
    expect(partitionSectionsIntoColumns(['A', 'B', 'C'], [2, 3, 4], 1)).toEqual([
      ['A', 'B', 'C'],
    ]);
    expect(partitionSectionsIntoColumns(['A', 'B', 'C'], [2, 3, 4], 5)).toEqual([
      ['A'],
      ['B'],
      ['C'],
    ]);
  });

  it('preserves strict top-to-bottom, left-to-right order while balancing column weights', () => {
    const items = ['Intro', 'V1', 'Hook1', 'V2', 'Hook2', 'Outro'];
    const weights = [3, 6, 5, 6, 5, 3]; // total = 28 -> optimal 2 cols = 14 / 14
    const cols2 = partitionSectionsIntoColumns(items, weights, 2);
    expect(cols2).toEqual([
      ['Intro', 'V1', 'Hook1'],
      ['V2', 'Hook2', 'Outro'],
    ]);
    expect(cols2.flat()).toEqual(items);

    const cols3 = partitionSectionsIntoColumns(items, weights, 3);
    expect(cols3).toEqual([
      ['Intro', 'V1'],
      ['Hook1', 'V2'],
      ['Hook2', 'Outro'],
    ]);
    expect(cols3.flat()).toEqual(items);
  });
});

describe('roundFontSize', () => {
  it('floors down to the nearest quarter-pixel so it never exceeds a fitting size', () => {
    expect(roundFontSize(13.99)).toBe(13.75);
    expect(roundFontSize(14.0)).toBe(14);
    expect(roundFontSize(10.26)).toBe(10.25);
  });
});

describe('computeResponsiveSectionColumns', () => {
  it('scales columns smoothly across phone, iPad, and desktop without capping at 3', () => {
    expect(computeResponsiveSectionColumns(0, 6)).toBe(1);
    expect(computeResponsiveSectionColumns(390, 6)).toBe(1);
    expect(computeResponsiveSectionColumns(786, 6)).toBe(2);
    expect(computeResponsiveSectionColumns(1146, 6)).toBe(3);
    expect(computeResponsiveSectionColumns(1400, 6)).toBe(4);
    expect(computeResponsiveSectionColumns(1900, 6)).toBe(5);
    expect(computeResponsiveSectionColumns(1900, 2)).toBe(2);
  });
});

describe('computeChordOverflowFlags', () => {
  it('never lets chordless placeholders widen lyric text', () => {
    const groups = segmentLyricWords([{ lyric: 'A' }, { chord: 'G', lyric: 'mazing grace' }]);
    const flags = computeChordOverflowFlags(groups);
    expect(flags[0][0]).toBe(true); // "A" has no chord -> zero-width label, no gap before "mazing"
  });

  it('lets a chord overflow when following chordless text leaves enough room', () => {
    const groups = segmentLyricWords([
      { chord: 'E', lyric: 'ลำพังรักเธอคน' },
      { chord: 'C#m', lyric: 'เดียว' },
    ]);
    const flags = computeChordOverflowFlags(groups);
    expect(flags[0][0]).toBe(true);
    expect(flags.flat().every((f) => f === true || f === false)).toBe(true);
  });

  it('reserves width when the next chord is too close to avoid chord collisions', () => {
    const groups = segmentLyricWords([
      { chord: 'Am7', lyric: 'a' },
      { chord: 'C', lyric: 'b' },
    ]);
    const flags = computeChordOverflowFlags(groups);
    expect(flags[0][0]).toBe(false);
  });
});

describe('segmentLyricWords', () => {
  it('breaks continuous Thai phrases into wrappable units while keeping chords anchored', () => {
    const groups = segmentLyricWords([
      { chord: 'E', lyric: 'ลำพังรักเธอคน' },
      { chord: 'C#m', lyric: 'เดียว' },
    ]);
    expect(groups.length).toBeGreaterThan(2);
    expect(groups[0][0].chord).toBe('E');
    expect(groups[groups.length - 1][0].chord).toBe('C#m');
    expect(
      groups
        .flat()
        .map((s) => s.lyric)
        .join('')
    ).toBe('ลำพังรักเธอคนเดียว');
  });

  it('keeps English mid-word chords atomic in one group', () => {
    const groups = segmentLyricWords([
      { lyric: 'A' },
      { chord: 'G', lyric: 'mazing grace' },
    ]);
    expect(groups).toEqual([
      [{ lyric: 'A' }, { chord: 'G', lyric: 'mazing' }],
      [{ lyric: ' ' }],
      [{ lyric: 'grace' }],
    ]);
  });

  it('preserves exact leading and consecutive spaces verbatim', () => {
    const groups = segmentLyricWords([
      { lyric: '  ' },
      { chord: 'G', lyric: 'hello   world' },
    ]);
    expect(
      groups
        .flat()
        .map((s) => s.lyric)
        .join('')
    ).toBe('  hello   world');
    expect(groups[0]).toEqual([{ lyric: '  ' }]);
    expect(groups[2]).toEqual([{ lyric: '   ' }]);
  });

  it('chunks long unbroken non-Thai tokens so narrow cards cannot clip', () => {
    const longToken = 'a'.repeat(30);
    const groups = segmentLyricWords([{ chord: 'D', lyric: longToken }]);
    expect(groups.length).toBe(3);
    expect(groups[0][0].chord).toBe('D');
    expect(groups[1][0].chord).toBeUndefined();
    expect(
      groups
        .flat()
        .map((s) => s.lyric)
        .join('')
    ).toBe(longToken);
  });
});
