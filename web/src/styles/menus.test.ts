// HIG step 11: one menu style (the sidebar's and a task's long press, the page's
// and the task view's •••).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const touch = (d: Decl) => d.media.some((m) => m.includes("pointer: coarse"));
const desk = (d: Decl) => d.media.length === 0;
const names = (d: Decl) => d.selector.split(",").map((s) => s.trim());
const value = (selector: string, prop: string, where: (d: Decl) => boolean = () => true) =>
  decls.filter((d) => where(d) && d.prop === prop && names(d).includes(selector)).at(-1)?.value;

describe("step 11 menus", () => {
  it("color is on the icons only: Delete's and a lead action's labels keep the text color", () => {
    expect(value(".menu-item.danger", "color")).toBeUndefined();
    expect(value(".menu-item.lead", "color")).toBeUndefined();
    expect(value(".menu-item.danger .menu-icon", "color")).toBe("var(--p1)");
    expect(value(".menu-item.lead .menu-icon", "color")).toBe("var(--accent-text)");
  });

  it("every menu is 250 pt wide (iOS's), on touch and on desktop, with 8 pt inside on touch", () => {
    expect(value(".action-menu", "width", desk)).toBe("250px");
    expect(value(".popover.action-menu", "width", touch)).toBe("250px");
    expect(value(".popover.action-menu", "padding", touch)).toBe("8px");
  });

  it("a picker scrolled to its end doesn't scroll the page behind", () => {
    expect(value(".popover", "overscroll-behavior", desk)).toBe("contain");
  });

  it("a long label wraps instead of being cut off (large text sizes)", () => {
    expect(value(".action-menu .menu-label", "white-space")).toBe("normal");
  });

  it("on touch the rows are 44 pt with 17 pt text and 20 pt icons", () => {
    expect(value(".action-menu .menu-item", "min-height", touch)).toBe("44px");
    expect(value(".action-menu .menu-item", "font-size", touch)).toBe("calc(17rem / 17)");
    expect(value(".action-menu .menu-icon svg", "width", touch)).toBe("20px");
  });

  it("the task long press menu has no sizes of its own", () => {
    expect(decls.filter((d) => d.selector.includes(".task-menu"))).toEqual([]);
  });

  it("a menu grows from its right edge, where it meets its row or its •••", () => {
    expect(value(".action-menu", "transform-origin", desk)).toBe("top right");
  });

  it("a lifted row's dim reaches the page header and the +, which dim themselves", () => {
    // WebKit on iOS paints the scrolling list in its own layer, so the row's shadow
    // never reaches above it whatever its z-index: the header and the + dim
    // themselves while a row is lifted, with the same black. The row stays under
    // the header (z-index 2 < 5), so nothing is dimmed twice where engines differ.
    const dim = decls.filter((d) => d.prop === "background" && d.selector.includes("::before"));
    // Browse's rows (HIG step 14) lift inside the page's list too, and the tab bar dims with them.
    for (const lifted of [".task.lifted", ".section-row[data-lifted]", ".nav-item[data-lifted]"]) {
      const rule = dim.find((d) => d.selector.includes(`.main:has(${lifted})`));
      expect(rule?.selector).toContain(".view-head");
      expect(rule?.selector).toContain(".fab");
      expect(rule?.value).toBe("rgba(0,0,0,.55)");
      const bar = dim.find((d) => d.selector.includes(`.app:has(.main ${lifted})`));
      expect(bar?.selector).toContain(".tab-tabs");
      expect(bar?.selector).toContain(".tab-search");
      expect(bar?.value).toBe("rgba(0,0,0,.55)");
    }
    // The header's scroll fade (page color over the list) goes, rather than stay bright over the dim.
    const fade = decls.find(
      (d) => d.prop === "opacity" && d.selector.includes(".view-head::after") && d.selector.includes(":has("),
    );
    expect(fade?.value).toBe("0");
    expect(Number(value(".task.lifted", "z-index"))).toBeLessThan(Number(value(".view-head", "z-index")));
    expect(value(".task.lifted", "box-shadow")).toBe("0 0 0 100vmax rgba(0,0,0,.55)");
  });

  it("the divider is a plain line, not a browser rule", () => {
    expect(value(".menu-divider", "border")).toBe("0");
  });

  it("the task view's ••• doesn't dim the sheet (only a long press dims, option B)", () => {
    // The click-away layer dims only when it says so (a picker or a streak popover).
    expect(value(".task-view > .pop-backdrop", "background", touch)).toBeUndefined();
    expect(value(".task-view > .pop-backdrop.dim", "background", touch)).toBe("rgba(0,0,0,.2)");
  });
});
