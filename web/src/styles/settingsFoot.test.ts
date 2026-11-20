// HIG step 7: Settings' explanations sit under their cards as section footers
// (13 pt, secondary grey, inset like the section headings), and the one ⓘ is a
// 44 pt target (Noah, 2026-11-20).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const wide = (d: Decl) => d.media.some((m) => m.includes("min-width: 900px"));
const phone = (d: Decl) => !wide(d);
const names = (d: Decl) => d.selector.split(",").map((s) => s.trim());
const value = (selector: string, prop: string, where: (d: Decl) => boolean = () => true) =>
  decls.filter((d) => where(d) && d.prop === prop && names(d).includes(selector)).at(-1)?.value;

describe("Settings' section footers", () => {
  it("are 13 pt secondary text, inset like the headings above the cards", () => {
    expect(value(".setting-foot", "font-size", phone)).toBe("calc(13rem / 17)");
    expect(value(".setting-foot", "color")).toBe("var(--secondary)");
    expect(value(".setting-foot", "padding", phone)).toBe(value(".modal-section", "padding", phone));
    expect(value(".setting-foot", "padding", wide)).toBe(value(".modal-section", "padding", wide));
  });

  it("replace the page-bottom note", () => {
    expect(decls.some((d) => names(d).some((n) => n.includes(".modal-foot")))).toBe(false);
  });
});

describe("Settings' rows", () => {
  it("on touch, a menu's 44 pt chip overlaps the row's padding, so the row stays 44 pt", () => {
    const touch = (d: Decl) => d.media.some((m) => m.includes("pointer: coarse"));
    expect(value(".chip-btn", "min-height", touch)).toBe("44px");
    expect(value(".settings-card .chip-btn", "margin-block", touch)).toBe("-8px");
    expect(value(".setting-row", "padding", phone)).toBe("8px 16px");
  });
});

describe("the ⓘ", () => {
  it("from AX1 its note takes the screen's width, as other popovers on touch do", () => {
    const ax = (d: Decl) => d.media.some((m) => m.includes("pointer: coarse"));
    expect(value('[data-text-size="ax"] .popover.info-tip', "width", ax)).toBe("calc(100vw - 16px)");
  });

  it("a stacked menu row drops the chip's overlap, so it doesn't reach over the name", () => {
    expect(value('[data-text-size="ax"] .settings-card .chip-btn', "margin-block")).toBe("0");
  });

  it("is a 44 pt target that doesn't make its row taller", () => {
    // The ring sizes the button; the target is a centred 44 pt ::after that takes no room.
    expect(value(".info-btn", "width")).toBeUndefined();
    expect(value(".info-btn", "position")).toBe("relative");
    expect(value(".info-btn::after", "width")).toBe("44px");
    expect(value(".info-btn::after", "height")).toBe("44px");
    expect(value(".info-btn::after", "position")).toBe("absolute");
  });
});
