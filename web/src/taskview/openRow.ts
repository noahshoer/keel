// A list row that opens its task: from the keyboard the view takes the focus,
// and gives it back to the row when it closes (viewFocus.ts).
import type { Id } from "../bindings";
import { type RowButton, rowButton } from "../shell/rowButton";
import type { TaskNav } from "./nav-context";

/** What to spread on a list row that opens task `id`. */
export const openRow = (nav: TaskNav, id: Id): RowButton =>
  rowButton((by, row) => nav.open(id, by === "key" ? row : null));
