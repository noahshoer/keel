// The Deadline chip and its date-only scheduler
// (crates/ui/src/pickers.rs `DeadlinePicker`).
import { FlagCheckeredSmallIcon } from "../shell/icons";
import { cx, DEADLINE_TITLE, type Face, type PopProps } from "./pop";
import { type CalendarActions, Scheduler } from "./Scheduler";

export function DeadlinePicker({
  deadline,
  text,
  urgent,
  today,
  open,
  setOpen,
  onChange,
  face,
  actions,
}: PopProps & {
  /** `YYYY-MM-DD` or "". */
  deadline: string;
  /** The chip's text. */
  text: string;
  /** `EditorView.deadline_urgent`: `null` without a deadline. */
  urgent: boolean | null;
  today: string;
  /** `YYYY-MM-DD`, or "" to clear. */
  onChange: (date: string) => void;
  /** The task view's look for the button. */
  face?: Face;
  /** The calendar's check and X. */
  actions?: CalendarActions;
}) {
  const isOpen = open === "deadline";
  const state =
    urgent === null
      ? "deadline-chip"
      : urgent
        ? "deadline-chip urgent pill-set"
        : "deadline-chip set pill-set";
  return (
    <div className="chip-wrap">
      <button
        type="button"
        className={cx(face?.className ?? `chip chip-btn ${state}`, isOpen && "chip-open")}
        title={DEADLINE_TITLE}
        onClick={() => setOpen(isOpen ? null : "deadline")}
      >
        {face === undefined || face.icon ? <FlagCheckeredSmallIcon /> : null}
        {face?.text ?? text}
      </button>
      {isOpen ? (
        <Scheduler
          selected={deadline === "" ? null : deadline}
          time={null}
          withTime={false}
          emptyText="No deadline"
          repeats={null}
          today={today}
          onPick={(d) => onChange(d ?? "")}
          actions={actions}
          close={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
