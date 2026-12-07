// Painting a week: what one drag across the grid does.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beginStroke, continueStroke } from "../app/parts/paint.js";
import { DAY_LONG, EMPTY_WEEK } from "../app/parts/week.js";

test("a stroke paints the opposite of where it starts, and keeps to it", () => {
  let stroke = beginStroke(EMPTY_WEEK, 5);
  assert.deepEqual([stroke.to, stroke.week[5]], [true, "1"]);
  stroke = continueStroke(stroke, 6);
  stroke = continueStroke(stroke, 5);
  assert.equal(stroke.week.slice(4, 8), "0110");
  const clearing = continueStroke(beginStroke(stroke.week, 6), 5);
  assert.deepEqual([clearing.to, clearing.week.slice(4, 8)], [false, "0000"]);
});

test("going over a block already painted changes nothing", () => {
  const stroke = beginStroke(EMPTY_WEEK, 5);
  assert.equal(continueStroke(stroke, 5), stroke);
});

test("a stroke never changes the length of a week, at its first block or its last", () => {
  for (const index of [0, 335]) {
    const stroke = beginStroke(EMPTY_WEEK, index);
    assert.equal(stroke.week.length, 336);
    assert.equal(stroke.week[index], "1");
  }
});

test("days have their whole names for a screen reader", () => {
  assert.deepEqual([DAY_LONG.length, DAY_LONG[0], DAY_LONG[6]], [7, "Monday", "Sunday"]);
});
