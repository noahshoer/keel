import { vi } from "vitest";

// A stand-in for the Web Animations API and element positions, for tests of
// code that slides elements (`usePillSlide`). jsdom lays nothing out.

/**
 * Gives every element the `offsetLeft` that `leftOf` says, and an `animate`
 * that records its calls. Undo it with `unstubSlides`.
 */
export function stubSlides(leftOf: (el: HTMLElement) => number) {
  const animate = vi.fn();
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return leftOf(this);
  });
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
  return animate;
}

export function unstubSlides(): void {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
}
