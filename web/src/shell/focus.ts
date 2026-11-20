// iOS raises the keyboard only for a focus made inside the user's tap, so a
// form opened by a tap renders synchronously and focuses its field in the
// same handler (not through autoFocus after a later render).
import type { RefObject } from "react";
import { flushSync } from "react-dom";

export function openAndFocus(open: () => void, field: RefObject<{ focus(): void } | null>): void {
  flushSync(open);
  field.current?.focus();
}

/**
 * Closes a form and hands the focus back to the control that opened it (for
 * Escape and saving; a click elsewhere leaves the focus where it went). The
 * same steps as opening: render the close now, then focus.
 */
export const closeAndFocus = openAndFocus;
