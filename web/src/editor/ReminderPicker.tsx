// The reminders chip and popover: a custom time typed in plain words, presets
// relative to the due time (choose several), and any custom ones, removable
// (crates/ui/src/pickers.rs `ReminderPicker`).
import { useState } from "react";
import type { ReminderDraft } from "../bindings";
import { customReminderAt, reminderPresets } from "../core";
import { BellSmallIcon, CheckCircleIcon, XSmallIcon } from "../shell/icons";
import { PickerFrame } from "./PickerFrame";
import { cx, type Face, type PopProps } from "./pop";

function ReminderMenu({
  reminders,
  labels,
  hasDue,
  today,
  onChange,
  onClose,
}: {
  reminders: ReminderDraft[];
  labels: string[];
  hasDue: boolean;
  today: string;
  onChange: (drafts: ReminderDraft[]) => void;
  onClose: () => void;
}) {
  const [custom, setCustom] = useState("");
  const [bad, setBad] = useState(false);
  const presets = reminderPresets();
  const add = (draft: ReminderDraft) => {
    const dup = reminders.some((r) => r.minuteOffset === draft.minuteOffset && r.at === draft.at);
    onChange(dup ? reminders : [...reminders, draft]);
  };
  return (
    <PickerFrame title="Reminders" className="menu reminder-pop" onClose={onClose}>
      <input
        className={bad ? "label-new bad" : "label-new"}
        placeholder="Custom, e.g. tomorrow 9am"
        value={custom}
        onChange={(e) => {
          setBad(false);
          setCustom(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.stopPropagation();
          const at = customReminderAt(custom, today);
          if (at === null) {
            setBad(true);
            return;
          }
          add({ id: null, minuteOffset: null, at });
          setCustom("");
          setBad(false);
        }}
      />
      {bad ? (
        <div className="filter-problem">Needs a time, like “friday 3pm” or “in 2 days at 9am”.</div>
      ) : null}
      {!hasDue ? <div className="label-empty">Give the task a date to use these:</div> : null}
      {presets.map(([m, text]) => {
        const on = reminders.some((r) => r.minuteOffset === m);
        return (
          <button
            key={`p${m}`}
            type="button"
            className={cx("menu-item", on && "checked")}
            disabled={!hasDue}
            onClick={() =>
              on
                ? onChange(reminders.filter((r) => r.minuteOffset !== m))
                : add({ id: null, minuteOffset: m, at: null })
            }
          >
            <span className="menu-label">{text}</span>
            {on ? (
              <span className="menu-check">
                <CheckCircleIcon />
              </span>
            ) : null}
          </button>
        );
      })}
      {reminders.map((r, i) =>
        presets.some(([m]) => m === r.minuteOffset) ? null : (
          // biome-ignore lint/suspicious/noArrayIndexKey: new drafts have no id; the list is positional, as in Dioxus.
          <div key={i} className="reminder-item">
            <span className="menu-icon">
              <BellSmallIcon />
            </span>
            <span className="menu-label">{labels[i] ?? ""}</span>
            <button
              type="button"
              className="icon-btn"
              title="Remove reminder"
              onClick={() => onChange(reminders.filter((_, j) => j !== i))}
            >
              <XSmallIcon />
            </button>
          </div>
        ),
      )}
    </PickerFrame>
  );
}

export function ReminderPicker({
  reminders,
  labels,
  text,
  hasDue,
  today,
  open,
  setOpen,
  onChange,
  face,
}: PopProps & {
  reminders: ReminderDraft[];
  /** Each reminder's text (`EditorView.reminder_labels`). */
  labels: string[];
  /** The chip's text. */
  text: string;
  /** Whether the task has a due date (relative presets need one). */
  hasDue: boolean;
  today: string;
  onChange: (drafts: ReminderDraft[]) => void;
  /** The task view's look for the button. */
  face?: Face;
}) {
  const isOpen = open === "reminders";
  return (
    <div className="chip-wrap">
      <button
        type="button"
        className={cx(
          face?.className ?? cx("chip chip-btn", reminders.length > 0 && "reminder-chip pill-set"),
          isOpen && "chip-open",
        )}
        title="Reminders"
        onClick={() => setOpen(isOpen ? null : "reminders")}
      >
        {face === undefined || face.icon ? <BellSmallIcon /> : null}
        {face?.text ?? text}
      </button>
      {isOpen ? (
        <ReminderMenu
          reminders={reminders}
          labels={labels}
          hasDue={hasDue}
          today={today}
          onChange={onChange}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
