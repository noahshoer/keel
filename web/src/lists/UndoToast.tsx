// "“Do laundry” deleted · Undo", at the bottom after a task is deleted or
// rescheduled (undoDelete.ts). It goes by itself after a few seconds.
import { useEffect, useState, useSyncExternalStore } from "react";
import { localToday } from "../clock";
import { dueLabel, timeLabel } from "../core";
import { dismissUndo, onUndoable, UNDO_MS, type Undoable, undoable, undoLast } from "./undoDelete";

/** The line under the title: what else went, or where it went to. */
function noteOf(item: Undoable): string | null {
  if (item.failed) return "Couldn’t undo. Try again.";
  if (item.kind === "rescheduled") {
    const { to } = item.postponed;
    if (to === "") return "No date";
    const day = dueLabel(to.slice(0, 10), localToday());
    return to.length > 10 ? `${day}, ${timeLabel(to.slice(11, 16))}` : day;
  }
  const subtasks = item.deleted.task_ids.length - 1;
  return subtasks > 0 ? `With ${subtasks} sub-task${subtasks === 1 ? "" : "s"}` : null;
}

export function UndoToast({ onChanged }: { onChanged: () => void }) {
  const item = useSyncExternalStore(onUndoable, undoable);
  // Pointed at with a mouse, or focused: it waits.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // The message leaving under the pointer or with the focus sends no event for it.
  useEffect(() => {
    if (item !== null) return;
    setHovered(false);
    setFocused(false);
  }, [item]);
  useEffect(() => {
    if (item === null || hovered || focused) return;
    const timer = setTimeout(dismissUndo, UNDO_MS);
    return () => clearTimeout(timer);
  }, [item, hovered, focused]);

  useEffect(() => dismissUndo, []);

  const note = item === null ? null : noteOf(item);
  // The status region is always there, so a screen reader announces what appears in it.
  return (
    <div className="undo-region" role="status">
      {item !== null ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: only holds the timer; the button does the work.
        <div
          key={
            item.kind === "deleted"
              ? item.deleted.task_ids[0]
              : `${item.postponed.task_id} ${item.postponed.to}`
          }
          className="undo-toast"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setHovered(true);
          }}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        >
          <div className="undo-text">
            <div className="undo-title">
              <span className="undo-name">{`“${item.title}”`}</span> {item.kind}
            </div>
            {note !== null ? <div className="undo-note">{note}</div> : null}
          </div>
          <button
            type="button"
            className="undo-btn"
            onClick={() => {
              void undoLast().then(onChanged);
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
