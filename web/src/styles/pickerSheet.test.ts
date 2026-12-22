// The chosen row of a picker's sheet on the phone: the rounded, roomy
// highlight every other menu has, with lines that stay clear of it.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

/** The declarations of the picker sheet's rules for its rows themselves (not their `::before`). */
const rowRules = [...css.matchAll(/^\.picker-sheet[^{]*\.menu-item[^{:]*\{([^}]*)\}/gm)].map((m) => m[1]);

describe("a picker sheet's rows", () => {
  it("keep the menu's rounded corners and side padding", () => {
    expect(rowRules.length).toBeGreaterThan(0);
    for (const rule of rowRules) expect(rule).not.toMatch(/border-radius|padding|border-bottom/);
  });

  it("draw no line against the chosen row", () => {
    expect(css).toMatch(
      /\.menu-item\.checked::before,\s*\.picker-sheet > \.sheet-body\.menu > \.menu-item\.checked \+ \.menu-item::before \{ content: none; \}/,
    );
  });
});
