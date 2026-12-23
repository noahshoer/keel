// While the task card is open on touch, a drag on the dim layer or the card
// doesn't scroll the page behind. Swift holds the app's own page
// (`pageHold.ts`); a page with no Swift under it (a browser) scrolls for
// anything that doesn't take the drag itself.

const FIELD = "input, textarea, [contenteditable]";

/** Whether something from `target` up scrolls by itself: a long picker, the row of pills. */
function scrollsItself(target: Element): boolean {
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el);
    const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
    if (scrolls(overflowY) && el.scrollHeight > el.clientHeight) return true;
    if (scrolls(overflowX) && el.scrollWidth > el.clientWidth) return true;
  }
  return false;
}

/**
 * Stops drags that nothing under the finger scrolls for; returns the function
 * that lets go. A field keeps its drags: they move the cursor.
 */
export function holdTouches(): () => void {
  const onMove = (e: TouchEvent) => {
    if (!e.cancelable || !(e.target instanceof Element)) return;
    if (e.target.closest(FIELD) === null && !scrollsItself(e.target)) e.preventDefault();
  };
  document.addEventListener("touchmove", onMove, { passive: false });
  return () => document.removeEventListener("touchmove", onMove);
}
