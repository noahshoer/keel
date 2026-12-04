import { useSyncExternalStore } from "react";
import { TAB_QUERY, WIDE_QUERY } from "./device";
// Which kind of device the UI runs on, for text that names keys
// (crates/ui/src/platform.rs).
export type Platform = "touch" | "mac" | "other";

/** Classifies from `navigator.platform`, `navigator.maxTouchPoints` and the user agent. */
export function detect(platform: string, touchPoints: number, userAgent: string): Platform {
  const mobile = ["iPhone", "iPad", "iPod", "Android"];
  if (mobile.some((m) => platform.includes(m) || userAgent.includes(m))) return "touch";
  // iPadOS reports a Mac but has touch points; a Mac has none.
  if (platform.startsWith("Mac")) return touchPoints > 1 ? "touch" : "mac";
  return "other";
}

/** Whether this is an iPhone or iPad (an iPad can report a Mac with touch points). */
export function detectIos(platform: string, touchPoints: number, userAgent: string): boolean {
  if (["iPhone", "iPad", "iPod"].some((m) => platform.includes(m) || userAgent.includes(m))) return true;
  return platform.startsWith("Mac") && touchPoints > 1;
}

/** Whether the app runs on iOS now (read from the navigator each time, so tests can stub it). */
export function isIos(): boolean {
  return detectIos(navigator.platform ?? "", navigator.maxTouchPoints ?? 0, navigator.userAgent ?? "");
}

let current: Platform | null = null;

/** This device's platform (read from the navigator once). */
export function currentPlatform(): Platform {
  current ??= detect(navigator.platform ?? "", navigator.maxTouchPoints ?? 0, navigator.userAgent ?? "");
  return current;
}

/** The search page's hint: the shortcut only where there are keys. */
export function searchHint(p: Platform): string {
  const base = "Searches titles, descriptions and labels. Every word must match, in any order.";
  if (p === "touch") return base;
  return `${base} Press / or ${p === "mac" ? "⌘K" : "Ctrl+K"} anytime to search.`;
}

/** The search row's tooltip. */
export function searchTooltip(p: Platform): string {
  if (p === "touch") return "Search";
  if (p === "mac") return "Search (/ or ⌘K)";
  return "Search (/ or Ctrl+K)";
}

/** A media query as a store for `useSyncExternalStore`. */
function media(query: string) {
  return {
    subscribe(notify: () => void): () => void {
      if (typeof matchMedia !== "function") return () => {};
      const m = matchMedia(query);
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    now: () => typeof matchMedia === "function" && matchMedia(query).matches,
  };
}

const wide = media(WIDE_QUERY);
const tabs = media(TAB_QUERY);

/** Whether the window has the desktop layout, with the sidebar always showing. */
export function useWideLayout(): boolean {
  return useSyncExternalStore(wide.subscribe, wide.now, () => false);
}

/** Whether the window has the phone layout, with the tab bar (HIG step 14). */
export function useTabLayout(): boolean {
  return useSyncExternalStore(tabs.subscribe, tabs.now, () => false);
}
