// On touch a long press selects no text anywhere but in fields. The task view's sheet
// (.tv-sheet, not .sheet) was missing: a hold on its ••• selected text and showed the callout.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const touch = decls.filter((d) => d.media.some((m) => m.includes("hover: none")));
const covers = (selector: string, prop: string, value: string) =>
  touch.some(
    (d) => d.prop === prop && d.value === value && d.selector.split(",").some((s) => s.trim() === selector),
  );

it.each([".list-scroll", ".view-head", ".sidebar", ".sheet", ".tv-sheet"])(
  "%s selects nothing and shows no callout on touch",
  (area) => {
    expect(covers(area, "user-select", "none")).toBe(true);
    expect(covers(area, "-webkit-user-select", "none")).toBe(true);
    expect(covers(area, "-webkit-touch-callout", "none")).toBe(true);
  },
);

it("the task view's own fields still select", () => {
  const fields = touch.filter((d) => d.prop === "user-select" && d.value === "text");
  expect(fields.some((d) => d.selector.includes(".tv-sheet :is(input, textarea, [contenteditable])"))).toBe(
    true,
  );
});
