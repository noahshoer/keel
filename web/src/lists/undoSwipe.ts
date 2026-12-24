// Swiping the Undo message away on touch: left, right or down. It follows the
// finger (pan.ts) and carries on off the screen, or springs back when let go
// short (`toastGoes`). The page's own swipes leave it alone (`touchContext`).
import { installPan } from "../gestures/pan";
import { EASE, SETTLE_S, toastGoes } from "../gestures/sheet-rules";
import { prefersReducedMotion } from "../shell/device";

/** Installs the swipes on `doc`; returns a function that removes them. */
export function installUndoSwipe(
  doc: Document,
  {
    onHold,
    onGone,
  }: {
    /** The finger took it (`true`), or let it go back to its place (`false`). */
    onHold: (held: boolean) => void;
    /** It's off the screen. */
    onGone: () => void;
  },
): () => void {
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const pan = (axis: "x" | "y", dir: 1 | -1) =>
    installPan(doc, (_, ev) => {
      const card = ev.target instanceof Element ? ev.target.closest<HTMLElement>(".undo-toast") : null;
      const win = doc.defaultView;
      if (!card || !win || card.inert) return null;
      // Far enough to be off the screen from anywhere on it.
      const range = axis === "x" ? win.innerWidth : win.innerHeight;
      const place = (px: number, seconds: number) => {
        card.style.transition = seconds > 0 ? `transform ${seconds}s ${EASE}` : "none";
        card.style.transform = `translate${axis.toUpperCase()}(${Math.round(px) * dir}px)`;
      };
      return {
        axis,
        dir,
        range,
        commits: (progress, speed) => toastGoes(progress * range, speed),
        onStart: () => {
          card.dataset["pressed"] = "card";
          onHold(true);
        },
        onMove: (progress) => place(progress * range, 0),
        onEnd: (commit) => {
          const still = prefersReducedMotion(win);
          if (!commit) {
            place(0, still ? 0 : SETTLE_S);
            onHold(false);
          } else if (still) onGone();
          else {
            // Its Undo takes no tap on the way out.
            card.inert = true;
            place(range, SETTLE_S);
            // Unless the next message has taken its place meanwhile.
            leaving = setTimeout(() => card.isConnected && onGone(), SETTLE_S * 1000);
          }
        },
      };
    });
  // What's under the finger is tinted (`app.css`): the card or its Undo button,
  // and the card once it's a drag. `:active` alone may not last through one.
  const cardAt = (ev: Event) =>
    ev.target instanceof Element ? ev.target.closest<HTMLElement>(".undo-toast") : null;
  const press = (ev: Event) => {
    const card = cardAt(ev);
    if (!card) return;
    card.dataset["pressed"] = (ev.target as Element).closest(".undo-btn") ? "undo" : "card";
  };
  const release = (ev: Event) => {
    const card = cardAt(ev);
    if (card) delete card.dataset["pressed"];
  };
  doc.addEventListener("touchstart", press, { passive: true });
  doc.addEventListener("touchend", release);
  doc.addEventListener("touchcancel", release);
  const stops = [pan("x", -1), pan("x", 1), pan("y", 1)];
  return () => {
    for (const stop of stops) stop();
    doc.removeEventListener("touchstart", press);
    doc.removeEventListener("touchend", release);
    doc.removeEventListener("touchcancel", release);
    clearTimeout(leaving);
  };
}
