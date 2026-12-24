// What shows behind a task's row as it's swiped aside: what letting go will do.
// It keeps its own state, so a swipe starts without drawing the whole row again
// (that held up the card's first frames on the phone).
import { type RefObject, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { ROW_SWIPE, type RowAction } from "../gestures/row-swipe";
import { CompleteIcon, PostponeIcon } from "../shell/icons";

export function SwipeUnder({ task }: { task: RefObject<HTMLElement | null> }) {
  const [action, setAction] = useState<RowAction | null>(null);
  useEffect(() => {
    const el = task.current;
    if (!el) return;
    // Drawn before the row moves off it.
    const swiping = (e: Event) => flushSync(() => setAction((e as CustomEvent<RowAction | null>).detail));
    el.addEventListener(ROW_SWIPE, swiping);
    return () => el.removeEventListener(ROW_SWIPE, swiping);
  }, [task]);
  if (action === null) return null;
  return (
    <div className={`swipe-under ${action}`} aria-hidden="true">
      {action === "complete" ? <CompleteIcon /> : <PostponeIcon />}
      <span>{action === "complete" ? "Complete" : "Postpone"}</span>
    </div>
  );
}
