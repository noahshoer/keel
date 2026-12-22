// Sizes and text that were cut off or lost the cascade (the 2026-12-22 design audit).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls, resolvePx } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
const decls = readDecls(css);

const parts = (d: Decl) => d.selector.split(/,\s*(?![^()]*\))/);
/** Ids, classes (with attributes and pseudo-classes) and types in one selector, as one number. */
function specificity(sel: string): number {
  const flat = sel.replace(/:not\(([^)]*)\)/g, " $1").replace(/::[\w-]+/g, "");
  const ids = flat.match(/#[\w-]+/g)?.length ?? 0;
  const classes = flat.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g)?.length ?? 0;
  const types = flat.match(/(^|[\s>+~])[a-z][\w-]*/g)?.length ?? 0;
  return ids * 10000 + classes * 100 + types;
}
const onTouch = (d: Decl) => d.media.every((m) => m.includes("pointer: coarse"));
const unscoped = (d: Decl) => d.media.length === 0;

/** What the cascade gives an element matched by exactly `selectors`, among the rules `applies` keeps. */
function winner(selectors: string[], prop: string, applies: (d: Decl) => boolean): string | undefined {
  let best: { rank: number; value: string } | undefined;
  for (const d of decls) {
    if (d.prop !== prop || !applies(d)) continue;
    const ranks = parts(d)
      .filter((p) => selectors.includes(p))
      .map(specificity);
    if (ranks.length === 0) continue;
    const rank = Math.max(...ranks);
    if (!best || rank >= best.rank) best = { rank, value: d.value };
  }
  return best?.value;
}

const FIELD = 'input:not([type="checkbox"])';

describe("on touch", () => {
  it("a Settings switch is iOS's 51×31, its knob travelling 20px", () => {
    expect(winner([".switch"], "width", onTouch)).toBe("51px");
    expect(winner([".switch"], "height", onTouch)).toBe("31px");
    expect(winner([".switch .knob"], "width", onTouch)).toBe("27px");
    expect(winner([".switch.on .knob"], "transform", onTouch)).toBe("translateX(20px)");
  });

  it("the streak's goal field is the size of Current and Best", () => {
    const goal = winner([FIELD, ".streak-panel input", ".streak-panel .stat input"], "font-size", onTouch);
    expect(goal).toBe(winner([".streak-panel .stat b"], "font-size", onTouch));
  });

  it("a section keeps its name's size while it's renamed", () => {
    const field = winner([FIELD, ".section-name-input", "input.section-name-input"], "font-size", onTouch);
    expect(field).toBe(winner([".section-title.section-row"], "font-size", onTouch));
  });

  it.each([".completed-range", ".scope-chip:not(.arrange-chip)"])("%s has a 44px target", (sel) => {
    expect(winner([`${sel}::after`], "height", onTouch)).toBe("44px");
    expect(winner([`${sel}::after`], "width", onTouch)).toBe("max(100%, 44px)");
    expect(winner([sel], "position", onTouch)).toBe("relative");
  });

  // The check circle grows with the text (26 to 44px), so what lines up with it does too.
  const CHECK = winner([".check"], "width", onTouch) as string;

  it("the add row's dotted circle is the check circle's size", () => {
    expect(winner([".add-row .plus"], "width", onTouch)).toBe(CHECK);
    expect(winner([".add-row .plus"], "height", onTouch)).toBe(CHECK);
    expect(winner([".add-row .plus"], "min-width", onTouch)).toBe(CHECK);
  });

  it("the task view's description starts under its title", () => {
    expect(winner([".tv-desc-line"], "margin-left", onTouch)).toBe(`calc(${CHECK} + 10px)`);
  });
});

it("on desktop the description starts under the title: the 22px check and the 10px gap", () => {
  const margin = winner([".tv-desc-line"], "margin", unscoped);
  expect(margin?.split(" ").pop()).toBe("32px");
});

// The mirror sizes the field, so both must wrap at the same places (a textarea
// doesn't inherit letter spacing by itself).
it("a task view's growing field and its mirror share their letter spacing", () => {
  expect(winner([".tv-grow > *"], "letter-spacing", unscoped)).toBe("inherit");
});

it("the phone's top bar is tall enough for Today's title and date at every text size", () => {
  const phone = (d: Decl) => d.media.some((m) => m.includes("max-width: 700px"));
  const decl = (selector: string, prop: string) =>
    decls.find((d) => phone(d) && d.selector === selector && d.prop === prop)?.value as string;
  const vars = (name: string) => decl(".content", name);
  const titleLine = vars("--head-title-line");
  const dateLine = vars("--head-date-line");
  expect(decl(".view-head:has(.head-sub) .view-title:not(.view-title-edit)", "line-height")).toBe(
    "calc(24 / 17)",
  );
  expect(decl(".view-head .head-sub", "line-height")).toBe("calc(16 / 12)");
  expect(decl(".view-head .head-sub", "top")).toContain("+ 2px + var(--head-title-line)");
  expect(vars("--head-bar")).toBe("max(44px, 2px + var(--head-title-line) + var(--head-date-line))");
  expect(vars("--head-top")).toBe("calc(10px + env(safe-area-inset-top) + var(--head-bar))");
  // 17px is the default root, 53px the largest.
  for (const root of [17, 53]) {
    const title = resolvePx(titleLine, root) as number;
    const date = resolvePx(dateLine, root) as number;
    const titleFont = resolvePx(decl(".view-head .view-title:not(.view-title-edit)", "font-size"), root);
    const dateFont = resolvePx(decl(".view-head .head-sub", "font-size"), root);
    // The lines the bar makes room for are the ones the title and date are drawn with.
    expect(title).toBeCloseTo(((titleFont as number) * 24) / 17);
    expect(date).toBeCloseTo(((dateFont as number) * 16) / 12);
  }
});

// At the largest text sizes the chip's name is taller than 28px and has no room beside "Searching in".
it("the search's scope chip grows with its text, on its own line at accessibility sizes", () => {
  expect(winner([".scope-chip", ".search-scope .scope-chip"], "height", unscoped)).toBe("auto");
  expect(winner([".search-scope .scope-chip"], "min-height", unscoped)).toBe("28px");
  expect(winner(['[data-text-size="ax"] .search-scope'], "flex-wrap", onTouch)).toBe("wrap");
});

// The first completed card is drawn later, so without this it covers the bottom of the target.
it("Past week's target sits above the card under it", () => {
  expect(winner([".completed-range"], "z-index", onTouch)).toBe("1");
});

// Noah, 2026-12-22: the text beside the switches read small. iOS sets a row's name and value at 17pt.
it("on touch, a Settings row's name and value are the size of a task's name", () => {
  const task = winner([".task-content"], "font-size", onTouch);
  expect(winner([".setting-name", ".setting-row .setting-name"], "font-size", onTouch)).toBe(task);
  const value = winner(
    [".settings-card .chip-btn", ".settings-card .setting-row .chip-btn"],
    "font-size",
    onTouch,
  ) as string;
  expect(resolvePx(value, 17)).toBe(17);
  // Capped where the other pills stop.
  expect(resolvePx(value, 53)).toBe(22);
});
