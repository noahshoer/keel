import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import type { TitleSegment } from "../bindings";
import { HighlightedTitle } from "./HighlightedTitle";

const plain = (text: string): TitleSegment => ({
  text,
  kind: null,
  level: 0,
  bucket: null,
  urgent: false,
  is_new: false,
  unknown: false,
});

const mirror = (value: string, segments: TitleSegment[]) => {
  const { container } = render(
    <HighlightedTitle
      segments={segments}
      value={value}
      placeholder="Task name"
      onInput={() => {}}
      onEnter={() => {}}
      onUnhighlight={() => {}}
    />,
  );
  return container.querySelector(".title-mirror") as HTMLElement;
};

// Issue #45: a title deleted back from two lines to "… at " (a space at the
// line's edge) kept the second line's height in WebKit, because the mirror's
// zero-width tail wrapped below the hanging space.
it("mirrors a title that ends in a space with nothing after it", () => {
  expect(mirror("Call mom at ", [plain("Call mom at ")]).textContent).toBe("Call mom at ");
});

it("keeps one line's height for an empty title", () => {
  expect(mirror("", []).textContent).toBe("​");
});
