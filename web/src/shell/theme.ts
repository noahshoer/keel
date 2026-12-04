// Theme preference: "system" (follow the OS), "light" or "dark", applied as
// `data-theme` on <html> and remembered in localStorage through shell/devicePref.ts
// (crates/ui/src/theme.rs).
import { devicePref, saveDevicePref } from "./devicePref";

export type Theme = "system" | "light" | "dark";

export function savedTheme(): Theme {
  const t = devicePref("theme");
  return t === "light" || t === "dark" ? t : "system";
}

/** Applies and remembers a preference. */
export function applyTheme(t: Theme): void {
  saveDevicePref("theme", t);
  if (t === "system") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = t;
}

/** The choices, in the order Settings shows them. */
export const THEMES: Theme[] = ["system", "light", "dark"];

export function themeName(t: Theme): string {
  return t === "light" ? "Light" : t === "dark" ? "Dark" : "System";
}
