// Where the focus goes as the task view opens, moves between tasks and closes,
// for the keyboard. A task opened by a click or tap leaves it where it is.
import { type RefObject, useEffect, useRef } from "react";
import type { Id } from "../bindings";
import type { OpenedFrom } from "./nav-context";

const ROW = '[role="button"]';

/** Focuses `el`; false when it isn't on the page any more. */
function focusOn(el: HTMLElement | null | undefined): boolean {
  if (!el?.isConnected) return false;
  el.focus({ preventScroll: true });
  return true;
}

/** A task's row under `root` (a list row or a sub-task row). */
const rowOf = (root: ParentNode, id: Id): HTMLElement | null =>
  root.querySelector<HTMLElement>(`[data-menu-id="${CSS.escape(id)}"] ${ROW}`);

/** Nothing has the focus: what had it went away. */
const focusLost = () => document.activeElement === null || document.activeElement === document.body;

/**
 * - Opened from a row by a key: the focus goes into the sheet, and back to the row when it closes
 *   (the task's row now, if an edit moved it to another part of the list).
 * - A sub-task opened from a focused row: into its view, since the one under it is hidden. Going
 *   back returns it to the sub-task's row.
 */
export function useViewFocus(
  sheet: RefObject<HTMLElement | null>,
  stack: readonly Id[],
  openedFrom: OpenedFrom | null,
): void {
  useEffect(() => {
    if (openedFrom === null) return;
    const el = sheet.current;
    if (el && !el.contains(document.activeElement)) focusOn(el);
  }, [sheet, openedFrom]);

  // At the close only: opening another task from the list keeps the sheet.
  const from = useRef(openedFrom);
  from.current = openedFrom;
  useEffect(
    () => () => {
      const opened = from.current;
      if (opened === null || !focusLost()) return;
      if (!focusOn(opened.row)) focusOn(rowOf(document, opened.id));
    },
    [],
  );

  const before = useRef(stack);
  useEffect(() => {
    const was = before.current;
    before.current = stack;
    const el = sheet.current;
    const left = was.at(-1);
    if (from.current === null || !el || left === undefined || left === stack.at(-1)) return;
    if (document.activeElement?.closest(".tv-under")) focusOn(el);
    else if (stack.length < was.length && (focusLost() || document.activeElement === el))
      if (!focusOn(rowOf(el, left))) focusOn(el);
  }, [sheet, stack]);
}
