// One field's control in the task view: the editor's own picker with the
// view's face, a row's or a dotted pill's (crates/ui/src/task_view/view.rs,
// the non-native branch of the `field` closure). Every text and class comes
// from the one `editorView` the view draws from.
import type { EditorPick, EditorValues, EditorView, Field, Label, MissingPill } from "../bindings";
import { locationPick, priorityName, readRepeat } from "../core";
import { useAllDayTime } from "../editor/allDayTime";
import { DatePicker } from "../editor/DatePicker";
import { DeadlinePicker } from "../editor/DeadlinePicker";
import { flagClass, locationItems, priorityItems } from "../editor/items";
import { LabelPicker } from "../editor/LabelPicker";
import { Menu, type MenuItem } from "../editor/Menu";
import type { Face, PopProps } from "../editor/pop";
import { ReminderPicker } from "../editor/ReminderPicker";
import { BUCKET_CLASS } from "../lists/chips";
import { CalendarSmallIcon, FlagFilledIcon, HashSmallIcon, RepeatSmallIcon } from "../shell/icons";

const rowFace = (cls: string, text: string): Face => ({
  className: cls === "" ? "tv-field-btn" : `tv-field-btn ${cls}`,
  text,
  icon: true,
});

const pillFace = (m: MissingPill): Face => ({ className: "tv-pill", text: m.label, icon: false });

export function FieldControl({
  field,
  missing,
  values: v,
  view,
  labels,
  today,
  open,
  setOpen,
  onPick,
  onToggle,
  onLabelsChanged,
  onOpenDescription,
  streak,
}: PopProps & {
  /** A set field's row, or the repeat's own row (`missing` is null), or… */
  field: Field | "Repeat" | null;
  /** …a missing one's pill (`field` is null). */
  missing: MissingPill | null;
  values: EditorValues;
  view: EditorView;
  labels: Label[];
  today: string;
  onPick: (p: EditorPick) => void;
  onToggle: (name: string) => void;
  /** After a label was created from the labels menu. */
  onLabelsChanged: () => void;
  /** "+ Description": opens an empty description row. */
  onOpenDescription: () => void;
  /** The task's streak: the Repeat menu's switch and the "+ Streak" pill. */
  streak: { on: boolean; onToggle: () => void };
}) {
  // The view's all-day time once the setting is read (`undefined` until then).
  const allDayRead = useAllDayTime() !== undefined;
  const which =
    field === "Repeat" ? null : (field ?? (missing?.missing.kind === "Field" ? missing.missing.field : null));
  const face = (cls: string, text: string) => (missing !== null ? pillFace(missing) : rowFace(cls, text));
  const pop = { open, setOpen };
  const repeatItems: MenuItem[] = view.repeat_options.map(([value, label]) => ({ value, label }));
  const typed = {
    read: (text: string) => readRepeat(text, v.date, today),
    onSubmit: (text: string) => onPick({ type: "repeatText", text }),
    current: view.repeat_days,
    streak,
    today,
  };
  const repeat = (f: Face) => (
    <Menu
      id="repeat"
      title="Repeat"
      icon={<RepeatSmallIcon />}
      text={view.repeat_chip_text}
      items={repeatItems}
      selected={view.repeat_selected}
      {...pop}
      face={f}
      onSelect={(value) => onPick({ type: "repeat", value })}
      typed={typed}
    />
  );

  if (field === "Repeat") return repeat(rowFace("tv-c-repeat", view.repeat_chip_text));
  if (missing?.missing.kind === "Repeat") return repeat(pillFace(missing));
  if (missing?.missing.kind === "Streak")
    return (
      <button type="button" className="tv-pill" onClick={streak.onToggle}>
        {missing.label}
      </button>
    );
  switch (which) {
    case "Description":
      // A set description is typed in place (the view's row); only its pill gets here.
      return missing !== null ? (
        <button type="button" className="tv-pill" onClick={onOpenDescription}>
          {missing.label}
        </button>
      ) : null;
    case "Date": {
      const [text, bucket] = view.date_chip;
      return (
        <DatePicker
          date={v.date}
          time={v.time}
          text={text}
          bucket={bucket}
          repeats={view.repeat_days}
          repeat={{
            items: repeatItems,
            selected: view.repeat_selected,
            text: repeatItems.find((i) => i.value === view.repeat_selected)?.label ?? view.repeat_chip_text,
            onSelect: (value) => onPick({ type: "repeat", value }),
            typed,
          }}
          today={today}
          {...pop}
          face={face(`due-chip ${bucket !== null ? BUCKET_CLASS[bucket] : ""}`.trim(), text)}
          icon={<CalendarSmallIcon />}
          onChange={(date, time) => onPick({ type: "date", date, time })}
        />
      );
    }
    case "Deadline":
      return (
        <DeadlinePicker
          deadline={v.deadline}
          text={view.deadline_text}
          urgent={view.deadline_urgent}
          today={today}
          {...pop}
          face={face(
            view.deadline_urgent === true ? "deadline-chip urgent" : "deadline-chip set",
            `Deadline ${view.deadline_text}`,
          )}
          onChange={(date) => onPick({ type: "deadline", date })}
        />
      );
    case "Priority":
      return (
        <Menu
          id="priority"
          title="Priority"
          icon={<FlagFilledIcon />}
          iconClass={flagClass(v.priority)}
          text=""
          items={priorityItems()}
          selected={v.priority}
          {...pop}
          face={face(
            ["1", "2", "3"].includes(v.priority) ? `tv-c-p${v.priority}` : "",
            priorityName(Number(v.priority)),
          )}
          onSelect={(value) => onPick({ type: "priority", value })}
        />
      );
    case "Labels":
      return (
        <LabelPicker
          labels={labels}
          selected={v.labels}
          text=""
          {...pop}
          face={face("", v.labels.join(", "))}
          onToggle={onToggle}
          onChanged={onLabelsChanged}
        />
      );
    case "Reminders":
      return (
        <ReminderPicker
          reminders={v.reminders}
          text=""
          hasDue={view.has_due}
          hasTime={view.has_time}
          allDay={allDayRead ? view.all_day_time : undefined}
          today={today}
          {...pop}
          face={face("tv-c-reminder", view.reminders_text)}
          onChange={(drafts) => onPick({ type: "reminders", drafts })}
        />
      );
    case "Location":
      return (
        <Menu
          id="location"
          title="Project / section"
          icon={<HashSmallIcon />}
          text=""
          items={locationItems(view.locations)}
          selected={view.location}
          {...pop}
          face={face("tv-c-project", view.location_text)}
          onSelect={(value) => onPick(locationPick(value))}
        />
      );
    case null:
      return null;
  }
}
