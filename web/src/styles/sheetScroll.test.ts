// HIG step 19 (items 1, 5): a sheet taller than the screen scrolls inside the
// visible area with its grabber and title row fixed, and only what scrolls
// moves: the sheet's own box is never a scroller, and the chip row of the
// filter sheet scrolls sideways only.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const find = (selector: string, prop: string) =>
  decls.find((d) => d.selector === selector && d.prop === prop && d.media.length === 0)?.value;

it("caps the sheet to what's visible, above the keyboard", () => {
  expect(find(".sheet", "max-height")).toBe("min(80dvh, calc(var(--vv-h, 100dvh) - 24px))");
  expect(find(".sheet", "bottom")).toBe("var(--kb, 0px)");
  expect(find(".sheet", "display")).toBe("flex");
  expect(find(".sheet", "flex-direction")).toBe("column");
});

it("clips the sheet without making it a scroller (focus can't scroll it), and keeps its swipes off the page", () => {
  expect(find(".sheet", "overflow")).toBe("clip");
  expect(find(".sheet", "overscroll-behavior")).toBe("contain");
  expect(find(".sheet-grabber, .sheet-head", "touch-action")).toBe("none");
});

it("scrolls the body, and only the body, in the room under the grabber and title row", () => {
  expect(find(".sheet-body", "flex")).toBe("1 1 auto");
  expect(find(".sheet-body", "min-height")).toBe("0");
  expect(find(".sheet-body", "overflow-y")).toBe("auto");
  expect(find(".sheet-body", "overflow-x")).toBe("hidden");
  expect(find(".sheet-body", "overscroll-behavior")).toBe("contain");
  expect(find(".sheet-body", "-webkit-overflow-scrolling")).toBe("touch");
  expect(find(".sheet-head", "flex")).toBe("none");
  expect(find(".tv-grabber, .sheet-grabber", "flex")).toBe("none");
});

it("the filter sheet's chip row scrolls sideways only, so a diagonal drag can't scroll the body too", () => {
  expect(find(".filter-examples", "overflow-x")).toBe("auto");
  expect(find(".filter-examples", "touch-action")).toBe("pan-x");
});
