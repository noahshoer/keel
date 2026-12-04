// How a filter, sort or picker sheet closes on the phone (sheets/Sheet.tsx):
// - `close` (Done, the scrim, Escape) slides it down and fades the scrim, then
//   calls `onClose`, once however many ways are tried;
// - a swipe down follows the finger (gestures/pan.ts on the y axis, so the
//   release rules are the drawer's `panCommits`: past halfway or a flick) and
//   carries on off the screen, or springs back.
// A swipe that starts in content scrolled down scrolls it, and one in a
// focused field, on a wheel (`data-pan-own`) or on a row that scrolls sideways is the field's, the wheel's or the row's. Reduce Motion: no slide, the sheet goes at
// once and a short swipe snaps back. Nothing swipes at 900 px and up.
import { installPan } from "../gestures/pan";
import { FIELD } from "../gestures/sheet";
import { EASE, SETTLE_S, SHEET_MAX } from "../gestures/sheet-rules";
import { makeTimers } from "../gestures/timers";
import { prefersReducedMotion } from "../shell/device";

export type SheetClose = {
  /** Slides the sheet off, then `onClose`. A second call does nothing. */
  close: () => void;
  uninstall: () => void;
};

/** What handles its own drags under the finger (the Scheduler's month / year wheels, the time wheel). */
const OWN_PAN = "[data-pan-own]";

/** Whether anything from `target` up to `sheet` is scrolled down (a swipe there scrolls it back). */
function scrolledAbove(target: Element, sheet: HTMLElement): boolean {
  for (let e: Element | null = target; e && e !== sheet.parentElement; e = e.parentElement) {
    if (e.scrollTop > 0) return true;
  }
  return false;
}

/** Whether anything from `target` up to `sheet` scrolls sideways (the filter sheet's chip row): a drag there is its. */
function scrollsSideways(target: Element, sheet: HTMLElement, win: Window): boolean {
  for (let e: Element | null = target; e && e !== sheet.parentElement; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth) continue;
    const x = win.getComputedStyle(e).overflowX;
    if (x === "auto" || x === "scroll") return true;
  }
  return false;
}

export function installSheetClose(
  doc: Document,
  sheet: HTMLElement,
  scrim: () => HTMLElement | null,
  onClose: () => void,
): SheetClose {
  const win = doc.defaultView ?? window;
  const { later, clear } = makeTimers();
  const reduced = () => prefersReducedMotion(win);
  let closing = false;
  // A close that has started and not yet called `onClose`.
  let pending = false;
  const finish = () => {
    if (!pending) return;
    pending = false;
    onClose();
  };

  // `y`: px below where it rests, out of the sheet's height `h` (the scrim fades with it);
  // `s`: seconds to get there (0 follows the finger).
  const place = (y: number | "off", s: number, h = 0) => {
    const t = `${s}s ${EASE}`;
    sheet.style.transition = s > 0 ? `transform ${t}` : "none";
    sheet.style.transform = y === "off" ? "translateY(100%)" : `translateY(${y}px)`;
    const sc = scrim();
    if (sc) {
      sc.style.transition = s > 0 ? `opacity ${t}` : "none";
      sc.style.opacity = y === "off" ? "0" : String(h > 0 ? Math.max(0, 1 - y / h) : 1);
    }
  };

  const close = () => {
    if (closing) return;
    closing = true;
    // Nothing in it takes another tap or key while it goes (a second pick during the slide).
    sheet.setAttribute("inert", "");
    pending = true;
    if (reduced()) {
      finish();
      return;
    }
    place("off", SETTLE_S);
    later(finish, SETTLE_S * 1000);
  };

  const off = installPan(doc, (ctx, ev) => {
    const t = ev.target;
    if (closing || ctx.width >= SHEET_MAX || !(t instanceof Element) || !sheet.contains(t)) return null;
    const field = t.closest(FIELD);
    if (field?.contains(doc.activeElement)) return null;
    if (t.closest(OWN_PAN)) return null;
    if (scrolledAbove(t, sheet) || scrollsSideways(t, sheet, win)) return null;
    const range = sheet.offsetHeight;
    return {
      axis: "y",
      dir: 1,
      range,
      holdPending: true,
      onStart: () => {
        place(0, 0);
      },
      onMove: (p) => place(Math.round(p * range), 0, range),
      // Carried on from where the finger let go (under Reduce Motion it just goes).
      onEnd: (commit) => (commit ? close() : place(0, reduced() ? 0 : SETTLE_S)),
    };
  });

  return {
    close,
    uninstall: () => {
      off();
      clear();
      // Taken away mid-slide (a pick turned its "+ Field" pill into a row, remounting it): it still closes.
      finish();
    },
  };
}
