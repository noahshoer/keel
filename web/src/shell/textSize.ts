// The iPhone's Text Size setting, as the page sees it: the root's font size
// (app.css sets `html { font: -apple-system-body }` on touch WebKit). Rows that
// reflow at larger sizes hang off `data-text-size` on <html>, which is unset at
// the default size and below, so those sizes keep today's layout. iOS sends no
// event when the setting changes; WebKit re-reads it when Keel comes back to the
// front, so the page reads it again then, and says so with `keel:text-size`
// (the collapsing title measures itself again on it).
import { AX_ROOT_PX, ROOT_PX } from "../styles/typeGroups";

export type TextSizeLevel = "large" | "ax";

/** Above the default (`"large"`), from AX1 (`"ax"`), or null at the default and below. */
export function textSizeLevel(rootPx: number): TextSizeLevel | null {
  if (rootPx >= AX_ROOT_PX) return "ax";
  return rootPx > ROOT_PX ? "large" : null;
}

export function installTextSize(doc: Document, win: Window): { uninstall: () => void } {
  const html = doc.documentElement;
  let last = Number.NaN;
  const read = () => {
    const px = Number.parseFloat(win.getComputedStyle(html).fontSize);
    if (px === last) return;
    const first = Number.isNaN(last);
    last = px;
    const level = textSizeLevel(px);
    if (level) html.dataset["textSize"] = level;
    else delete html.dataset["textSize"];
    if (!first) win.dispatchEvent(new Event("keel:text-size"));
  };
  const onVisible = () => {
    if (doc.visibilityState === "visible") read();
  };
  doc.addEventListener("visibilitychange", onVisible);
  win.addEventListener("pageshow", read);
  read();
  return {
    uninstall: () => {
      doc.removeEventListener("visibilitychange", onVisible);
      win.removeEventListener("pageshow", read);
    },
  };
}
