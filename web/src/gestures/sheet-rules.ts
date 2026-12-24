import { TAB_MAX, WIDE_MIN } from "../shell/device";

// Pure rules for the phone's gestures: the page swipes, the task sheet's
// drag and detents, the keyboard's inset, and the swipe back inside a
// sub-task. Ported from crates/ui/src/gestures.rs with the same numbers.

/** The phone layout (the tab bar's) up to this width: where the one-finger pans run. */
export const NARROW_MAX = TAB_MAX;
/** The task view is a bottom sheet below this width, a panel at it and above. */
export const SHEET_MAX = WIDE_MIN;
/** A swipe must travel at least this far sideways... */
const MIN_DISTANCE = 60;
/** ...and stay mostly horizontal (|dy| under this share of |dx|). */
const MAX_SLOPE = 0.6;

/** Released past this far down, the task sheet closes... */
const CLOSE_DISTANCE = 80;
/** ...or sooner on a downward flick this fast (px per ms)... */
const FLICK_SPEED = 0.5;
/**
 * ...that travelled at least this far. From the large height, only a flick
 * this fast closes it outright (a normal flick steps down to medium).
 */
const FLICK_MIN = 16;
const STRONG_FLICK = 1.5;
/** A touch on the sheet is a tap until it moves this far either way. */
export const DRAG_SLOP = 8;
/** A swipe back starts this close to the sheet's left edge... */
export const EDGE_WIDTH = 24;
/**
 * ...and goes back when released past this share of the width, or on a
 * rightward flick this fast (px per ms) that travelled at least FLICK_MIN x 2.
 */
const BACK_SHARE = 0.4;
const BACK_FLICK = 0.5;

/** Seconds the sheet and the swipe back take to settle, and their easing. */
export const SETTLE_S = 0.3;
export const EASE = "cubic-bezier(.32,.72,0,1)";
/** The softer curve the list's fades use (`--ease` in app.css). */
export const EASE_SOFT = "cubic-bezier(.2,.8,.2,1)";

/** One finished touch. */
export type Swipe = {
  dx: number;
  dy: number;
  /** Viewport width when the touch ended. */
  width: number;
  /** It started in a field, the editor, a popover or a dialog. */
  blocked: boolean;
  /** It started in the task view's sheet or its scrim (no page swipes there). */
  inSheet: boolean;
  /** It started on the Settings screen (which handles its own swipe; no page swipes there). */
  inSettings: boolean;
  /** It started on a task row that takes sideways drags itself (`rowSwipes`; no page swipes there). */
  onRow: boolean;
};

/** On a phone, a long enough, mostly horizontal move that didn't start in a field, popover or the task view. */
function isSideways(s: Swipe): boolean {
  if (s.blocked || s.inSheet || s.onRow || s.width > NARROW_MAX) return false;
  return Math.abs(s.dx) >= MIN_DISTANCE && Math.abs(s.dy) <= Math.abs(s.dx) * MAX_SLOPE;
}

/** A swipe left on a page Search can open over (any page but Search itself) opens Search. */
export function searchSwipe(s: Swipe, canOpenSearch: boolean): boolean {
  return canOpenSearch && !s.inSettings && isSideways(s) && s.dx < 0;
}

/**
 * A swipe right on a page with a Back (Search, or a page opened from Browse)
 * goes back; on a tab's first page it does nothing (app/tabs.ts `backOf`).
 */
export function backSwipe(s: Swipe, hasBack: boolean): boolean {
  return hasBack && !s.inSettings && isSideways(s) && s.dx > 0;
}

/** The sheet's two resting heights on the phone: medium (where it opens) and large. */
export type Detent = "medium" | "large";

/** Where a touch on the task sheet started. */
export type DragStart = {
  /** The sheet's scroll area's `scrollTop` (0 for a touch on the header). */
  scrollTop: number;
  /** In a popover, a menu, the sub-task editor or a dialog. */
  blocked: boolean;
  /** In a text field (the title, the description). */
  inField: boolean;
  /** ...and that field has focus (being typed in). */
  fieldFocused: boolean;
  /** On the row of pills, which scrolls sideways. */
  inPills: boolean;
  /** Viewport width. */
  width: number;
  /** The height the sheet was resting at. */
  detent: Detent;
};

/**
 * What a touch on the sheet does, decided once it moves past the slop:
 * pending (still a tap), drag (the sheet follows the finger), scroll (the
 * content scrolls) or ignore (left to the page: taps, sideways pill
 * scrolling, fields, menus).
 */
