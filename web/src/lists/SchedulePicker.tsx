// A task row's Schedule (a swipe left, or its long-press menu): the task view's
// Date picker, with Next occurrence for a repeating task. A sheet on the phone;
// on a wide window it hangs from the row. The picks are saved together as it
// closes, not one by one: a saved date can move the row, and this with it.

import { type RefObject, useRef, useState } from "react";
import type { EditorPick, EditorValues, Task } from "../bindings";
import { applyPick, editorView, nextOccurrence, readRepeat, repeatText, valuesFromTask } from "../core";
import { repeatChoice } from "../editor/items";
import { Scheduler } from "../editor/Scheduler";
import { PickerHost } from "../sheets/pickerHost";
import { useWideLayout } from "../shell/platform";
import { sameValues } from "../taskview/view-rules";

export function SchedulePicker({
  anchor,
  task,
  today,
  onSave,
  close,
}: {
  /** The task's row. */
  anchor: RefObject<HTMLElement | null>;
  task: Task;
  today: string;
  /** Called as it closes, when something was picked. */
  onSave: (before: EditorValues, after: EditorValues) => void;
  close: () => void;
}) {
  const wide = useWideLayout();
  const [before] = useState(() => valuesFromTask(task));
  const [values, setValues] = useState(before);
  // A pick that ends the picker closes it in the same tick.
  const latest = useRef(values);
  const pick = (p: EditorPick) => {
    latest.current = applyPick(latest.current, p, false, [], [], today);
    setValues(latest.current);
  };
  const done = () => {
    close();
    if (!sameValues(before, latest.current)) onSave(before, latest.current);
  };
  const rule = task.due?.recurrence ?? null;
  const view = editorView(
    values,
    true,
    rule === null ? null : repeatText(rule),
    rule,
    [],
    [],
    [],
    today,
    null,
  );
  const typed = {
    read: (text: string) => readRepeat(text, values.date, today),
    onSubmit: (text: string) => pick({ type: "repeatText", text }),
    current: view.repeat_days,
    today,
  };
  return (
    // Keeps a click in the portal from reaching the row.
    // biome-ignore lint/a11y/useKeyWithClickEvents: only stops the click's bubbling.
    // biome-ignore lint/a11y/noStaticElementInteractions: same.
    <div onClick={(e) => e.stopPropagation()}>
      <PickerHost.Provider value={wide ? { anchor } : true}>
        <Scheduler
          selected={values.date === "" ? null : values.date}
          time={values.time === "" ? null : values.time}
          repeats={view.repeat_days}
          repeat={repeatChoice(view, pick, typed)}
          next={nextOccurrence(task, today)}
          today={today}
          onPick={(date, time) => pick({ type: "date", date: date ?? "", time })}
          close={done}
        />
      </PickerHost.Provider>
    </div>
  );
}
