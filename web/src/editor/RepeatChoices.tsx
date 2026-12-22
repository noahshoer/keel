// The Repeat menu's body when it has a typed field (issue #49): the field, the
// next days the repeat lands on, the task view's streak switch, then the choices. The calendar button swaps
// the choices for the month (RepeatCalendar); Back brings them back as they
// were. keel-core reads the text and gives the days.
import { type ReactNode, useState } from "react";
import type { Repeats } from "../bindings";
import { repeatNextDays, repeatText } from "../core";
import { CalendarSmallIcon, ChevronLeftIcon, FireIcon } from "../shell/icons";
import { usePillFade } from "./pillFade";
import { RepeatCalendar } from "./RepeatCalendar";
import { RepeatField, type TypedRepeat } from "./RepeatField";
import { previewRepeats } from "./repeatPreview";

/** How many coming days the strip lists. */
const NEXT_DAYS = 4;

/** Before there's a repeat: the strip's text and the calendar's Back. */
const NO_REPEAT = "No repeat yet";

function RepeatDates({
  repeats,
  today,
  onCalendar,
}: {
  repeats: Repeats | null;
  today: string;
  onCalendar: () => void;
}) {
  const days = repeats === null ? [] : repeatNextDays(repeats, today, NEXT_DAYS);
  // Fades on a side where days run past, as the add card's pills do.
  const row = usePillFade(days.join());
  return (
    <div className="repeat-dates">
      <div className={`repeat-dates-fade ${row.fadeClass}`}>
        <div className="repeat-dates-list" ref={row.ref} onScroll={row.onScroll}>
          {days.length === 0 ? (
            <span className="repeat-dates-none">{repeats === null ? NO_REPEAT : "No days left"}</span>
          ) : null}
          {days.map((day) => (
            <span key={day} className="repeat-date">
              {day}
            </span>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="icon-btn repeat-dates-cal"
        aria-label="Show on calendar"
        onClick={onCalendar}
      >
        <CalendarSmallIcon />
      </button>
    </div>
  );
}

/** Tracks a streak of the task's own repeat; it saves at once and leaves the menu open. */
function StreakSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="menu-item repeat-streak"
      onClick={onToggle}
    >
      <span className="menu-icon">
        <FireIcon />
      </span>
      <span className="menu-label">Track streak</span>
      <span className={on ? "switch on" : "switch"} aria-hidden="true">
        <span className="knob" />
      </span>
    </button>
  );
}

export function RepeatChoices({
  typed,
  onDone,
  head,
  children,
}: {
  typed: TypedRepeat;
  /** A typed repeat was set. */
  onDone: () => void;
  /** Above the field, hidden with the calendar (the date card's "Back to date"). */
  head?: ReactNode;
  /** The choices. */
  children: ReactNode;
}) {
  const [text, setText] = useState("");
  const [calendar, setCalendar] = useState(false);
  const repeats = previewRepeats(text, typed.read, typed.current);
  if (calendar) {
    return (
      <>
        <button type="button" className="menu-item repeat-cal-back" onClick={() => setCalendar(false)}>
          <ChevronLeftIcon />
          <span className="menu-label">{repeats === null ? NO_REPEAT : repeatText(repeats.rule)}</span>
        </button>
        <RepeatCalendar key={repeats?.from ?? ""} repeats={repeats} today={typed.today} />
      </>
    );
  }
  return (
    <>
      {head}
      <RepeatField typed={typed} onDone={onDone} onText={setText} initialText={text} />
      <RepeatDates repeats={repeats} today={typed.today} onCalendar={() => setCalendar(true)} />
      {/* With no repeat there's nothing to count. */}
      {typed.streak !== undefined && typed.current !== null ? (
        <>
          <StreakSwitch {...typed.streak} />
          <hr className="menu-divider" />
        </>
      ) : null}
      {children}
    </>
  );
}
