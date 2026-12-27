// Where an open picker sits: next to its chip, inside the viewport. Below
// the chip, flipped above when there's no room, shifted left at the right
// edge. Fixed positioning, so scrolling containers never clip it (the
// Dioxus `PLACE_JS` in crates/ui/src/pickers.rs).
import { type RefObject, useLayoutEffect } from "react";
import { isTouch } from "../shell/device";
import { layoutRect } from "./glide";
import { keyboardUp, MIN_TEXT, placeAboveCard, textRoomUnderPicker } from "./keyboardAnchor";

export type Rect = { top: number; bottom: number; left: number; width: number; height: number };

const MARGIN = 8;
const GAP = 6;

/** Which edge of its chip a popover lines up with: the left, or the right (a ••• at the right). */
export type Align = "start" | "end";

/** `bottom`: what the home indicator takes from the bottom of the viewport (`--safe-bottom`). */
export function placePopover(
  chip: Rect,
  pop: Rect,
  vw: number,
  viewH: number,
  bottom = 0,
  align: Align = "start",
): { top: number; left: number } {
  const vh = viewH - bottom;
  let top = chip.bottom + GAP;
  if (top + pop.height > vh - MARGIN && chip.top - GAP - pop.height >= MARGIN)
    top = chip.top - GAP - pop.height;
  top = Math.max(MARGIN, Math.min(top, vh - MARGIN - pop.height));
  const edge = align === "end" ? chip.left + chip.width - pop.width : chip.left;
  const left = Math.max(MARGIN, Math.min(edge, vw - MARGIN - pop.width));
  return { top, left };
}

/** A safe-area inset that app.css keeps on the root (`--safe-top`, `--safe-bottom`), 0 when unset. */
function safeInset(name: "--safe-top" | "--safe-bottom"): number {
  const v = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isNaN(v) ? 0 : v;
}

/** The top of what's visible, below the status bar, from the visible top. */
function visibleTop(): number {
  return safeInset("--safe-top") + MARGIN;
}

/** Its laid-out size: its rect is drawn smaller while its entrance scales it up. */
function laidOutSize(pop: HTMLElement): Rect {
  const { offsetWidth: width, offsetHeight: height } = pop;
  return { top: 0, left: 0, width, height, bottom: height };
}

/**
 * The inline `max-height` for `room`, never past the picker's own limit in
 * app.css: it was measured and placed at that height. Read it with no inline
 * `max-height` set.
 */
function heightLimit(pop: HTMLElement, room: number): string {
  const own = Number.parseFloat(getComputedStyle(pop).maxHeight);
  return `${Number.isNaN(own) ? room : Math.min(own, room)}px`;
}

/** The title's line and the description's first, whole, at the text size in use. */
function leastText(text: Element): number {
  const title = text.querySelector(".title-input");
  const desc = text.querySelector(".desc");
  if (!title || !desc) return MIN_TEXT;
  const d = getComputedStyle(desc);
  const lines = [getComputedStyle(title).lineHeight, d.paddingTop, d.lineHeight].map(Number.parseFloat);
  const sum = lines.reduce((a, b) => a + b, 0);
  return Number.isNaN(sum) ? MIN_TEXT : Math.ceil(sum);
}

/** Shrinks the card's text as far as the open picker needs. Set only on a change: observers watch the card. */
function fitText(card: HTMLElement, picker: number, minTop: number): void {
  const text = card.querySelector(".editor-text");
  if (!text) return;
  const box = layoutRect(card);
  const chrome = box.height - text.clientHeight;
  const room = `${textRoomUnderPicker(box.bottom, minTop, picker, chrome, leastText(text))}px`;
  if (card.style.getPropertyValue("--picker-text") !== room) card.style.setProperty("--picker-text", room);
}

/**
 * Keeps a picker above the task card as the keyboard moves or its content
 * changes. The card's transform makes it the picker's containing block, so
 * the picker's fixed `top` and `left` are from the card's own box: it rides
 * with the card's moves (`rideCard`) instead of being left behind or drawn
 * over the card while one is under way. It's placed against where the layout
 * puts the card, which is where the ride ends.
 */
