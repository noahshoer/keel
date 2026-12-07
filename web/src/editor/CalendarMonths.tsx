// The calendar's days: one unbroken run of weeks in a vertical scroll that
// settles on the week of a month's 1st, like iOS Calendar. The month filling the
// view is in full color, every other day grayed. keel-core builds the weeks;
// this draws the ones around the view.
import { type CSSProperties, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Repeats } from "../bindings";
import { dueBucket, monthFirstWeeks, weekRows } from "../core";
import { BUCKET_CLASS } from "../lists/chips";
import { monthInView, weekWindow } from "./calendarScroll";

/** The view's height, in weeks: room for the longest month. */
const VISIBLE_WEEKS = 6;
/** Matches `.cal-day`'s size. */
const ROW_HEIGHT = 36;
const ROW_HEIGHT_TOUCH = 40;

export function CalendarMonths({
  years,
  shown,
  weekdays,
  touch,
  onShown,
  start,
  today,
  selected,
  repeats,
  bucketFill,
  compact = false,
  onDay,
}: {
  /** The years it scrolls through, in order. */
  years: number[];
  /** `[year, month]` at the top. */
  shown: [number, number];
  /** The weekday letters, in column order. */
  weekdays: string[];
  touch: boolean;
  /** When another month reaches the top. */
  onShown: (year: number, month: number) => void;
  start: number;
  today: string;
  selected: string | null;
  /** The repeat's days, marked. */
  repeats: Repeats | null;
  /** A date's fill follows its bucket; a deadline's stays the plain selected color. */
  bucketFill: boolean;
  /** The smaller days on touch (`.scheduler-compact`). */
  compact?: boolean;
  /** Picks a day; without it the days are only drawn (the Repeat menu's preview). */
  onDay?: (date: string) => void;
}) {
  const firstYear = years[0] ?? shown[0];
  const lastYear = years[years.length - 1] ?? shown[0];
  const rowHeight = touch && !compact ? ROW_HEIGHT_TOUCH : ROW_HEIGHT;
  const firstWeeks = useMemo(() => monthFirstWeeks(firstYear, lastYear, start), [firstYear, lastYear, start]);
  const tops = useMemo(() => firstWeeks.map((w) => w * rowHeight), [firstWeeks, rowHeight]);
  // A last view's worth of weeks, so December can reach the top too.
  const total = (firstWeeks[firstWeeks.length - 1] ?? 0) + VISIBLE_WEEKS;
  const shownIndex = (shown[0] - firstYear) * 12 + shown[1] - 1;
  const opening = useRef(tops[shownIndex] ?? 0);
  const [[from, to], setDrawn] = useState(() => weekWindow(firstWeeks[shownIndex] ?? 0, total));
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = opening.current;
  }, []);

  const [shownYear, shownMonth] = shown;
  const weeks = useMemo(
    () => weekRows(firstYear, start, from, to - from, [shownYear, shownMonth], today, selected, repeats),
    [firstYear, start, from, to, shownYear, shownMonth, today, selected, repeats],
  );
  /** Week number to the `YYYY-MM` it starts. */
  const monthStarts = useMemo(() => {
    const starts = new Map<number, string>();
    firstWeeks.forEach((w, i) => {
      const year = firstYear + Math.floor(i / 12);
      starts.set(w, `${year}-${String((i % 12) + 1).padStart(2, "0")}`);
    });
    return starts;
  }, [firstWeeks, firstYear]);

  return (
    <>
      <div className="cal-grid">
        {weekdays.map((d, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: weekday letters repeat (T, S); their column is the key.
          <span key={`h${i}`} className="cal-dow">
            {d}
          </span>
        ))}
      </div>
      <div
        ref={scroller}
        className="cal-scroll"
        style={{ "--cal-row": `${rowHeight}px` } as CSSProperties}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          const next = weekWindow(Math.floor(top / rowHeight), total);
          if (next[0] !== from || next[1] !== to) setDrawn(next);
          const at = monthInView(tops, top, rowHeight);
          if (at !== shownIndex) onShown(firstYear + Math.floor(at / 12), (at % 12) + 1);
        }}
      >
        <div className="cal-weeks" style={{ height: `${total * rowHeight}px` }}>
          {weeks.map((week, i) => {
            const number = from + i;
            const month = monthStarts.get(number);
            return (
              <div
                key={number}
                className={month === undefined ? "cal-grid cal-week" : "cal-grid cal-week cal-month-start"}
                data-month={month}
                style={{ top: `${number * rowHeight}px` }}
              >
                {week.map((cell) => {
                  const cls = ["cal-day"];
                  if (!cell.inMonth) cls.push("other");
                  // Earlier days read as gone by, and can still be picked (a task can be back-dated).
                  if (cell.past) cls.push("past");
                  if (cell.today) cls.push("is-today");
                  if (cell.selected) cls.push("selected");
                  if (cell.selected && bucketFill) {
                    cls.push(`sel-${BUCKET_CLASS[dueBucket(cell.date, today)]}`);
                  }
                  if (cell.repeat) cls.push("repeat-day");
                  return onDay === undefined ? (
                    <span key={cell.date} className={cls.join(" ")} data-date={cell.date}>
                      {cell.day}
                    </span>
                  ) : (
                    <button
                      key={cell.date}
                      type="button"
                      className={cls.join(" ")}
                      data-date={cell.date}
                      onClick={() => onDay(cell.date)}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
