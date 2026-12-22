// HIG step 6: "Add task", "Add section" and "Add sub-task" share one look, a
// blank next row (Noah, 2026-11-19): on touch a dotted circle lined up with
// the circles above it, and grey text. "Completed" is the size of the section
// headings beside it.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls, resolvePx } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const touch = (d: Decl) => d.media.some((m) => m.includes("pointer: coarse"));
const names = (d: Decl) => d.selector.split(",").map((s) => s.trim());
const value = (selector: string, prop: string, where: (d: Decl) => boolean = () => true) =>
  decls.filter((d) => where(d) && d.prop === prop && names(d).includes(selector)).at(-1)?.value;

describe("the shared add row", () => {
  it("is a reset button: full width, no border or fill, text from the left", () => {
    expect(value(".add-row", "width")).toBe("100%");
    // At no specificity, so states like a drop target's tint win over it.
    expect(value(":where(.add-row)", "border")).toBe("none");
    expect(value(":where(.add-row)", "background")).toBe("none");
    expect(value(".add-row", "background")).toBeUndefined();
    expect(value(".add-row", "text-align")).toBe("left");
    expect(value(".add-row", "font")).toBe("inherit");
  });

  it("on touch: grey 17 pt text beside a 26 pt dotted circle", () => {
    expect(value(".add-row", "color")).toBe("var(--muted)");
    expect(value(".add-row", "font-size", touch)).toBe("calc(17rem / 17)");
    // At the default 17px root; it grows with the check circle above it (phoneSizing.test.ts).
    expect(resolvePx(value(".add-row .plus", "width", touch) as string, 17)).toBe(26);
    expect(value(".add-row .plus", "border", touch)).toMatch(/^2px dotted/);
  });

  it("keeps the page's letter spacing, which a button resets", () => {
    expect(value(".add-row", "letter-spacing")).toBe("inherit");
  });

  it("Add section takes the drop zone's tint from the drop zone itself", () => {
    expect(value(".drop-target", "background")).toMatch(/var\(--accent\)/);
    expect(value(".add-section-row.drop-target", "background")).toBeUndefined();
  });

  it("Add sub-task is the size of the sub-tasks above it", () => {
    expect(value(".tv-add-sub", "font-size")).toBe(value(".tv-sub-body", "font-size"));
    // and wins over the touch size: same specificity, later in the file.
    const at = (sel: string, where: (d: Decl) => boolean) =>
      decls.findIndex((d) => where(d) && d.prop === "font-size" && names(d).includes(sel));
    expect(at(".tv-add-sub", (d) => d.media.length === 0)).toBeGreaterThan(at(".add-row", touch));
  });

  it("no row colors or weights itself apart from the rest", () => {
    for (const row of [".add-task-row", ".add-section-row", ".tv-add-sub"])
      for (const prop of ["color", "font-weight"])
        expect(
          value(row, prop, (d) => !d.media.some((m) => m.includes("min-width"))),
          `${row} ${prop}`,
        ).toBeUndefined();
  });
});

it("on touch, Completed is the size of the section headings", () => {
  expect(value(".section-title.completed-title", "font-size", touch)).toBe(
    value(".section-title.section-row", "font-size", touch),
  );
});