function followCard(pop: HTMLElement, card: HTMLElement): () => void {
  const place = () => {
    // Clearing the limit to measure would lose the picker's scroll.
    const scrolled = pop.scrollTop;
    Object.assign(pop.style, { position: "fixed", right: "auto", margin: "0", maxHeight: "" });
    const minTop = visibleTop();
    const size = laidOutSize(pop);
    fitText(card, size.height, minTop);
    const box = layoutRect(card);
    const chip = pop.previousElementSibling?.getBoundingClientRect();
    const at = placeAboveCard(box, size, innerWidth, minTop, chip);
    const maxHeight = heightLimit(pop, at.maxHeight);
    Object.assign(pop.style, {
      top: `${at.top - box.top - card.clientTop}px`,
      left: `${at.left - box.left - card.clientLeft}px`,
      maxHeight,
      overflowY: "auto",
    });
    pop.scrollTop = scrolled;
  };
  place();
  const v = window.visualViewport;
  v?.addEventListener("resize", place);
  v?.addEventListener("scroll", place);
  const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
  resized?.observe(card);
  // The card moves after the viewport does, when its inset state lands.
  const moved = new MutationObserver(place);
  moved.observe(card, { attributes: true, attributeFilter: ["style", "class"] });
  // A step inside the picker swaps its content.
  const changed = new MutationObserver(place);
  changed.observe(pop, { childList: true, subtree: true });
  return () => {
    v?.removeEventListener("resize", place);
    v?.removeEventListener("scroll", place);
    resized?.disconnect();
    moved.disconnect();
    changed.disconnect();
  };
}

/**
 * Places the popover when it opens: above the task card when that sits on the
 * keyboard, otherwise against the element before it (its chip). A text field in
 * it can raise the keyboard, which it then sits above. `follow`, for one whose
 * anchor moves while it's open (the title being typed in), places it again when
 * that changes and when anything scrolls. `anchor` stands in for the element
 * before it.
 */
export function usePlacedPopover(
  ref: RefObject<HTMLElement | null>,
  align: Align = "start",
  follow?: string,
  anchor?: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    const pop = ref.current;
    const card = pop?.closest<HTMLElement>(".on-keyboard");
    if (pop && card) return followCard(pop, card);
    const hung = anchor?.current;
    const chip = anchor ? hung : pop?.previousElementSibling;
    if (!pop || !chip) return;
    const touch = isTouch();
    const v = touch ? window.visualViewport : null;
    const place = () => {
      const scrolled = pop.scrollTop;
      if (v && keyboardUp(v)) {
        Object.assign(pop.style, { position: "fixed", right: "auto", margin: "0", maxHeight: "" });
        const keyboard = { top: v.height, bottom: v.height, left: 0, width: innerWidth, height: 0 };
        const at = placeAboveCard(
          keyboard,
          laidOutSize(pop),
          innerWidth,
          visibleTop(),
          chip.getBoundingClientRect(),
        );
        const maxHeight = heightLimit(pop, at.maxHeight);
        Object.assign(pop.style, {
          top: `${at.top + v.offsetTop}px`,
          left: `${at.left}px`,
          maxHeight,
          overflowY: "auto",
        });
        pop.scrollTop = scrolled;
        return;
      }
      Object.assign(pop.style, { maxHeight: "" });
      const bottom = safeInset("--safe-bottom");
      const maxHeight = heightLimit(pop, innerHeight - bottom - MARGIN * 2);
      const { top, left } = placePopover(
        chip.getBoundingClientRect(),
        laidOutSize(pop),
        innerWidth,
        innerHeight,
        bottom,
        align,
      );
      Object.assign(pop.style, {
        position: "fixed",
        top: `${top}px`,
        left: `${left}px`,
        right: "auto",
        margin: "0",
        maxHeight,
        overflowY: "auto",
      });
      pop.scrollTop = scrolled;
    };
    place();
    // A step inside the picker swaps its content.
    const changed = new MutationObserver(place);
    changed.observe(pop, { childList: true, subtree: true });
    // The sheet settles after the viewport does, taking the chip with it.
    const sheet = touch ? chip.closest(".tv-sheet") : null;
    v?.addEventListener("resize", place);
    v?.addEventListener("scroll", place);
    sheet?.addEventListener("transitionend", place);
    // Its own scrolling moves nothing, and placing it would scroll it again.
    const onScroll = (e: Event) => {
      if (e.target !== pop) place();
    };
    if (follow !== undefined) document.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      changed.disconnect();
      v?.removeEventListener("resize", place);
      v?.removeEventListener("scroll", place);
      sheet?.removeEventListener("transitionend", place);
    };
  }, [ref, align, follow, anchor]);
}
