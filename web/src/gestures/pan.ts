// A one-finger pan that follows the finger: sideways (the drawer, Settings
// leaving) or, with `axis: "y"`, down a sheet. `begin` is asked at touchstart
// whether this touch can pan and how; the rules (`panIntent`, `panProgress`,
// `panCommits`, `panHolds`) are in sheet-rules.ts, read along the pan's axis.
// A pan starts once the touch has moved past the slop along its axis, with the
// right direction; from then the browser's scroll is cancelled and `onMove`
// gets the progress, 0 to 1, as the finger goes. The anchor is where the pan
// started, so the view doesn't jump by the slop.

import { ROW_HOLD } from "./long-press";
import {
  NARROW_MAX,
  type PanIntent,
  panCommits,
  panHolds,
  panIntent,
  panProgress,
  velocity,
} from "./sheet-rules";
import { type TouchContext, touchContext } from "./swipe";

export type Pan = {
  /** The axis it moves on: "x" (the default) or "y". */
  axis?: "x" | "y";
  /** Which way the finger goes to advance it: 1 right (down on "y"), -1 left (up). */
  dir: 1 | -1;
  /**
   * Cancel the browser's scroll on a pending move that goes the pan's way
   * (`panHolds`), for a pan over content that can scroll on the same axis.
   */
  holdPending?: boolean;
  /** Finger travel for progress 1, in px. */
  range: number;
  /** The pan began (the finger passed the slop, sideways, the right way). */
  onStart: () => void;
  /** Progress along `dir`, 0 to 1. */
  onMove: (progress: number) => void;
  /** Whether a release carries on, from the progress and the speed (px per ms) along `dir`; `panCommits` by default. */
  commits?: (progress: number, speed: number) => boolean;
  /** Released (or cancelled): `commit` says carry on, `progress` where it was let go, `speed` how fast (px per ms along `dir`). */
  onEnd: (commit: boolean, progress: number, speed: number) => void;
};

type Active = {
  pan: Pan;
  /** Removes the listeners on the touch's own element. */
  unbind: () => void;
  x: number;
  y: number;
  mode: PanIntent | "pan" | "ignore";
  anchor: number;
  progress: number;
  samples: Array<[number, number]>;
};

/** Whether a touch may start a phone pan: on the narrow layout, with no sheet, Settings, field or swipeable task row in the way. */
export function canPan(ctx: TouchContext): boolean {
  return !(ctx.blocked || ctx.inSheet || ctx.inSettings || ctx.onRow || ctx.width > NARROW_MAX);
}

/** Installs the listeners on `doc`; returns a function that removes them. */
export function installPan(
  doc: Document,
  begin: (ctx: TouchContext, ev: TouchEvent) => Pan | null,
): () => void {
  let cur: Active | null = null;
  const finish = (commit: boolean, at?: number) => {
    const a = cur;
    cur = null;
    a?.unbind();
    if (a?.mode !== "pan") return;
    // A finger that rested before lifting is not a flick: the speed runs to the lift.
    const last = a.samples.at(-1);
    if (at !== undefined && last) a.samples.push([at, last[1]]);
    const speed = velocity(a.samples);
    a.pan.onEnd(commit && (a.pan.commits ?? panCommits)(a.progress, speed), a.progress, speed);
  };

  const onStart = (ev: TouchEvent) => {
    if (cur) finish(false);
    const t = ev.touches[0];
    if (ev.touches.length !== 1 || !t) return;
    const pan = begin(touchContext(doc, ev), ev);
    if (!pan) return;
    // The rest of the touch is heard on its own element: if the page replaces it mid-pan
    // (the Search screen does), WebKit sends the touch's moves and end there and no
    // longer up to the document.
    const el = ev.target;
    const unbind = () => {
      el?.removeEventListener("touchmove", onMove as EventListener);
      el?.removeEventListener("touchend", onEnd as EventListener);
      el?.removeEventListener("touchcancel", onCancel);
    };
    cur = { pan, unbind, x: t.clientX, y: t.clientY, mode: "pending", anchor: 0, progress: 0, samples: [] };
    el?.addEventListener("touchmove", onMove as EventListener, { passive: false });
    el?.addEventListener("touchend", onEnd as EventListener, { passive: true });
    el?.addEventListener("touchcancel", onCancel, { passive: true });
  };
  const onMove = (ev: TouchEvent) => {
    const a = cur;
    const t = ev.touches[0];
    if (!a || !t || a.mode === "ignore") return;
    if (ev.touches.length !== 1) return finish(false);
    // The finger's place on the pan's axis, and across it.
    const vertical = a.pan.axis === "y";
    const at = vertical ? t.clientY : t.clientX;
    if (a.mode === "pending") {
      const d = at - (vertical ? a.y : a.x);
      const across = vertical ? t.clientX - a.x : t.clientY - a.y;
      const intent = panIntent(d, across);
      if (intent === "pending") {
        if (a.pan.holdPending && ev.cancelable && panHolds(d, across, a.pan.dir)) ev.preventDefault();
        return;
      }
      if (intent === "across" || d * a.pan.dir <= 0) {
        a.mode = "ignore";
        return;
      }
      a.mode = "pan";
      a.anchor = at;
      a.pan.onStart();
    }
    const along = (at - a.anchor) * a.pan.dir;
    a.progress = panProgress(at - a.anchor, a.pan.dir, a.pan.range);
    a.samples.push([ev.timeStamp, along]);
    if (a.samples.length > 6) a.samples.shift();
    a.pan.onMove(a.progress);
    if (ev.cancelable) ev.preventDefault();
  };
  const onEnd = (ev: TouchEvent) => finish(true, ev.timeStamp);
  const onCancel = () => finish(false);
  // A task held long enough is lifted: the finger's next move drags it (drag.ts), not this.
  const onHold = () => finish(false);

  doc.addEventListener("touchstart", onStart, { passive: true });
  doc.addEventListener(ROW_HOLD, onHold);
  return () => {
    doc.removeEventListener("touchstart", onStart);
    doc.removeEventListener(ROW_HOLD, onHold);
    cur?.unbind();
    cur = null;
  };
}
