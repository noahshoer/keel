// Where a sideways row of pills fades: on whichever side one runs past. And
// which pill it scrolls to, when a phrase typed in the title fills one.
import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";

/** Whether a pill still runs past the end of the row. */
export function pillsRunOn(scrollLeft: number, clientWidth: number, scrollWidth: number): boolean {
  return scrollLeft + clientWidth < scrollWidth - 1;
}

/** Whether a pill has scrolled past the start of the row. */
export function pillsRunBack(scrollLeft: number): boolean {
  return scrollLeft > 1;
}

/** What the pills with a typed phrase say, by pill, in the order they were typed. */
export type TypedPills = Record<string, string>;

/** The pill a phrase just filled or changed, if any: the last, when several did. */
export function filledPill(before: TypedPills, after: TypedPills): string | null {
  return (
    Object.keys(after)
      .reverse()
      .find((pill) => after[pill] !== before[pill]) ?? null
  );
}

/**
 * Where a row scrolls to show a pill, given the part of the row that's in view
 * (`from` to `to`) and the pill's edges: no further than it has to. A pill too
 * wide for the room shows its start.
 */
export function revealLeft(
  scrollLeft: number,
  from: number,
  to: number,
  pillLeft: number,
  pillRight: number,
): number {
  if (pillLeft < from || pillRight - pillLeft > to - from) return scrollLeft + pillLeft - from;
  if (pillRight > to) return scrollLeft + pillRight - to;
  return scrollLeft;
}

/** A pill's edges, in the same coordinates as the row's room. */
export type Edges = { left: number; right: number };

/**
 * `revealLeft`, except that `keep` (when given) stays whole: the row scrolls
 * no further than keeps it in view, and back far enough to bring it in. When
 * the two can't both show, `keep` wins.
 */
export function revealKeeping(
  scrollLeft: number,
  from: number,
  to: number,
  pill: Edges,
  keep: Edges | null,
): number {
  let left = revealLeft(scrollLeft, from, to, pill.left, pill.right);
  if (keep === null) return left;
  left = Math.max(left, scrollLeft + keep.right - to);
  return Math.min(left, scrollLeft + keep.left - from);
}

/** The space between the last pill in view and the save button. */
const SAVE_GAP = 8;

/**
 * Scrolls the row beside a save button to show what was just understood: the
 * pill a typed phrase filled or changed, or else the newest one to join the
 * filled pills (`filled`, in the row's order; a pick by hand joins once its
 * picker closes). `keep` names a pill that stays whole meanwhile (the date).
 * Pills are found by their `title`. Phrases going and picks that change a
 * filled pill never move it, and nothing does while `hold` (a picker is
 * open). Without a save button (the pills wrap) it does nothing.
 */
export function useRevealFilled(
  row: RefObject<HTMLElement | null>,
  typed: TypedPills,
  filled: string[],
  keep: string | null,
  hold: boolean,
): void {
  const before = useRef(typed);
  const filledBefore = useRef(filled);
  useLayoutEffect(() => {
    // Held, it keeps what it last saw, so a change made meanwhile shows once it lets go.
    if (hold) return;
    const joined = filled.filter((p) => !filledBefore.current.includes(p));
    const pill = filledPill(before.current, typed) ?? joined[joined.length - 1] ?? null;
    before.current = typed;
    filledBefore.current = filled;
    const el = row.current;
    if (pill === null || !el) return;
    const save = el.parentElement?.querySelector(".btn-save");
    const find = (title: string | null) => (title === null ? null : el.querySelector(`[title="${title}"]`));
    const button = find(pill);
    if (!save || !button) return;
    const inset = Number.parseFloat(getComputedStyle(el).paddingLeft) || 0;
    el.scrollLeft = revealKeeping(
      el.scrollLeft,
      el.getBoundingClientRect().left + inset,
      save.getBoundingClientRect().left - SAVE_GAP,
      button.getBoundingClientRect(),
      find(keep)?.getBoundingClientRect() ?? null,
    );
  });
}

/**
 * For a row of pills: its `ref` and `onScroll`, and the classes for an element
 * around it that draws the fades. `content` is what changes the pills' widths.
 */
export function usePillFade(content: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  const [back, setBack] = useState(false);
  const onScroll = useCallback(() => {
    const row = ref.current;
    if (!row) return;
    setOn(pillsRunOn(row.scrollLeft, row.clientWidth, row.scrollWidth));
    setBack(pillsRunBack(row.scrollLeft));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `content` changes the pills' widths.
  useLayoutEffect(onScroll, [onScroll, content]);
  // `content` too: the row can appear after the first draw.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(onScroll);
    observer.observe(row);
    return () => observer.disconnect();
  }, [onScroll, content]);
  // Pills change width once the app's font has loaded.
  useLayoutEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) onScroll();
    });
    return () => {
      live = false;
    };
  }, [onScroll]);
  const fadeClass = [on && "pills-run-on", back && "pills-run-back"].filter(Boolean).join(" ");
  return { ref, onScroll, fadeClass };
}
