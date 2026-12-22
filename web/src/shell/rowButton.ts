// A row that opens something (a page, a task) as a button for the keyboard and
// screen readers. The rows stay divs: they hold blocks, and app.css, the long
// press and the drag all find them by class.
import type { KeyboardEvent, MouseEventHandler } from "react";
import { type ClosedBy, closedBy } from "./focus";

export interface RowButton {
  role: "button";
  tabIndex: 0;
  onClick: MouseEventHandler<HTMLElement>;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
}

/** What to spread on the row: Tab reaches it, and a click, Enter or Space calls `open` with which it was. */
export function rowButton(open: (by: ClosedBy, row: HTMLElement) => void): RowButton {
  return {
    role: "button",
    tabIndex: 0,
    onClick: (e) => open(closedBy(e), e.currentTarget),
    onKeyDown: (e) => {
      // A key inside the row (its menu, which React bubbles here from a portal too) isn't the row's.
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      // Space would also scroll the list.
      e.preventDefault();
      if (!e.repeat) open("key", e.currentTarget);
    },
  };
}
