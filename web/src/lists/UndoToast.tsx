// "“Do laundry” deleted · Undo", at the bottom after a task is deleted
// (undoDelete.ts). It goes by itself after a few seconds.
import { useEffect, useState, useSyncExternalStore } from "react";
import { dismissUndo, onUndoable, UNDO_MS, undoable, undoDelete } from "./undoDelete";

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

  const subtasks = item === null ? 0 : item.deleted.task_ids.length - 1;
  // The status region is always there, so a screen reader announces what appears in it.
  return (
    <div className="undo-region" role="status">
      {item !== null ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: only holds the timer; the button does the work.
        <div
          key={item.deleted.task_ids[0]}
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
              <span className="undo-name">{`“${item.title}”`}</span> deleted
            </div>
            {item.failed ? (
              <div className="undo-note">Couldn’t undo. Try again.</div>
            ) : subtasks > 0 ? (
              <div className="undo-note">{`With ${subtasks} sub-task${subtasks === 1 ? "" : "s"}`}</div>
            ) : null}
          </div>
          <button
            type="button"
            className="undo-btn"
            onClick={() => {
              void undoDelete().then(onChanged);
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
    </div>
  );
}
