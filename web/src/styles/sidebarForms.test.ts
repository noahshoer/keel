// HIG step 9: the drawer's forms, its numbers and Settings' theme control.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const touch = (d: Decl) => d.media.some((m) => m.includes("pointer: coarse"));
const names = (d: Decl) => d.selector.split(",").map((s) => s.trim());
const value = (selector: string, prop: string, where: (d: Decl) => boolean = () => true) =>
  decls.filter((d) => where(d) && d.prop === prop && names(d).includes(selector)).at(-1)?.value;

describe("step 9 styles", () => {
  it("the drawer's numbers have equal-width digits, as a task's count does", () => {
    expect(value(".nav-item .count", "font-variant-numeric")).toBe("tabular-nums");
  });

  it("on touch a row's name, its number and its rename field are a task name's size", () => {
    const task = value(".task-content", "font-size", touch);
    for (const s of [".nav-item", ".nav-item .count", ".project-form .project-input"])
      expect(value(s, "font-size", touch), s).toBe(task);
  });

  it("the theme's segments are 44 pt tall on touch", () => {
    expect(value(".theme-choice", "min-height", touch)).toBe("44px");
  });

  it("the theme's row wraps rather than overflow a narrow phone at large text", () => {
    expect(value(".theme-setting", "flex-wrap")).toBe("wrap");
  });

  it("the question's buttons line up with its text", () => {
    expect(value(".row-menu .confirm-actions", "padding")).toBe("0 4px");
    expect(value(".confirm-detail", "text-wrap")).toBe("pretty");
  });

  it("a drawer form's Cancel is a card-colored pill on the phone, not grey on the page", () => {
    expect(value(".sidebar", "--btn-cancel", touch)).toBe("var(--bg)");
  });

  it("the chosen theme stands off its track in both themes", () => {
    expect(value(".theme-choices", "background")).toBe("var(--field-fill)");
    expect(value(".theme-choice.chosen", "background")).toBe("var(--segment-on)");
  });

  it("the name form's field sits in a row with its icon, the row ringed while focused", () => {
    expect(value(".name-row", "display")).toBe("flex");
    expect(value(".name-row:focus-within", "box-shadow")).toBe("0 0 0 3px var(--focus-ring)");
  });
});
