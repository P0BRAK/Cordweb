import { describe, expect, it } from 'vitest';
import { computeMaxFitColumns, pickBestFitLayout } from './fitLayout';

describe('computeMaxFitColumns', () => {
  it('returns 1 for narrow viewports or single-section songs', () => {
    expect(computeMaxFitColumns(320, 6)).toBe(1);
    expect(computeMaxFitColumns(1920, 1)).toBe(1);
    expect(computeMaxFitColumns(0, 5)).toBe(1);
  });

  it('scales up smoothly with width and caps at sectionCount or 6', () => {
    expect(computeMaxFitColumns(500, 6)).toBe(2);
    expect(computeMaxFitColumns(900, 6)).toBe(4);
    expect(computeMaxFitColumns(900, 3)).toBe(3);
    expect(computeMaxFitColumns(2400, 12)).toBe(6);
  });
});

describe('pickBestFitLayout', () => {
  it('selects the fitting candidate with the largest font size', () => {
    const winner = pickBestFitLayout([
      { columns: 1, fontSize: 9.5, fits: true },
      { columns: 2, fontSize: 13.75, fits: true },
      { columns: 3, fontSize: 15.5, fits: true },
      { columns: 4, fontSize: 14.0, fits: true },
    ]);
    expect(winner).toEqual({ columns: 3, fontSize: 15.5, fits: true });
  });

  it('prefers fewer columns when font sizes are nearly tied (within 0.4px)', () => {
    const winner = pickBestFitLayout([
      { columns: 2, fontSize: 14.0, fits: true },
      { columns: 3, fontSize: 14.25, fits: true },
      { columns: 4, fontSize: 14.25, fits: true },
    ]);
    expect(winner).toEqual({ columns: 2, fontSize: 14.0, fits: true });
  });

  it('falls back to best non-fitting candidate when song exceeds viewport at min size', () => {
    const winner = pickBestFitLayout([
      { columns: 1, fontSize: 7, fits: false },
      { columns: 2, fontSize: 7, fits: false },
      { columns: 3, fontSize: 7, fits: false },
    ]);
    expect(winner.fits).toBe(false);
    expect(winner.columns).toBe(1);
    expect(winner.fontSize).toBe(7);
  });
});