export type SheetDrag = "pending" | "drag" | "scroll" | "ignore";

function excluded(s: DragStart): boolean {
  return s.blocked || (s.inField && s.fieldFocused) || s.width >= SHEET_MAX;
}

/** A mostly vertical move's effect (see `sheetDragAction`). */
function vertical(s: DragStart, dy: number): SheetDrag {
  if (dy < 0) return s.detent === "medium" ? "drag" : "scroll";
  return s.scrollTop > 0 ? "scroll" : "drag";
}

/**
 * iOS sheet behaviour, so the sheet drags from anywhere on it. Once the touch
 * has moved DRAG_SLOP, a sideways (or exactly diagonal) move is left to the
 * page; a mostly vertical one:
 * - up at medium expands the sheet (even over scrolled content); up at large
 *   scrolls the content;
 * - down drags the sheet when its content is scrolled to the top, and scrolls
 *   the content otherwise.
 *
 * A text field drags too, unless it has focus (then the touch is for the
 * text). Popovers, menus, the editor and the desktop panel never drag.
 */
export function sheetDragAction(s: DragStart, dx: number, dy: number): SheetDrag {
  if (excluded(s)) return "ignore";
  if (Math.abs(dx) < DRAG_SLOP && Math.abs(dy) < DRAG_SLOP) return "pending";
  if (Math.abs(dx) >= Math.abs(dy)) return "ignore";
  return vertical(s, dy);
}

/**
 * While still pending, whether a move cancels the browser's scroll: only a
 * vertical, not-sideways-leaning move that would become a drag (iOS would
 * otherwise start a scroll it won't give back). A move leaning sideways is
 * left alone, and so is any move on the pills: cancelling a touch's first move
 * costs it its scroll for good, so a finger's first wobble would freeze the row.
 */
export function holdsScroll(s: DragStart, dx: number, dy: number): boolean {
  return !excluded(s) && !s.inPills && dy !== 0 && Math.abs(dy) >= Math.abs(dx) && vertical(s, dy) === "drag";
}

/**
 * The sheet's offset below its large height while dragged: it follows the
 * finger from where it started (`start`: 0 at large, the medium offset at
 * medium), never above the large height.
 */
export function dragOffset(start: number, dy: number): number {
  return Math.max(start + dy, 0);
}

/**
 * Where a drag starts, as an offset below the large height: where the sheet
 * is right now if it was still settling (`settling`, its current shift), else
 * its detent's resting place.
 */
export function dragFrom(detent: Detent, settling: number | null, medium: number): number {
  if (settling !== null) return Math.max(settling, 0);
  return detent === "large" ? 0 : Math.max(medium, 0);
}

/** Where a released drag sends the sheet; "close" slides down and the view closes. */
type Settle = Detent | "close";

/**
 * The release decision. `y` is the sheet's offset below its large height,
 * `medium` the medium height's offset, `velocity` px per ms (positive down).
 * - From medium: down past CLOSE_DISTANCE (unless flung back up) or a
 *   downward flick closes; up a third of the way to large (unless flung back
 *   down) or an upward flick reaches large; otherwise back to medium.
 * - From large: past medium by CLOSE_DISTANCE or a strong flick closes; down
 *   a third of the way to medium (unless flung back up) or a flick settles at
 *   medium; otherwise back to large.
 */
export function sheetSettle(from: Detent, y: number, medium: number, velocity: number): Settle {
  const m = Math.max(medium, 0);
  const flickDown = velocity >= FLICK_SPEED;
  const flickUp = velocity <= -FLICK_SPEED;
  if (from === "medium") {
    const down = y - m;
    const up = m - y;
    if ((down >= CLOSE_DISTANCE && !flickUp) || (flickDown && down >= FLICK_MIN)) return "close";
    if ((up > 0 && up >= m / 3 && !flickDown) || (flickUp && up >= FLICK_MIN)) return "large";
    return "medium";
  }
  if ((y >= m + CLOSE_DISTANCE && !flickUp) || (velocity >= STRONG_FLICK && y >= FLICK_MIN)) return "close";
  if ((y >= m / 3 && !flickUp) || (flickDown && y >= FLICK_MIN)) return "medium";
  return "large";
}

/**
 * Where a settled sheet rests, as an offset below the large height (0 at
 * large). Close isn't a resting place: infinity (the caller slides it off).
 */
