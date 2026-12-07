// The week as a grid: a column a day, a row a half hour. My week paints on it; a schedule's map
// is drawn on the same grid without painting.
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { DAY_LONG, DAY_NAMES, slotAt, slotLabel } from "./week.js";

type Stroke = { begin(index: number): void; over(index: number): void; end(): void };

/** The block an element is, or is inside. */
function blockOf(target: unknown): number | null {
  const cell = target instanceof Element ? target.closest("[data-block]") : null;
  return cell ? Number(cell.getAttribute("data-block")) : null;
}

export function WeekGrid({
  days,
  startSlot,
  endSlot,
  cellClass,
  cellLabel,
  label,
  onStroke,
  onPoint,
  onPress,
}: {
  /** The days shown, 0 for Monday. */
  days: number[];
  startSlot: number;
  endSlot: number;
  /** The classes of a block, by its place in the week. */
  cellClass: (index: number) => string;
  /** What a block is, in words, for someone who cannot see it. */
  cellLabel?: (index: number) => string;
  /** What the grid is, in words. */
  label: string;
  /** Painting: a drag begins on a block, goes over others, and ends. */
  onStroke?: Stroke;
  /** The block the pointer is over, or the keyboard is on. */
  onPoint?: (index: number) => void;
  /** A block clicked, or chosen with the keyboard. */
  onPress?: (index: number) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  // The newest handlers, for the listeners on the window, which are added once.
  const stroke = useRef(onStroke);
  stroke.current = onStroke;
  const painting = useRef(false);

  useEffect(() => {
    // A drag is followed on the window, so it keeps going when the pointer leaves a block and
    // ends wherever the button or the finger is lifted.
    const move = (event: PointerEvent) => {
      if (!painting.current) return;
      const cell = document.elementFromPoint(event.clientX, event.clientY);
      const index = body.current?.contains(cell) ? blockOf(cell) : null;
      if (index !== null) stroke.current?.over(index);
    };
    const end = () => {
      if (!painting.current) return;
      painting.current = false;
      stroke.current?.end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      end();
    };
  }, []);

  const slots: number[] = [];
  for (let slot = startSlot; slot < endSlot; slot++) slots.push(slot);

  // One block takes the Tab key; the arrow keys move from it.
  const first = slotAt(days[0] ?? 0, startSlot);
  const [at, setAt] = useState(first);
  const shown = (index: number) => days.includes(Math.floor(index / 48)) && index % 48 >= startSlot && index % 48 < endSlot;
  const focusable = shown(at) ? at : first;

  function keyed(event: KeyboardEvent) {
    const index = blockOf(event.target);
    if (index === null) return;
    const day = days.indexOf(Math.floor(index / 48));
    const slot = index % 48;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    if (moves[event.key]) {
      event.preventDefault();
      const toDay = days[day + moves[event.key][0]];
      const toSlot = slot + moves[event.key][1];
      if (toDay === undefined || toSlot < startSlot || toSlot >= endSlot) return;
      const next = slotAt(toDay, toSlot);
      setAt(next);
      onPoint?.(next);
      body.current?.querySelector<HTMLElement>(`[data-block="${next}"]`)?.focus();
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (onStroke) {
        onStroke.begin(index);
        onStroke.end();
      } else onPress?.(index);
    }
  }

  return (
    <div className={onStroke ? "ov-grid ov-grid-paint" : "ov-grid"} style={{ "--ov-days": days.length } as CSSProperties}>
      <div className="ov-grid-head" aria-hidden="true">
        <span />
        {days.map((day) => (
          <span key={day}>{DAY_NAMES[day]}</span>
        ))}
      </div>
      <div
        className="ov-grid-body"
        ref={body}
        role="group"
        aria-label={label}
        onKeyDown={keyed}
        onPointerDown={(event) => {
          const index = blockOf(event.target);
          if (index === null || !onStroke || event.button !== 0) return;
          // No text is selected and nothing is dragged while painting.
          event.preventDefault();
          painting.current = true;
          setAt(index);
          onStroke.begin(index);
        }}
        onPointerOver={(event) => {
          const index = blockOf(event.target);
          if (index !== null) onPoint?.(index);
        }}
        onClick={(event) => {
          const index = blockOf(event.target);
          if (index === null || onStroke) return;
          setAt(index);
          onPress?.(index);
        }}
      >
        <div className="ov-times" aria-hidden="true">
          {slots.map((slot) => (
            <span key={slot} className={slot % 2 === 0 ? "ov-hour" : undefined}>
              {slot % 2 === 0 ? slotLabel(slot) : ""}
            </span>
          ))}
        </div>
        {days.map((day) => (
          <div className="ov-day" key={day}>
            {slots.map((slot) => {
              const index = slotAt(day, slot);
              return (
                <div
                  key={slot}
                  data-block={index}
                  role="button"
                  tabIndex={index === focusable ? 0 : -1}
                  aria-label={cellLabel ? cellLabel(index) : `${DAY_LONG[day]} ${slotLabel(slot)}`}
                  className={`ov-cell${slot % 2 === 0 ? " ov-hour" : ""} ${cellClass(index)}`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
