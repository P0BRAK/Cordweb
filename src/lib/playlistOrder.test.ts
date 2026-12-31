import { describe, expect, it } from 'vitest';
import {
  computeDropSlotFromMidpoints,
  isNoOpDrop,
  reorderPlaylistItems,
} from './playlistOrder';

describe('isNoOpDrop', () => {
  it('detects slots immediately before and after the dragged item as no-op', () => {
    expect(isNoOpDrop(1, 1)).toBe(true);
    expect(isNoOpDrop(1, 2)).toBe(true);
    expect(isNoOpDrop(1, 0)).toBe(false);
    expect(isNoOpDrop(1, 3)).toBe(false);
  });
});

describe('reorderPlaylistItems', () => {
  it('moves an item down to a later slot', () => {
    expect(reorderPlaylistItems(['A', 'B', 'C', 'D'], 0, 3)).toEqual(['B', 'C', 'A', 'D']);
    expect(reorderPlaylistItems(['A', 'B', 'C', 'D'], 1, 4)).toEqual(['A', 'C', 'D', 'B']);
  });

  it('moves an item up to an earlier slot', () => {
    expect(reorderPlaylistItems(['A', 'B', 'C', 'D'], 3, 0)).toEqual(['D', 'A', 'B', 'C']);
    expect(reorderPlaylistItems(['A', 'B', 'C', 'D'], 2, 1)).toEqual(['A', 'C', 'B', 'D']);
  });

  it('leaves order unchanged on no-op or out-of-bounds indices without mutating input', () => {
    const original = ['A', 'B', 'C'];
    expect(reorderPlaylistItems(original, 1, 1)).toEqual(['A', 'B', 'C']);
    expect(reorderPlaylistItems(original, 1, 2)).toEqual(['A', 'B', 'C']);
    expect(reorderPlaylistItems(original, -1, 2)).toEqual(['A', 'B', 'C']);
    expect(reorderPlaylistItems(original, 5, 0)).toEqual(['A', 'B', 'C']);
    expect(original).toEqual(['A', 'B', 'C']);
  });

  it('clamps targetSlot safely to [0, length]', () => {
    expect(reorderPlaylistItems(['A', 'B', 'C'], 2, -5)).toEqual(['C', 'A', 'B']);
    expect(reorderPlaylistItems(['A', 'B', 'C'], 0, 99)).toEqual(['B', 'C', 'A']);
  });
});

describe('computeDropSlotFromMidpoints', () => {
  const rects = [
    { top: 0, height: 60 },   // midpoint 30
    { top: 70, height: 60 },  // midpoint 100
    { top: 140, height: 60 }, // midpoint 170
  ];

  it('returns the right insertion slot based on row midpoints', () => {
    expect(computeDropSlotFromMidpoints(10, rects)).toBe(0);
    expect(computeDropSlotFromMidpoints(50, rects)).toBe(1);
    expect(computeDropSlotFromMidpoints(120, rects)).toBe(2);
    expect(computeDropSlotFromMidpoints(185, rects)).toBe(3);
  });
});
