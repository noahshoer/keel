// The order of the add card's pills on touch, where the row scrolls: the
// filled ones first, in the order they were filled, then the empty ones.
// Pills are named by their `title`.
import { type RefObject, useLayoutEffect, useRef } from "react";
import { EASE_SOFT } from "../gestures/sheet-rules";

/**
 * The filled pills in the order they were filled. Those still filled keep
 * their place. One emptied keeps its place too while nothing else fills, so a
 * phrase retyped letter by letter doesn't bounce; once another pill fills,
 * emptied ones leave (and go to the end if they fill again). Several filled
 * at once join in `hint`'s order (the title's), then in `filled`'s (the row's).
 */
export function fillOrder(before: string[], filled: string[], hint: string[]): string[] {
  const now = new Set(filled);
  const seen = new Set(before);
  const fresh = [...hint.filter((p) => now.has(p)), ...filled].filter((p) => {
    if (seen.has(p)) return false;
    seen.add(p);
    return true;
  });
  const kept = before.filter((p) => now.has(p) || fresh.length === 0);
  return [...kept, ...fresh];
}

/**
 * The order the typed pills were filled in, for `fillOrder`: the title's,
 * with a date that a repeat set (it starts today) just before that repeat.
 */
export function fillHint(typed: string[]): string[] {
  const at = typed.indexOf("Repeat");
  if (at < 0 || typed.includes("Date")) return typed;
  return [...typed.slice(0, at), "Date", ...typed.slice(at)];
}

/**
 * The row: the filled pills in fill order, then the empty ones in the row's
 * order, with `lead` (when empty: the Streak offer) first among them.
 */
export function rowOrder(all: string[], fill: string[], lead: string | null): string[] {
  const filled = fill.filter((p) => all.includes(p));
  const empty = all.filter((p) => !filled.includes(p));
  const first = lead !== null && empty.includes(lead) ? [lead] : [];
  return [...filled, ...first, ...empty.filter((p) => p !== lead)];
}

/**
 * The order to draw: the live one, or while `held` (a picker is open) the one
 * it had, so no pill moves out from under a popover. A pill that appears
 * meanwhile (the Streak offer) joins the end; one that goes drops out.
 */
export function holdOrder(before: string[], live: string[], held: boolean): string[] {
  if (!held) return live;
  return [...before.filter((p) => live.includes(p)), ...live.filter((p) => !before.includes(p))];
}

/** How long a pill takes to slide to its new place. */
const SLIDE_MS = 200;

/**
 * Stops a slide still running on `el` and says how far it had the element
 * from its place, so the next slide starts where it is.
 */
function stopSlide(el: Element): number {
  const running = el.getAnimations?.() ?? [];
  if (running.length === 0) return 0;
  const offset = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
  for (const a of running) a.cancel();
  return Number.isFinite(offset) ? offset : 0;
}

/**
 * Slides the row's children that changed place when `order` changes, from
 * where each was (in the row's own coordinates, so the row's scroll doesn't
 * count), or from where a slide still running has it. With Reduce Motion the
 * ones whose place in the order changed fade in where they land instead. An
 * empty `order` (pills that never move, as on desktop) does nothing.
 */
export function usePillSlide(
  row: RefObject<HTMLElement | null>,
  order: string,
  reduced: () => boolean,
): void {
  const was = useRef(new Map<Element, { left: number; index: number }>());
  const lastOrder = useRef(order);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || order === "") return;
    const moved = lastOrder.current !== order;
    lastOrder.current = order;
    const fade = moved && reduced();
    const now = new Map<Element, { left: number; index: number }>();
    [...el.children].forEach((child, index) => {
      const left = (child as HTMLElement).offsetLeft;
      now.set(child, { left, index });
      const before = was.current.get(child);
      if (!moved || before === undefined || typeof child.animate !== "function") return;
      const options = { duration: SLIDE_MS, easing: EASE_SOFT };
      if (fade) {
        if (before.index !== index) child.animate([{ opacity: 0 }, { opacity: 1 }], options);
        return;
      }
      const from = before.left + stopSlide(child);
      if (from !== left)
        child.animate([{ transform: `translateX(${from - left}px)` }, { transform: "none" }], options);
    });
    was.current = now;
  });
}
