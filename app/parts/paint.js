// What one drag across the grid does to a week. Tested in tests/paint.test.mjs.
import { isBusy, setBusy } from "./week.js";

/**
 * A drag starts on a block and paints the opposite of what that block was: starting on a free
 * block marks busy, starting on a busy one clears. It keeps to that for the whole drag.
 */
export function beginStroke(week, index) {
  const to = !isBusy(week, index);
  return { to, week: setBusy(week, index, to) };
}

/** The drag reaching another block. The same stroke comes back when the block needs no change. */
export function continueStroke(stroke, index) {
  if (isBusy(stroke.week, index) === stroke.to) return stroke;
  return { to: stroke.to, week: setBusy(stroke.week, index, stroke.to) };
}
