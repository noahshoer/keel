// The Repeat menu's calendar (issue #49): the scrolling calendar of the date
// and deadline pickers, only drawn, with the days the repeat lands on filled.
// keel-core marks the days (`calendar::Repeats`).
import { useState } from "react";
import type { Repeats } from "../bindings";
import { monthView, yearChoices } from "../core";
import { isTouch } from "../shell/device";
import { CalendarMonths } from "./CalendarMonths";
import type { TypedRepeat } from "./RepeatField";
import { previewRepeats } from "./repeatPreview";
import { calendarWeekStart } from "./weekStart";

const yearMonth = (date: string): [number, number] => [Number(date.slice(0, 4)), Number(date.slice(5, 7))];

export function RepeatCalendar({ repeats, today }: { repeats: Repeats; today: string }) {
  const first = repeats.from ?? today;
  const [month, setMonth] = useState<[number, number]>(() => yearMonth(first));
  const [years] = useState(() => yearChoices(today, yearMonth(first)[0]));
  const [start] = useState(calendarWeekStart);
  const [touch] = useState(isTouch);
  const view = monthView(month[0], month[1], start, today, null, repeats);
  return (
    <div className="repeat-preview">
      <div className="repeat-preview-title">{view.title}</div>
      <CalendarMonths
        years={years}
        shown={month}
        weekdays={view.weekdays}
        touch={touch}
        onShown={(year, m) => setMonth([year, m])}
        start={start}
        today={today}
        selected={null}
        repeats={repeats}
        bucketFill={false}
        compact
      />
    </div>
  );
}

/** The calendar for what the Repeat menu shows now: the typed repeat or the task's; nothing without one. */
export function RepeatPreview({ typed, text }: { typed: TypedRepeat; text: string }) {
  const repeats = previewRepeats(text, typed.read, typed.current);
  if (repeats === null) return null;
  // A new first day opens the calendar on its month.
  return <RepeatCalendar key={repeats.from ?? ""} repeats={repeats} today={typed.today} />;
}
