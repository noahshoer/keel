import { vi } from "vitest";

// A stand-in for `window.matchMedia` that answers by the kind of query. With
// `stubMedia` the listeners do nothing: the answers never change during a test.
// `stubMediaLive` lets a test move the window across 900px and tells listeners.

export type MediaAnswers = {
  /** `(pointer: coarse)`: a touch screen. */
  coarse?: boolean;
  /** `(min-width: …)`: the desktop layout. */
  wide?: boolean;
  /** `(prefers-reduced-motion: …)`. */
  reduced?: boolean;
  /** Any other query. */
  other?: boolean;
};

export function stubMedia(answers: MediaAnswers = {}): void {
  const answer = (q: string): boolean => {
    if (q.includes("coarse")) return answers.coarse ?? false;
    if (q.includes("min-width")) return answers.wide ?? false;
    if (q.includes("reduced-motion")) return answers.reduced ?? false;
    return answers.other ?? false;
  };
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: answer(q),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** Like `stubMedia`, with the window's width switchable: `setWide` changes the answers and tells the listeners. */
export function stubMediaLive(answers: MediaAnswers = {}): { setWide: (wide: boolean) => void } {
  let wide = answers.wide ?? false;
  const listeners = new Set<() => void>();
  const answer = (q: string): boolean => {
    if (q.includes("coarse")) return answers.coarse ?? false;
    if (q.includes("min-width")) return wide;
    if (q.includes("max-width")) return !wide;
    if (q.includes("reduced-motion")) return answers.reduced ?? false;
    return answers.other ?? false;
  };
  vi.stubGlobal("matchMedia", (q: string) => ({
    get matches() {
      return answer(q);
    },
    media: q,
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }));
  return {
    setWide: (next) => {
      wide = next;
      for (const l of listeners) l();
    },
  };
}
