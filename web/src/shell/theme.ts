// Theme preference: "system" (follow the OS), "light" or "dark", applied as
// `data-theme` on <html> and remembered in localStorage (crates/ui/src/theme.rs).
export type Theme = "system" | "light" | "dark";

export function savedTheme(): Theme {
  try {
    const t = localStorage.getItem("theme");
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

/** Applies and remembers a preference. */
export function applyTheme(t: Theme): void {
  try {
    localStorage.setItem("theme", t);
  } catch {
    // Private mode: the theme still applies for this session.
  }
  if (t === "system") delete document.documentElement.dataset["theme"];
  else document.documentElement.dataset["theme"] = t;
}

/** The choices, in the order Settings shows them. */
export const THEMES: Theme[] = ["system", "light", "dark"];

export function themeName(t: Theme): string {
  return t === "light" ? "Light" : t === "dark" ? "Dark" : "System";
}
