// HIG step 14: the tab bar's place among the layers, and the phone header
// without the drawer's menu button.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const names = (d: Decl) => d.selector.split(",").map((s) => s.trim());
const z = (selector: string) =>
  Number(decls.filter((d) => d.prop === "z-index" && names(d).includes(selector)).at(-1)?.value);

describe("the tab bar", () => {
  it("lies over the list, its header and the +, and under every layer that opens over a page", () => {
    const bar = z(".tab-bar");
    for (const under of [".main", ".fab", ".view-head"]) expect(bar, under).toBeGreaterThan(z(under));
    for (const over of [
      ".pop-backdrop",
      ".popover",
      ".tv-scrim",
      ".tv-sheet",
      ".editor.on-keyboard",
      ".sheet-scrim",
      ".row-menu",
      ".modal-scrim",
    ])
      expect(bar, over).toBeLessThan(z(over));
  });

  it("is only on the phone layout, and hidden with the keyboard up", () => {
    const rules = decls.filter((d) => d.selector.startsWith(".tab-"));
    expect(rules.length).toBeGreaterThan(0);
    for (const d of rules) expect(d.media, d.selector).toContain("(max-width: 700px)");
    expect(
      decls.some((d) => d.selector === ".tab-bar[hidden]" && d.prop === "display" && d.value === "none"),
    ).toBe(true);
  });
});

describe("the phone header without the menu button", () => {
  it("a page with Back (one opened from Browse) keeps its title", () => {
    const hidden = decls.filter(
      (d) =>
        d.selector.includes(":has(.back-btn)") && d.selector.includes(".view-title") && d.prop === "display",
    );
    expect(hidden).toEqual([]);
    expect(decls.some((d) => d.selector.includes(":has(.back-btn)") && d.prop === "--title-row")).toBe(false);
  });

  it("the collapsed title moves beside Back only where there is one", () => {
    const shift = decls.filter((d) => d.prop === "--title-shift");
    expect(shift.map((d) => [d.selector, d.value])).toEqual([[".view-head:has(.back-btn)", "18.625px"]]);
    const title = decls.find((d) => d.selector === ".view-head .view-title" && d.prop === "translate");
    expect(title?.value).toContain("var(--title-shift, 0px)");
  });

  it("Back's arrow starts where the title does", () => {
    // The header's 12px gap after the empty top row, the button's 5px padding and the caret's
    // blank side (CaretLeft starts at x 68 of 256, drawn at 24px).
    const pull = decls.find((d) => d.selector === ".view-head" && d.prop === "--back-pull");
    expect(pull?.value).toBe("calc(12px + 5px + 24px * 68 / 256)");
    const back = decls.find((d) => d.selector === ".view-head .back-btn" && d.prop === "margin-left");
    expect(back?.value).toBe("calc(var(--back-pull) * -1)");
    // The collapsed title keeps its old gap after the arrow: 36px less how far the arrow moved (23.375px over the old 6px).
    expect(36 - (12 + 5 + (24 * 68) / 256 - 6)).toBe(18.625);
  });

  it("there is no menu button left to style", () => {
    expect(decls.filter((d) => names(d).some((n) => n === ".menu-btn"))).toEqual([]);
  });
});
