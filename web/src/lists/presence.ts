// Things that come and go in a list slide instead of jumping, all at one pace
// (`LEAVE_MS`, `SLIDE_EASE`), so what's around them glides:
// - the empty view's message (`usePresence`, collapsing through `.presence`);
// - cards, rows and headings (`useSlides`, drawn by `SlideList`): one that
//   arrives opens to its own height, and one that goes, for whatever reason
//   (completed, deleted, moved, re-dated), stays in place, inert, while it closes.
//   One that was just postponed zaps away as it does (postponed.ts).
// Real heights change, not drawn positions, so rows can't overlap however many
// come and go at once. A view's first render shows what it has without
// animating; MainPane keys the list by view, so a switch starts over.
import { createContext, useContext, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { prefersReducedMotion } from "../shell/device";
import { OFF_MS } from "./completion";
import { justPostponed, wasPostponed } from "./postponed";

/** How long a collapse or grow takes (`.presence` and `row-collapse` in app.css match it). */
export const LEAVE_MS = 320;
/** Eases in as well as out, so what's below starts moving gently (`--ease-slide` in app.css). */
export const SLIDE_EASE = "cubic-bezier(.4,0,.2,1)";
/** How long something that went stays mounted: long enough for a row still switching off, too. */
export const KEEP_MS = OFF_MS + 60;
/** How far into a zap the gap starts closing; what else comes and goes with a postponed task waits as long. */
const ZAP_HOLD_MS = OFF_MS - LEAVE_MS;

type Presence = "out" | "entering" | "shown" | "leaving";
type PresenceEvent = "show" | "hide" | "frame" | "done";

/**
 * In: mounted collapsed ("entering"), opened a frame later ("shown"). Out:
 * collapsed while still mounted ("leaving"), unmounted once that's done.
 */
export function nextPresence(state: Presence, event: PresenceEvent): Presence {
  switch (event) {
    case "show":
      if (state === "out") return "entering";
      return state === "leaving" ? "shown" : state;
    case "hide":
      if (state === "shown") return "leaving";
      return state === "entering" ? "out" : state;
    case "frame":
      return state === "entering" ? "shown" : state;
    case "done":
      return state === "leaving" ? "out" : state;
  }
}

/** Where something shown by `show` is in coming and going; it starts as it is. */
export function usePresence(show: boolean): Presence {
  const [state, send] = useReducer(nextPresence, show ? "shown" : "out");
  useEffect(() => send(show ? "show" : "hide"), [show]);
  // In the render that changes `show`, so it starts with whatever it makes room for.
  useEffect(() => {
    if (state === "entering") {
      const frame = requestAnimationFrame(() => send("frame"));
      return () => cancelAnimationFrame(frame);
    }
    if (state === "leaving") {
      const timer = setTimeout(() => send("done"), LEAVE_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [state]);
  return nextPresence(state, show ? "show" : "hide");
}

/**
 * The ids that weren't in the last render (none on the first, or all with
 * `first`), each fresh until its grow is over, so a render in the meantime
 * doesn't drop it.
 */
export function useFreshIds(
  ids: readonly string[],
  now: () => number = Date.now,
  first: boolean = false,
): Set<string> {
  const seen = useRef<Set<string> | null>(first ? new Set() : null);
  const until = useRef(new Map<string, number>());
  const t = now();
  if (seen.current !== null) {
    for (const id of ids) if (!seen.current.has(id)) until.current.set(id, t + LEAVE_MS * 2);
  }
  seen.current = new Set(ids);
  const fresh = new Set<string>();
  for (const [id, end] of until.current) {
    if (end > t && seen.current.has(id)) fresh.add(id);
    else until.current.delete(id);
  }
  return fresh;
}

/** What decides which tasks a list shows (its filter, its sort). When that changes, the list redraws at once. */
export const ListScopeContext = createContext("");

/** Something a list draws: `node` says how, now or while it leaves. */
export type SlideItem = { key: string; node: (slide: Slide) => React.ReactNode };
/** Whether something just arrived, or is on its way out. */
export type Slide = { fresh: boolean; leaving: boolean };
/** Neither: a row that comes and goes with what it's in. */
export const STILL: Slide = { fresh: false, leaving: false };
type Drawn = Slide & { key: string; node: SlideItem["node"] };

/** `next` with each leaving entry of `last` kept after what it followed. */
export function keepLeaving<T extends { key: string }>(
  last: readonly T[],
  next: readonly T[],
  stays: (key: string) => boolean,
): T[] {
  const here = new Set(next.map((i) => i.key));
  const after = new Map<string | null, T[]>();
  let anchor: string | null = null;
  for (const item of last) {
    if (here.has(item.key)) anchor = item.key;
    else if (stays(item.key)) after.set(anchor, [...(after.get(anchor) ?? []), item]);
  }
  return [...(after.get(null) ?? []), ...next.flatMap((i) => [i, ...(after.get(i.key) ?? [])])];
}

/**
 * `items`, and for a moment those that were there last time and are gone now,
 * as they were last drawn. One that comes back while it leaves is a new
 * element, so nothing it was in the middle of sticks.
 */
export function useSlides(items: readonly SlideItem[], first: boolean = false): Drawn[] {
  const scope = useContext(ListScopeContext);
  const last = useRef<{ scope: string; items: SlideItem[] }>({ scope, items: [] });
  const sameScope = last.current.scope === scope;
  const arrived = useFreshIds(
    items.map((i) => i.key),
    Date.now,
    first,
  );
  const settled = useRef(new Set<string>());
  const until = useRef(new Map<string, number>());
  const returns = useRef(new Map<string, number>());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const t = Date.now();
  const here = new Set(items.map((i) => i.key));
  const canSlide = sameScope && typeof Element.prototype.animate === "function";
  if (!canSlide) until.current.clear();
  // Brought by the new scope, not new themselves.
  if (!sameScope) settled.current = new Set(arrived);
  else for (const key of settled.current) if (!arrived.has(key)) settled.current.delete(key);
  for (const { key } of last.current.items) {
    if (here.has(key)) {
      if (until.current.delete(key)) returns.current.set(key, (returns.current.get(key) ?? 0) + 1);
    } else if (canSlide && !until.current.has(key)) {
      until.current.set(key, t + KEEP_MS);
    }
  }
  const drawn = keepLeaving(last.current.items, items, (key) => (until.current.get(key) ?? 0) > t);
  last.current = { scope, items: drawn };
  // Forgotten once drawn without it, so one that comes back later starts over.
  for (const [key, end] of until.current) if (end <= t) until.current.delete(key);
  const next = until.current.size === 0 ? null : Math.min(...until.current.values());
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(redraw, Math.max(0, next - Date.now()));
    return () => clearTimeout(timer);
  }, [next]);
  return drawn.map((item) => {
    const n = returns.current.get(item.key);
    return {
      key: n === undefined ? item.key : `${item.key}~${n}`,
      node: item.node,
      fresh: arrived.has(item.key) && !settled.current.has(item.key),
      leaving: !here.has(item.key),
    };
  });
}

/** The parts of an element's height besides its content's, all of which close with it. */
const EDGES = [
  "paddingTop",
  "paddingBottom",
  "borderTopWidth",
  "borderBottomWidth",
  "marginBottom",
  "minHeight",
] as const;

/** `el` as it stands now (partway open, if it was still opening) and closed to nothing. Its top margin stays: the first card's passes to the next one. */
function openAndClosed(el: HTMLElement): { open: Keyframe; closed: Keyframe } {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  const open: Keyframe = { height: `${el.getBoundingClientRect().height}px`, overflow: "hidden" };
  open["opacity"] = style?.opacity || "1";
  const closed: Keyframe = { height: "0px", opacity: 0, overflow: "hidden" };
  // The measured height counts the padding and the border.
  open["boxSizing"] = closed["boxSizing"] = "border-box";
  for (const edge of EDGES) {
    const value = style?.[edge] ?? "";
    // `auto` (a minimum height that isn't set) can't animate and needn't.
    if (!/^[\d.]+px$/.test(value)) continue;
    open[edge] = value;
    closed[edge] = "0px";
  }
  return { open, closed };
}

/** Opens `el` from nothing to its own height and bottom margin as it fades in (a fade alone under reduced motion). */
export function growIn(el: HTMLElement, reduced: boolean): Animation | undefined {
  if (typeof el.animate !== "function") return undefined;
  if (reduced) {
    return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LEAVE_MS, easing: "ease" });
  }
  const { open, closed } = openAndClosed(el);
  const timing = { duration: LEAVE_MS, easing: SLIDE_EASE };
  if (!justPostponed()) return el.animate([closed, open], timing);
  return el.animate([closed, open], { ...timing, delay: ZAP_HOLD_MS, fill: "backwards" });
}

