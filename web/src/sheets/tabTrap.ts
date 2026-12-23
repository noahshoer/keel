// Where Tab goes in a sheet: round, never out to the page behind it.

/**
 * Where Tab (`back`: Shift+Tab) must go when it would leave the sheet, or null
 * to let the browser move on inside. `current` outside `stops` (the sheet
 * itself) goes to the first stop, or the last going back.
 */
export function nextTabStop(
  stops: HTMLElement[],
  current: Element | null,
  back: boolean,
): HTMLElement | null {
  const first = stops[0];
  const last = stops[stops.length - 1];
  if (!first || !last) return null;
  const at = current instanceof HTMLElement ? stops.indexOf(current) : -1;
  if (at < 0) return back ? last : first;
  if (back && at === 0) return last;
  if (!back && at === stops.length - 1) return first;
  return null;
}

const FOCUSABLE =
  'button, input, select, textarea, [contenteditable], [href], [tabindex]:not([tabindex="-1"])';

/** The elements Tab can reach inside `root`, in order. */
export function tabStops(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (e) =>
      !e.hasAttribute("disabled") &&
      !e.hasAttribute("hidden") &&
      !e.hasAttribute("inert") &&
      !e.closest("[hidden], [inert]") &&
      !(e instanceof HTMLInputElement && e.type === "hidden"),
  );
}
