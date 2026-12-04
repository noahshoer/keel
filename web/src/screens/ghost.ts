import { prefersReducedMotion } from "../shell/device";
// The page left behind when Search pushes in or pops out
// (crates/ui/src/main.rs `GHOST_JS`): ghost(dir) lays a still copy of the
// page over the main pane as the view changes (under it for a push, over it
// for a pop); ghostGo() sets it moving once the new view lands, and it
// removes itself after.

export function ghost(dir: "push" | "pop", doc: Document = document): void {
  for (const g of doc.querySelectorAll(".view-ghost")) g.remove();
  if (prefersReducedMotion(doc.defaultView)) return;
  const app = doc.querySelector<HTMLElement>(".app");
  const main = app?.querySelector<HTMLElement>(".main");
  const content = main?.querySelector<HTMLElement>(".content");
  if (!app || !main || !content) return;
  const a = app.getBoundingClientRect();
  const m = main.getBoundingClientRect();
  const c = content.getBoundingClientRect();
  const el = doc.createElement("div");
  el.className = `view-ghost ${dir}`;
  // A picture of the page left behind: nothing in it can be read or reached.
  el.setAttribute("aria-hidden", "true");
  el.inert = true;
  const radius = doc.defaultView?.getComputedStyle(main).borderRadius ?? "0";
  el.style.cssText = `left:${m.left - a.left}px;top:${m.top - a.top}px;width:${m.width}px;height:${m.height}px;border-radius:${radius}`;
  // The header and its fade paint with .main's --page-bg; the copy sits outside .main, so it brings it along
  // (without it the header went see-through and the list showed through it for the slide's first frames).
  const pageBg = doc.defaultView?.getComputedStyle(main).getPropertyValue("--page-bg").trim();
  if (pageBg) el.style.setProperty("--page-bg", pageBg);
  const copy = content.cloneNode(true) as HTMLElement;
  copy.classList.remove("view-in-a", "view-in-b", "view-pop");
  copy.style.cssText = `position:absolute;margin:0;top:${c.top - m.top}px;left:${c.left - m.left}px;width:${c.width}px;height:${c.height}px`;
  el.appendChild(copy);
  app.appendChild(el);
  const list = copy.querySelector(".list-scroll");
  if (list) list.scrollTop = content.querySelector(".list-scroll")?.scrollTop ?? 0;
  // In case the new view never lands.
  setTimeout(() => {
    if (!el.classList.contains("dragging")) el.remove();
  }, 2000);
}

export function ghostGo(doc: Document = document): void {
  for (const g of doc.querySelectorAll(".view-ghost:not(.go):not(.dragging)")) {
    g.classList.add("go");
    g.addEventListener("animationend", () => g.remove());
    setTimeout(() => g.remove(), 1500);
  }
}
