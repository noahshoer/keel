import { useCallback, useEffect, useRef, useState } from "react";
import type { Loaded } from "./load";
import type { View } from "./view";

/** Search's box: the screen's own, or the sidebar's on desktop, where the screen has none. (Never the copy of one in a `.view-ghost`.) */
const BOX = ".main .search-input, .sidebar-search-input";

/**
 * Focuses Search's box when asked, as soon as it's on the page. That is right
 * away when Search is open already, and always on desktop once the app has
 * loaded; React runs the effect of a tap or key inside its event, so iOS
 * raises the keyboard (see shell/focus.ts). Otherwise the request waits for
 * the load that brings the box, and going to another page drops it.
 */
export function useSearchFocus(view: View, loaded: Loaded | null): () => void {
  const [asked, setAsked] = useState(0);
  const answered = useRef(0);
  const searching = view.kind === "search";
  useEffect(() => {
    // The page shows what has loaded, not the view just picked: look again at each load.
    void loaded;
    if (answered.current === asked) return;
    const box = searching ? document.querySelector<HTMLInputElement>(BOX) : null;
    if (searching && box === null) return;
    answered.current = asked;
    box?.focus();
  }, [asked, searching, loaded]);
  return useCallback(() => setAsked((n) => n + 1), []);
}
