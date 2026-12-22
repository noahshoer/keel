// Six list layout bugs from the design audit: squeezed labels, the right-click
// dim's bright patches, the title off the tasks' edge, hover buttons over the
// title, a wrapped section name touching its cards, and the header's icon sizes.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const value = (selector: string, prop: string, media = "") =>
  decls
    .filter((d) => d.prop === prop && d.selector === selector)
    .filter((d) => (media === "" ? d.media.length === 0 : d.media.join(" ").includes(media)))
    .at(-1)?.value;

it("splits a row's bottom line evenly when labels and project are both too long", () => {
  // From a basis of 0 up to their own widths, so a long project can't squeeze the labels to a dot.
  expect(value(".task-bottom .row-shrink", "flex")).toBe("1 1 0");
  expect(value(".task-bottom .row-shrink", "max-width")).toBe("max-content");
});

it("dims the sidebar, the task panel and the whole header width under a lifted row", () => {
  const lifted = ".app:has(.main :is(.task.lifted, .section-row[data-lifted]))";
  expect(value(`${lifted} .main`, "box-shadow")).toBe("0 0 0 100vmax rgba(0,0,0,.55)");
  expect(value(`${lifted} .view-head::before`, "inset")).toBe("0 -100vmax");
  expect(value(`${lifted} .tv-sheet::before`, "background", "min-width: 900px")).toBe("rgba(0,0,0,.55)");
});

it("gives the header the list's scrollbar gutters, so the title lines up with the tasks", () => {
  expect(value("::-webkit-scrollbar", "width")).toBe("var(--scrollbar)");
  expect(value(".view-head", "width", "pointer: fine")).toBe("calc(100% - 2 * var(--scrollbar))");
});

it("keeps the title's first line clear of the hover buttons", () => {
  const hover = "hover: hover";
  expect(value(".task-row:has(> .task-actions) .task-title::before", "float", hover)).toBe("right");
  expect(value(".task-row:has(> .task-actions) .task-title::before", "width", hover)).toBe("54px");
  expect(value(".task-row:has(> .task-actions > :nth-child(3)) .task-title::before", "width", hover)).toBe(
    "84px",
  );
  expect(value(".task.completed .task-body > .task-content::before", "width", hover)).toBe("24px");
});

it("keeps room under a section name that wraps", () => {
  expect(value(".section-label", "padding-block")).toBe("5px");
  expect(value(".section-label", "padding-block", "pointer: coarse")).toBe("10px");
});

it("draws the header's icons at one size beside the sidebar", () => {
  expect(
    value(".view-head :is(.view-options, .view-more, .search-btn) svg", "width", "min-width: 701px"),
  ).toBe("22px");
});
