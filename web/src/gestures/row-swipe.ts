// Swiping a task's row (touch): right completes the task, left postpones it.
// The row follows the finger (pan.ts) over what letting go will do, which turns
// solid once it's far enough (`rowArmed`). Let go there and the task is sent
// `ROW_SWIPED`; short of it, or flicked back, nothing happens. Either way the
// row springs back, so a completed one fills and switches off in its place, as
// from a tap on its circle. Which touches are a row's is `touchContext`'s
// `onRow`; the page's own swipes (Back, Search) leave those alone.
import { prefersReducedMotion } from "../shell/device";
import { haptic } from "../shell/haptics";
import { installPan, type Pan } from "./pan";
import { EASE, rowArmed, rowCommits } from "./sheet-rules";

export type RowAction = "complete" | "postpone";

/** Sent to a task as its row starts to move (detail: the action to show behind it) and once it's back (null). */
export const ROW_SWIPE = "keel-row-swipe";
/** Sent to a task when its row is let go far enough across (detail: the action to do). */
export const ROW_SWIPED = "keel-row-swiped";

/** How long the row takes to spring back. */
export const BACK_MS = 260;

/** Installs the listeners on `doc`; returns a function that removes them. */
export function installRowSwipe(doc: Document): () => void {
  // The rows springing back, each with its timer.
  const settling = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  const send = (task: HTMLElement, name: string, detail: RowAction | null) =>
    task.dispatchEvent(new CustomEvent(name, { detail }));

  const settled = (task: HTMLElement, row: HTMLElement) => {
    clearTimeout(settling.get(task));
    settling.delete(task);
    row.style.transform = "";
    row.style.transition = "";
    task.style.removeProperty("--swipe-h");
    delete task.dataset["swiping"];
    delete task.dataset["armed"];
    send(task, ROW_SWIPE, null);
  };

  const pan = (dir: 1 | -1, action: RowAction) =>
    installPan(doc, (ctx, ev): Pan | null => {
      if (!ctx.onRow || !(ev.target instanceof Element)) return null;
      const row = ev.target.closest<HTMLElement>(".task-row");
      const task = row?.closest<HTMLElement>(".task");
      if (!row || !task) return null;
      const range = row.offsetWidth || ctx.width;
      return {
        dir,
        range,
        commits: (progress, speed) => rowCommits(progress * range, speed),
        onStart: () => {
          // Taken again while it was still springing back.
          if (settling.has(task)) settled(task, row);
          task.style.setProperty("--swipe-h", `${row.offsetHeight}px`);
          task.dataset["swiping"] = "";
          send(task, ROW_SWIPE, action);
        },
        onMove: (progress) => {
          const px = progress * range;
          row.style.transform = `translateX(${Math.round(px) * dir}px)`;
          const armed = rowArmed(px);
          if (armed === (task.dataset["armed"] !== undefined)) return;
          if (armed) {
            task.dataset["armed"] = "";
            haptic("complete");
          } else delete task.dataset["armed"];
        },
        onEnd: (commit) => {
          if (!commit) delete task.dataset["armed"];
          if (prefersReducedMotion(doc.defaultView)) settled(task, row);
          else {
            row.style.transition = `transform ${BACK_MS}ms ${EASE}`;
            row.style.transform = "translateX(0px)";
            settling.set(
              task,
              setTimeout(() => settled(task, row), BACK_MS),
            );
          }
          if (commit) send(task, ROW_SWIPED, action);
        },
      };
    });

  const right = pan(1, "complete");
  const left = pan(-1, "postpone");
  return () => {
    right();
    left();
    for (const timer of settling.values()) clearTimeout(timer);
    settling.clear();
  };
}
