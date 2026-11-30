// HIG step 18: the Search field's text stops growing at AX1 (A1); the Settings
// spinner is the iOS activity indicator with no track (B2); a pressed icon
// button dims at once and fades back when let go, except under Reduce Motion (C1).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
const decls = readDecls(css);
const find = (selector: string, prop: string, reduced = false) =>
  decls.find(
    (d) =>
      d.selector === selector &&
      d.prop === prop &&
      d.media.some((m) => m.includes("prefers-reduced-motion: reduce")) === reduced,
  )?.value;

it("caps the Search field's text at AX1's size (16/17 of a 28 px root, 26 px), on touch too", () => {
  expect(find(".search-input", "font-size")).toBe("min(16rem / 17, 26px)");
  // On touch every field reads at full size (no iOS zoom); the Search field's rule must outrank that one.
  const touch = decls.filter(
    (d) => d.media.some((m) => m.includes("pointer: coarse")) && d.prop === "font-size",
  );
  const fields = touch.findIndex((d) => d.selector.startsWith('input:not([type="checkbox"])'));
  const search = touch.findIndex((d) => d.selector === "input.search-input");
  expect(fields).toBeGreaterThanOrEqual(0);
  expect(search).toBeGreaterThan(fields);
  expect(touch[search]?.value).toBe("min(16rem / 17, 26px)");
});

it("draws the Settings spinner as spokes, with no ring track", () => {
  expect(find(".modal-loading", "border")).toBeUndefined();
  expect(find(".modal-loading > i", "background")).toBe("var(--muted)");
});

it("fades a pressed icon button back over 0.2 s, but dims it at once", () => {
  const rest = ".icon-btn > *, .view-toggle > *, .tv-round > *";
  const held = ".icon-btn:active > *, .view-toggle:active > *, .tv-round:active > *";
  expect(find(rest, "transition")).toBe("opacity .2s ease-out");
  expect(find(held, "transition")).toBe("none");
  expect(find(rest, "transition", true)).toBe("none");
});

it("keeps the spinner's eight steps under Reduce Motion (only slower)", () => {
  expect(find(".modal-loading", "animation", true)).toBe("spin 1.6s steps(8) infinite !important");
});
