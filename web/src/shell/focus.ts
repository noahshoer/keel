// iOS raises the keyboard only for a focus made inside the user's tap, so a
// form opened by a tap renders synchronously and focuses its field in the
// same handler (not through autoFocus after a later render).
import { type RefObject, useEffect, useRef } from "react";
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

/** While `active`, Escape anywhere calls `onEscape` (the latest one given). */
export function useEscape(active: boolean, onEscape: () => void): void {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") latest.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active]);
}

/**
 * A dialog's focus: in as it opens (unless a field in it took it, as the
 * filter's does) and back to where it was when it goes, if the focus went
 * with it; so VoiceOver and a keyboard start and end in the right place. The
 * dialog needs `tabIndex={-1}`, unless `into` names what in it takes the focus
 * (a menu's first item). `back` is where the focus goes back to, when that's
 * known (a menu's ••• button: WebKit doesn't focus a button on a click).
 */
export function useDialogFocus(
  dialog: RefObject<HTMLElement | null>,
  { into, back }: { into?: string | undefined; back?: RefObject<HTMLElement | null> | undefined } = {},
): void {
  useEffect(() => {
    const before = back?.current ?? document.activeElement;
    const el = dialog.current;
    const target = (into && el?.querySelector<HTMLElement>(into)) || el;
    if (el && target && !el.contains(document.activeElement)) target.focus({ preventScroll: true });
    return () => {
      // It's on the body once the dialog has gone; anywhere else, it moved on and stays.
      const now = document.activeElement;
      const lost = now === null || now === document.body || el?.contains(now) === true;
      if (lost && before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [dialog, into, back]);
}