/**
 * Closes `el` as it fades out, from where it is now, and holds it closed (a fade alone
 * under reduced motion). One that's switching off is already closing (app.css).
 */
export function slideOut(el: HTMLElement, reduced: boolean): Animation | undefined {
  if (typeof el.animate !== "function" || switchingOff(el)) return undefined;
  if (reduced) {
    return el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: LEAVE_MS,
      easing: "ease",
      fill: "forwards",
    });
  }
  const { open, closed } = openAndClosed(el);
  return el.animate([open, closed], {
    duration: LEAVE_MS,
    easing: SLIDE_EASE,
    fill: "forwards",
    delay: justPostponed() ? ZAP_HOLD_MS : 0,
  });
}

/** Grows `ref`'s element in when it mounts `fresh`, and closes it (or zaps it, just postponed) once it's `leaving`. */
export function useSlide(ref: React.RefObject<HTMLElement | null>, { fresh, leaving }: Slide): void {
  const first = useRef(fresh);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!first.current || el === null) return;
    const grow = growIn(el, prefersReducedMotion());
    return () => grow?.cancel();
  }, [ref]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!leaving || el === null) return;
    const reduced = prefersReducedMotion();
    if (!reduced && wasPostponed(el)) {
      markCollapse(el);
      el.dataset["zap"] = "";
      return () => void delete el.dataset["zap"];
    }
    const close = slideOut(el, reduced);
    return () => close?.cancel();
  }, [ref, leaving]);
}

/** Whether app.css is closing `el` itself, at the end of a completion. */
function switchingOff(el: HTMLElement): boolean {
  const names = el.ownerDocument.defaultView?.getComputedStyle(el).animationName ?? "";
  return /row-collapse|sub-collapse|fade-away/.test(names);
}

/** What closes when `row` switches off: its whole card, or the row alone. */
export function switchedOff(row: HTMLElement): HTMLElement {
  const card = row.closest<HTMLElement>(".task-card");
  return card !== null && switchingOff(card) ? card : row;
}

/**
 * Records `row`'s height, and its card's, as `--collapse-from`: the switch-off
 * collapses from there (`row-collapse` in app.css), so the rows below rise
 * the whole way instead of jumping at the end.
 */
export function markCollapse(row: HTMLElement): void {
  row.style.setProperty("--collapse-from", `${row.offsetHeight}px`);
  const card = row.closest<HTMLElement>(".task-card");
  card?.style.setProperty("--collapse-from", `${card.offsetHeight}px`);
}
