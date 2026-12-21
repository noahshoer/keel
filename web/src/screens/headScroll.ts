// What the view header does as the list scrolls, the way iOS's large titles do.
// On the phone the page's large title is the first thing in the list, so it
// scrolls with the list itself: iOS moves both together, frame for frame, off the
// page's main thread. The header above it is just the top bar. Once the large
// title has gone under that bar, a small title fades in at the bar's middle; once
// the list starts going under the bar, a fade comes on below it. Both are states
// (`data-title-under`, `data-list-under`) whose changes CSS animates, so nothing
// here runs per frame. Two tries at drawing a shrinking title from script (a
// spring, then predicting the scroll) both trailed the list: the page hears of
// the scroll late and in whole points (docs/superpowers/plans/2026-12-21-apple-title-scroll.md).
// Elsewhere the large title isn't drawn and the header holds its own title, so
// only the fade changes.

/**
 * Whether the large title, `height` tall at the top of the list, has gone under the
 * top bar at `scrollTop`. Never with no large title drawn, nor while the list
 * bounces past its top.
 */
export function titleUnder(scrollTop: number, height: number): boolean {
  return height > 0 && scrollTop >= height;
}

/** Whether the list has started going under the top bar: from the second pixel, as a short list rests on its one pixel of bounce room. */
export function listUnder(scrollTop: number): boolean {
  return scrollTop > 1;
}

/** Keeps `data-title-under` and `data-list-under` on `target` current; returns the function that stops. */
export function attachHeadScroll(scroller: HTMLElement, target: HTMLElement): () => void {
  // Measured once and when the text size or the window changes, not on each scroll, which would force a layout.
  let height = 0;
  const measure = () => {
    height = scroller.querySelector<HTMLElement>(".large-title")?.offsetHeight ?? 0;
  };
  const draw = () => {
    const top = scroller.scrollTop;
    const title = String(titleUnder(top, height));
    const list = String(listUnder(top));
    // Only on a change, so a scroll that changes nothing restyles nothing.
    if (target.getAttribute("data-title-under") !== title) target.setAttribute("data-title-under", title);
    if (target.getAttribute("data-list-under") !== list) target.setAttribute("data-list-under", list);
  };
  const resized = () => {
    measure();
    draw();
  };
  resized();
  scroller.addEventListener("scroll", draw, { passive: true });
  window.addEventListener("keel:text-size", resized);
  window.addEventListener("resize", resized);
  return () => {
    scroller.removeEventListener("scroll", draw);
    window.removeEventListener("keel:text-size", resized);
    window.removeEventListener("resize", resized);
  };
}
