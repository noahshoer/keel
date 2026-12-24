// Swiping a task's row (touch): right completes the task, left postpones it.
// The row follows the finger (pan.ts) over what letting go will do, which turns
// solid once it's far enough (`rowArmed`); past that it resists, up to a limit (`rowReach`). Let go there and the task is sent
// `ROW_SWIPED`: to complete, the row slides on off the card at the finger's
// speed and stays off (`swipeBack` returns one that isn't leaving the list); to
// postpone, it springs back as what comes next opens. Short of it, or flicked
// back, it springs back and nothing happens. Which touches are a row's is
// `touchContext`'s `onRow`; the page's own swipes (Back, Search) leave those alone.
import { prefersReducedMotion } from "../shell/device";
import { haptic } from "../shell/haptics";
import { installPan, type Pan } from "./pan";
import { AWAY_EASE, awayMs, EASE, rowArmed, rowCommits, rowReach } from "./sheet-rules";

export type RowAction = "complete" | "postpone";
/** `awayMs`: how long the row takes to slide off; 0 when it doesn't (postponing, reduced motion). */
export type RowSwiped = { action: RowAction; awayMs: number };

/** Sent to a task as its row starts to move (detail: the action to show behind it) and once it's back (null). */
export const ROW_SWIPE = "keel-row-swipe";
/** Sent to a task when its row is let go far enough across (detail: `RowSwiped`). */
export const ROW_SWIPED = "keel-row-swiped";

/** How long the row takes to spring back. */
export const BACK_MS = 300;

// The tasks whose rows are springing back, each with its timer.
const settling = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
const rowOf = (task: HTMLElement) => task.querySelector<HTMLElement>(":scope > .task-row");

/** Puts a task's row in its place, with nothing left of the swipe. */
function settle(task: HTMLElement): void {
  clearTimeout(settling.get(task));
  settling.delete(task);
  const row = rowOf(task);
  if (row) {
    row.style.transform = "";
    row.style.transition = "";
  }
  task.style.removeProperty("--swipe-h");
  delete task.dataset["swiping"];
  delete task.dataset["armed"];
  task.dispatchEvent(new CustomEvent(ROW_SWIPE, { detail: null }));
}

/** Slides a swiped row back into its place from wherever it is. */
export function swipeBack(task: HTMLElement): void {
  const row = rowOf(task);
  if (!row || prefersReducedMotion(task.ownerDocument.defaultView)) {
    settle(task);
    return;
  }
  row.style.transition = `transform ${BACK_MS}ms ${EASE}`;
  row.style.transform = "translateX(0px)";
  clearTimeout(settling.get(task));
  settling.set(
    task,
    setTimeout(() => settle(task), BACK_MS),
  );
}

/** Installs the listeners on `doc`; returns a function that removes them. */
export function installRowSwipe(doc: Document): () => void {
  const pan = (dir: 1 | -1, action: RowAction) =>
    installPan(doc, (ctx, ev): Pan | null => {
      if (!ctx.onRow || !(ev.target instanceof Element)) return null;
      const row = ev.target.closest<HTMLElement>(".task-row");
      const task = row?.closest<HTMLElement>(".task");
      if (!row || !task) return null;
      const range = row.offsetWidth || ctx.width;
      const swiped = (ms: number) =>
        task.dispatchEvent(new CustomEvent<RowSwiped>(ROW_SWIPED, { detail: { action, awayMs: ms } }));
      return {
        dir,
        range,
        commits: (progress, speed) => rowCommits(progress * range, speed),
        onStart: () => {
          // Taken again while it was still springing back.
          if (settling.has(task)) settle(task);
          task.style.setProperty("--swipe-h", `${row.offsetHeight}px`);
          task.dataset["swiping"] = "";
          task.dispatchEvent(new CustomEvent(ROW_SWIPE, { detail: action }));
        },
        onMove: (progress) => {
          const px = progress * range;
          // Not rounded: whole pixels make a slow drag step on a 3x screen.
          row.style.transform = `translateX(${rowReach(px) * dir}px)`;
          const armed = rowArmed(px);
          if (armed === (task.dataset["armed"] !== undefined)) return;
          if (armed) {
            task.dataset["armed"] = "";
            haptic("complete");
          } else delete task.dataset["armed"];
        },
        onEnd: (commit, progress, speed) => {
          if (commit && action === "complete" && !prefersReducedMotion(doc.defaultView)) {
            const ms = awayMs(range - rowReach(progress * range), speed);
            row.style.transition = `transform ${ms}ms ${AWAY_EASE}`;
            row.style.transform = `translateX(${range}px)`;
            swiped(ms);
            return;
          }
          if (!commit) delete task.dataset["armed"];
          swipeBack(task);
          if (commit) swiped(0);
        },
      };
    });

  const right = pan(1, "complete");
  const left = pan(-1, "postpone");
  return () => {
    right();
    left();
  };
}
