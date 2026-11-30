// The reminders chip and popover: a custom time typed in plain words, the
// relative choices keel-core gives the task (offsets before its time, or days
// before at the all-day time when it has none; choose several), and its other
// reminders, removable (crates/ui/src/pickers.rs `ReminderPicker`).
import { type KeyboardEvent, useMemo, useRef, useState } from "react";
import type { ReminderDraft } from "../bindings";
import { customReminderAt, reminderChoices } from "../core";
import { BellSmallIcon, CheckCircleIcon, XSmallIcon } from "../shell/icons";
import { KIND, menuKey } from "../shell/menu";
import { PickerFrame } from "./PickerFrame";
import { cx, type Face, type PopProps } from "./pop";

const CHOICE = '[role="menuitemcheckbox"]';

function ReminderMenu({
  reminders,
  hasDue,
  hasTime,
  allDay,
  today,
  onChange,
  onClose,
}: {
  reminders: ReminderDraft[];
  hasDue: boolean;
  hasTime: boolean;
  allDay: string | null | undefined;
  today: string;
  onChange: (drafts: ReminderDraft[]) => void;
  onClose: () => void;
}) {
  const [custom, setCustom] = useState("");
  const [bad, setBad] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const untimed = hasDue && !hasTime;
  // A task with no time waits for the all-day time before its choices show.
  const c = useMemo(
    () =>
      untimed && allDay === undefined
        ? null
        : reminderChoices(hasDue, hasTime, allDay ?? null, reminders, today),
    [untimed, allDay, hasDue, hasTime, reminders, today],
  );
  const add = (draft: ReminderDraft) => {
    const dup = reminders.some((r) => r.minuteOffset === draft.minuteOffset && r.at === draft.at);
    onChange(dup ? reminders : [...reminders, draft]);
  };
  // Step 11's keys: arrows, Home and End move through the choices (Tab stays the sheet's).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") return;
    const all = [...(list.current?.querySelectorAll<HTMLElement>(CHOICE) ?? [])];
    const next = menuKey(e.key, all.indexOf(document.activeElement as HTMLElement), all.length);
    if (typeof next !== "number") return;
    e.preventDefault();
    all[next]?.focus();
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
      {c === null ? null : (
        <>
          {/* biome-ignore lint/a11y/useSemanticElements: a group of checkbox items, as step 11's menus have; a fieldset would bring its own frame. */}
          <div ref={list} role="group" aria-label="Reminder choices" onKeyDown={onKeyDown}>
            {c.choices.map((o) => (
              // biome-ignore lint/a11y/useAriaPropsSupportedByRole: a toggle's role is menuitemcheckbox (KIND); Biome can't see it.
              <button
                key={`p${o.minutes}`}
                type="button"
                role={KIND.toggle.role}
                aria-checked={o.on}
                className={cx(KIND.toggle.className, o.on && "checked")}
                // A checked one can always be taken off, even when no more can be added.
                disabled={!c.usable && !o.on}
                onClick={() =>
                  o.on
                    ? onChange(reminders.filter((r) => r.minuteOffset !== o.minutes))
                    : add({ id: null, minuteOffset: o.minutes, at: null })
                }
              >
                <span className="menu-label">{o.label}</span>
                {o.hint !== null ? <span className="menu-hint">{o.hint}</span> : null}
                {o.on ? (
                  <span className="menu-check">
                    <CheckCircleIcon />
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          {c.others.map((o) => (
            <div key={o.index} className="reminder-item">
              <span className="menu-icon">
                <BellSmallIcon />
              </span>
              <span className="menu-label">{o.label}</span>
              <button
                type="button"
                className="icon-btn"
                title="Remove reminder"
                onClick={() => onChange(reminders.filter((_, j) => j !== o.index))}
              >
                <XSmallIcon />
              </button>
            </div>
          ))}
          {c.note !== null ? <div className="label-empty">{c.note}</div> : null}
        </>
      )}
    </PickerFrame>
  );
}

export function ReminderPicker({
  reminders,
  text,
  hasDue,
  hasTime,
  allDay,
  today,
  open,
  setOpen,
  onChange,
  face,
}: PopProps & {
  reminders: ReminderDraft[];
  /** The chip's text. */
  text: string;
  /** Whether the task has a due date (relative choices need one). */
  hasDue: boolean;
  /** Whether the due has a time; without one the choices are days before, at the all-day time. */
  hasTime: boolean;
  /** The view's `all_day_time`: what an untimed due counts back from, `null` when off. */
  /** The editor view's all-day time (`null` when off or timed); `undefined` until the setting is read, while an untimed task shows no choices. */
  allDay: string | null | undefined;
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
          hasDue={hasDue}
          hasTime={hasTime}
          allDay={allDay}
          today={today}
          onChange={onChange}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
