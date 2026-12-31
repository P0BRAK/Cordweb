export interface RowRect {
  top: number;
  height: number;
}

/**
 * Returns true when dropping `fromIndex` into insertion `targetSlot` leaves the order unchanged.
 */
export function isNoOpDrop(fromIndex: number, targetSlot: number): boolean {
  return targetSlot === fromIndex || targetSlot === fromIndex + 1;
}

/**
 * Moves the element at `fromIndex` (0..length-1) into insertion slot `targetSlot` (0..length).
 * Always returns a new array without mutating `items`.
 */
export function reorderPlaylistItems<T>(
  items: readonly T[],
  fromIndex: number,
  targetSlot: number
): T[] {
  const len = items.length;
  if (len <= 1 || fromIndex < 0 || fromIndex >= len) {
    return [...items];
  }

  const clampedSlot = Math.max(0, Math.min(len, Math.round(targetSlot)));
  if (isNoOpDrop(fromIndex, clampedSlot)) {
    return [...items];
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  const insertIndex = clampedSlot > fromIndex ? clampedSlot - 1 : clampedSlot;
  next.splice(insertIndex, 0, moved);
  return next;
}

/**
 * Computes the insertion slot (0..rowRects.length) from pointerY compared to each row's midpoint.
 */
export function computeDropSlotFromMidpoints(
  pointerY: number,
  rowRects: ReadonlyArray<RowRect>
): number {
  for (let i = 0; i < rowRects.length; i++) {
    const rect = rowRects[i];
    const midpoint = rect.top + rect.height / 2;
    if (pointerY < midpoint) {
      return i;
    }
  }
  return rowRects.length;
}
