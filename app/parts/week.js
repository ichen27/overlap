// A week of half-hour blocks, and the words for its times. No page and no server here, so
// everything in this file is tested directly (tests/week.test.mjs).
//
// A week is a string of 336 characters, "0" for free and "1" for busy. Block 0 is Monday at
// 12:00 AM and there are 48 blocks a day. A week is named by its Monday, written 2026-12-07.

export const SLOTS_PER_DAY = 48;
export const WEEK_SLOTS = 7 * SLOTS_PER_DAY;
export const EMPTY_WEEK = "0".repeat(WEEK_SLOTS);
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const isWeek = (value) => typeof value === "string" && /^[01]{336}$/.test(value);

/** The block for a day (0 is Monday) and a half hour of that day (0 is 12:00 AM). */
export const slotAt = (day, slot) => day * SLOTS_PER_DAY + slot;

export const isBusy = (week, index) => week[index] === "1";

export const setBusy = (week, index, busy) => week.slice(0, index) + (busy ? "1" : "0") + week.slice(index + 1);

export const hasBusy = (week) => week.includes("1");

/**
 * Block by block, "1" where the two weeks differ. A usual week mixed with one week's changes is
 * that week; a usual week mixed with the week wanted is the changes to keep.
 */
export function mixWeeks(a, b) {
  let mixed = "";
  for (let index = 0; index < WEEK_SLOTS; index++) mixed += a[index] === b[index] ? "0" : "1";
  return mixed;
}

/** Hours marked busy on these days, between two half hours of the day. */
export function hoursBusy(week, startSlot, endSlot, days) {
  let blocks = 0;
  for (const day of days)
    for (let slot = startSlot; slot < endSlot; slot++) if (isBusy(week, slotAt(day, slot))) blocks++;
  return blocks / 2;
}

const two = (number) => String(number).padStart(2, "0");
const written = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** The date a Monday's name means, at the start of that day here, or null when it is no date. */
function read(text) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === "string" ? text : "");
  if (!parts) return null;
  const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  // A day that does not exist, such as February 30, comes back as another date.
  return written(date) === text ? date : null;
}

/** The Monday of the week a date falls in, by the calendar where the person is. */
export function mondayOf(date) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay() counts from Sunday. Days are stepped on the calendar, never in milliseconds, so a
  // week with a clock change in it is still seven days.
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return written(day);
}

export function isMonday(text) {
  const date = read(text);
  return date !== null && date.getDay() === 1;
}

export function shiftWeek(monday, weeks) {
  const date = read(monday);
  date.setDate(date.getDate() + 7 * weeks);
  return written(date);
}

/** A half hour of the day in words: 17 is "8:30 AM". 48 is the midnight that ends the day. */
export function slotLabel(slot) {
  const minutes = (slot % SLOTS_PER_DAY) * 30;
  const hour = Math.floor(minutes / 60);
  const hour12 = ((hour + 11) % 12) + 1;
  return `${hour12}${minutes % 60 ? ":30" : ""} ${hour < 12 ? "AM" : "PM"}`;
}

/** From one half hour to another: "5 – 6 PM", "11 AM – 1 PM". */
export function rangeLabel(start, end) {
  const from = slotLabel(start);
  const to = slotLabel(end);
  return `${from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from} – ${to}`;
}

export function weekLabel(monday) {
  const date = read(monday);
  return `Week of ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}