export function settleOffset(settle: Settle, medium: number): number {
  if (settle === "large") return 0;
  if (settle === "medium") return Math.max(medium, 0);
  return Number.POSITIVE_INFINITY;
}

/**
 * Whether a keyboard coming up (covering `kb` px) takes the sheet from medium
 * to large, which it then keeps once the keyboard is gone. Phone layout only.
 */
export function keyboardExpands(detent: Detent, width: number, kb: number): boolean {
  return detent === "medium" && width < SHEET_MAX && kb > 0;
}

/**
 * Announced on `window` (as a `CustomEvent` whose detail is the keyboard's move)
 * each time the keyboard starts to move, for what follows it besides the sheet:
 * the task card.
 */
export const KEYBOARD_EVENT = "keel-keyboard";

/**
 * How far up the keyboard keeps the sheet's bottom (`--kb`), from the layout
 * height and the visual viewport. While a keyboard is still coming up (`held`,
 * its height) the viewport hasn't resized yet, so the held height stands in;
 * once it has, the viewport is right, also when WebKit has panned it to
 * reveal a field (the held height knows nothing of that).
 */
export function keyboardInset(clientH: number, vvTop: number, vvH: number, held: number | null): number {
  const resized = vvH < clientH - 0.5;
  if (held !== null && !resized) return Math.max(held, 0);
  return Math.max(clientH - vvTop - vvH, 0);
}

/** Whether a touch at `x` (from the viewport's left) began at the edge. */
export function atEdge(x: number): boolean {
  return x <= EDGE_WIDTH;
}

/** What a touch that began at the left edge of the sheet turns into. */
type EdgeBack = "pending" | "drag" | "ignore";

/**
 * `can`: the touch began at the edge of a sheet that has a Back (inside a
 * sub-task). Rightward and mostly sideways past the slop is a drag.
 */
export function edgeBackAction(can: boolean, dx: number, dy: number): EdgeBack {
  if (!can) return "ignore";
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_SLOP) return "pending";
  return dx > 0 && dx > Math.abs(dy) ? "drag" : "ignore";
}

/** How far the content has moved: with the finger, rightward, within the width. */
export function edgeOffset(dx: number, width: number): number {
  return Math.min(Math.max(dx, 0), Math.max(width, 0));
}

/**
 * The release decision: past BACK_SHARE of the width, or a rightward flick
 * (`velocity` px per ms, positive right) that went at least 2 x FLICK_MIN. A
 * leftward fling cancels.
 */
export function edgeBackCommits(dx: number, velocity: number, width: number): boolean {
  if (velocity <= -BACK_FLICK) return false;
  return dx >= width * BACK_SHARE || (velocity >= BACK_FLICK && dx >= FLICK_MIN * 2);
}

/**
 * Speed in px per ms from `[timeStamp, position]` samples, first to last; 0
 * with under two samples or no time elapsed.
 */
export function velocity(samples: Array<[number, number]>): number {
  const a = samples[0];
  const b = samples[samples.length - 1];
  if (a === undefined || b === undefined || samples.length < 2) return 0;
  const dt = b[0] - a[0];
  return dt > 0 ? (b[1] - a[1]) / dt : 0;
}

/** Where a touch that may start a pan stands: still a tap, a move along the pan's axis, or one across it to leave alone. */
export type PanIntent = "pending" | "along" | "across";

/**
 * Decided once the touch has moved DRAG_SLOP: travel on the pan's axis
 * (`along`: x for a sideways pan, y for a sheet's) within MAX_SLOPE of it is
 * the pan; more across it is a scroll.
 */
export function panIntent(along: number, across: number): PanIntent {
  if (Math.abs(along) < DRAG_SLOP && Math.abs(across) < DRAG_SLOP) return "pending";
  return Math.abs(across) <= Math.abs(along) * MAX_SLOPE ? "along" : "across";
}

/** How far along a pan is, 0 to 1: `dx` along `dir` (1 right, -1 left) over `range` px. */
export function panProgress(dx: number, dir: 1 | -1, range: number): number {
  if (range <= 0) return 0;
  return Math.min(1, Math.max(0, (dx * dir) / range));
}

/**
 * While a pan is still pending, whether a move cancels the browser's scroll:
 * one that goes the pan's way (`dir`) and leans along its axis (`along` is the
 * travel on the pan's axis, `across` on the other). WebKit would otherwise
 * start a scroll it won't give back (the task sheet's `holdsScroll`, for a pan).
 */
