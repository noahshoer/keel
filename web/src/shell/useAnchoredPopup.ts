// What a popup of a row needs from the page: its place against the row (again
// on a resize), and closing on a click or touch outside it, Escape, or any scroll. With
// `swallowOutside` (menus) that tap only dismisses and doesn't reach what's underneath.
import { type RefObject, useEffect, useLayoutEffect } from "react";
import { useLayer } from "./layers";
import { placeRowMenu } from "./placeRowMenu";

export function useAnchoredPopup({
  anchor,
  popup,
  toggle,
  close,
  layoutKey,
  closeOnScroll = true,
  swallowOutside = false,
}: {
  /** What it opens against. */
  anchor: RefObject<HTMLElement | null>;
  popup: RefObject<HTMLElement | null>;
  /** The button that opens it, which closes it by itself. */
  toggle?: RefObject<HTMLElement | null> | undefined;
  /** Must keep its identity, or the listeners are put on again each render. */
  close: () => void;
  /** Placed again when this changes (the popup's size does). */
  layoutKey?: unknown;
  /** Whether any scroll closes it (the default). A popup whose content re-flows the page turns it off. */
  closeOnScroll?: boolean;
  /**
   * Whether the tap outside only dismisses (a menu, as on iOS) or also reaches what is
   * underneath (a question the next tap answers, a picker). Off by default.
   */
  swallowOutside?: boolean;
}) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: `layoutKey` is the trigger, not an input.
  useLayoutEffect(() => {
    const place = () => {
      const at = anchor.current;
      const pop = popup.current;
      if (!at || !pop) return;
      const vh = window.visualViewport?.height ?? innerHeight;
      const spot = placeRowMenu(at.getBoundingClientRect(), pop.getBoundingClientRect(), innerWidth, vh);
      Object.assign(pop.style, {
        position: "fixed",
        right: "auto",
        top: `${spot.top}px`,
        left: `${spot.left}px`,
      });
    };
    place();
    // A resize or rotation moves what it hangs from: it follows. (The iOS keyboard
    // changes visualViewport, not the window, so it doesn't move popups.)
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor, popup, layoutKey]);

  useLayer(true, close);

  useEffect(() => {
    const me = {};
    popups.push(me);
    const outside = (e: Event) => {
      const t = e.target;
      if (!(t instanceof Node) || popup.current?.contains(t) || toggle?.current?.contains(t)) return;
      close();
      // Only the top popup swallows: the first tap outside a menu dismisses it and
      // nothing else, as on iOS. (A popup under another one just closes.)
      if (!swallowOutside || popups[popups.length - 1] !== me) return;
      if (e.type === "touchstart") swallowNextClick();
      else {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    // A touch, not just a click: a scroll or a swipe that closes the drawer sends no click.
    document.addEventListener("click", outside, true);
    document.addEventListener("contextmenu", outside, true);
    document.addEventListener("touchstart", outside, { capture: true, passive: true });
    // Any scroll of the page closes it, but not its own: a tall menu (the largest text size) scrolls inside.
    const scrolled = (e: Event) => {
      if (e.target instanceof Node && popup.current?.contains(e.target)) return;
      close();
    };
    if (closeOnScroll) window.addEventListener("scroll", scrolled, true);
    return () => {
      popups.splice(popups.indexOf(me), 1);
      document.removeEventListener("click", outside, true);
      document.removeEventListener("contextmenu", outside, true);
      document.removeEventListener("touchstart", outside, { capture: true });
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [popup, toggle, close, closeOnScroll, swallowOutside]);
}

/** The open popups, oldest first. */
const popups: object[] = [];

/**
 * A touch outside closes the popup at touchstart, before the click it will send, which would
 * then act on what's underneath. This takes that one click (not if the touch becomes a scroll,
 * which sends none, and not after a moment, in case it never comes).
 */
function swallowNextClick() {
  const off = () => {
    document.removeEventListener("click", eat, true);
    document.removeEventListener("touchmove", off, true);
    clearTimeout(timer);
  };
  const eat = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    off();
  };
  const timer = setTimeout(off, 700);
  document.addEventListener("click", eat, true);
  document.addEventListener("touchmove", off, { capture: true, passive: true });
}
