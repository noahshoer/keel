// The Repeat menu's calendar fits where it's drawn: its days in its rows on
// touch, and the phone's sheet at full width.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

/** The `@media (pointer: coarse)` block that sizes the compact calendar's days. */
function coarseCalendarBlock(): string {
  const at = css.indexOf(".scheduler-compact .cal-day {");
  const open = css.lastIndexOf("@media (pointer: coarse) {", at);
  return css.slice(open, css.indexOf("\n}", at));
}

describe("the Repeat menu's calendar", () => {
  it("draws 36px days on touch, matching its 36px compact rows", () => {
    expect(coarseCalendarBlock()).toMatch(/\.repeat-preview \.cal-day \{ width: 36px; height: 36px; \}/);
  });

  it("widens only the placed popover, so the phone's sheet stays full width", () => {
    expect(css).toMatch(/\.popover\.menu:has\(\.repeat-dates, \.repeat-preview\) \{ width: 304px;/);
    expect(css).not.toMatch(/(^|[\s,}])\.menu:has\(\.repeat/);
  });

  it("is as wide as the other pickers on touch", () => {
    expect(coarseCalendarBlock()).toMatch(
      /\.popover\.menu:has\(\.repeat-dates, \.repeat-preview\) \{ width: var\(--picker-w\); \}/,
    );
  });

  it("draws the calendar button at 44pt, a full tap target", () => {
    expect(css).toMatch(/\.repeat-dates-cal \{[^}]*width: 44px; height: 44px;/);
  });

  it("keeps the field's focus ring inside it in the sheet, whose body would cut it off", () => {
    expect(css).toMatch(/\.picker-sheet \.menu-typed-field:focus-within \{ box-shadow: inset /);
  });

  it("fades the next days into the menu's background", () => {
    expect(css).toMatch(/\.repeat-dates-fade \{[^}]*--pill-fade: var\(--bg\)/);
  });
});