export function panHolds(along: number, across: number, dir: 1 | -1): boolean {
  return along * dir > 0 && Math.abs(along) >= Math.abs(across);
}

/** Past this far, a released pan carries on. */
const PAN_COMMIT = 0.5;

/**
 * Whether a released pan carries on (true) or springs back: past halfway, or
 * flicked along its direction at FLICK_SPEED or more (`speed` is px per ms
 * along it, negative when flicked back).
 */
export function panCommits(progress: number, speed: number): boolean {
  if (speed >= FLICK_SPEED) return true;
  if (speed <= -FLICK_SPEED) return false;
  return progress >= PAN_COMMIT;
}

/** Let go past this far across (px), a swiped task row does its action. */
export const ROW_COMMIT = 96;

/**
 * Whether a touch at `x` on a task row is the row's to swipe. On the phone the
 * strips along both edges stay the page's (Back from the left, Search from the
 * right); wider layouts have no page swipes.
 */
export function rowSwipes(x: number, width: number): boolean {
  return width > NARROW_MAX || (!atEdge(x) && x < width - EDGE_WIDTH);
}

/** How much further than `ROW_COMMIT` a row can be pulled: it slows to a stop there. */
export const ROW_SLACK = 48;

/**
 * Where a row sits once the finger has pulled it `px`: with the finger as far as
 * the action needs, then slower and slower, never past `ROW_COMMIT + ROW_SLACK`.
 * It leaves the finger's pace gradually, so nothing jumps where the pull starts.
 */
export function rowReach(px: number): number {
  const over = px - ROW_COMMIT;
  return over <= 0 ? px : ROW_COMMIT + (ROW_SLACK * over) / (ROW_SLACK + over);
}

/** The gap kept between a swiped row and the pill that says what letting go does. */
export const PILL_GAP = 8;
/**
 * The pill fades in between these widths: narrower than its two rounded ends, it would be a pointed sliver.
 */
const PILL_FROM = 40;
const PILL_WHOLE = 52;
/** The pill's mark starts to show once its word fits (the row this far across), and is all there at `ROW_COMMIT`. */
const MARK_FROM = 72;

/**
 * The pill beside a row that sits `x` px aside: how wide it is (`width`) and
 * how much of it shows (`tint`, 0 to 1), how far its mark is from the slot's edge (`mark`: the pill's middle, though it stays put
 * as a completed row leaves) and how much of the mark shows (`shown`, 0 to 1).
 */
export function rowPill(x: number): {
  width: number;
  tint: number;
  mark: number;
  shown: number;
} {
  const width = Math.max(0, x - PILL_GAP);
  const part = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (at - from) / (to - from)));
  return {
    width,
    tint: part(width, PILL_FROM, PILL_WHOLE),
    mark: Math.min(width, ROW_COMMIT + ROW_SLACK - PILL_GAP) / 2,
    shown: part(x, MARK_FROM, ROW_COMMIT),
  };
}

/** Whether a row dragged `px` across is far enough to do its action when let go. */
export function rowArmed(px: number): boolean {
  return px >= ROW_COMMIT;
}

/**
 * Whether a released row does its action: far enough, and not flicked back. A
 * short flick doesn't count, however fast: it would be too easy to complete a
 * task by brushing the list.
 */
export function rowCommits(px: number, speed: number): boolean {
  return rowArmed(px) && speed > -FLICK_SPEED;
}

/** The curve a completed row leaves on: its first moment covers ground at `AWAY_SLOPE` times its average pace. */
export const AWAY_EASE = "cubic-bezier(.25,.5,.5,1)";
const AWAY_SLOPE = 2;
const AWAY_MIN_MS = 160;
const AWAY_MAX_MS = 280;

/** How long a completed row takes to slide the `left` px off, so it leaves the finger at the finger's `speed` (px per ms). */
export function awayMs(left: number, speed: number): number {
  const ms = speed > 0 ? (AWAY_SLOPE * left) / speed : AWAY_MAX_MS;
  return Math.round(Math.min(AWAY_MAX_MS, Math.max(AWAY_MIN_MS, ms)));
}

/** The Undo message, let go this far from its place, goes... */
const TOAST_DISTANCE = 40;

/** ...or sooner on a flick away; flicked back, it stays (`speed` as in `panCommits`). */
export function toastGoes(px: number, speed: number): boolean {
  if (speed <= -FLICK_SPEED) return false;
  return px >= TOAST_DISTANCE || (speed >= FLICK_SPEED && px >= FLICK_MIN);
}
