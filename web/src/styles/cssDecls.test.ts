import { describe, expect, it } from "vitest";
import { readDecls, resolvePx } from "./cssDecls";

describe("readDecls", () => {
  it("reads rules and stacks their media", () => {
    const decls = readDecls("a{font-size:14px}@media (pointer: coarse){.b{line-height:19px}}");
    expect(decls).toEqual([
      { media: [], selector: "a", prop: "font-size", value: "14px" },
      { media: ["(pointer: coarse)"], selector: ".b", prop: "line-height", value: "19px" },
    ]);
  });

  it("strips comments, braces inside them included", () => {
    const decls = readDecls("/* a { b } */ .x { color: red; /* } */ font-size: 2rem }");
    expect(decls.map((d) => [d.selector, d.prop, d.value])).toEqual([
      [".x", "color", "red"],
      [".x", "font-size", "2rem"],
    ]);
  });

  it("stacks nested @media and @supports preludes outer to inner", () => {
    const decls = readDecls(
      "@media (pointer: coarse) { @supports (font: -apple-system-body) { html { font: -apple-system-body; } } }",
    );
    expect(decls).toEqual([
      {
        media: ["(pointer: coarse)", "(font: -apple-system-body)"],
        selector: "html",
        prop: "font",
        value: "-apple-system-body",
      },
    ]);
  });

  it("keeps values with colons and parentheses whole", () => {
    const decls = readDecls('.a { background: url("x:y.png"); width: min(1rem, 2px) }');
    expect(decls.map((d) => d.value)).toEqual(['url("x:y.png")', "min(1rem, 2px)"]);
  });

  it("skips @keyframes and @font-face bodies", () => {
    const decls = readDecls(
      "@keyframes k { from { opacity: 0 } } @font-face { font-family: X } .a { top: 0 }",
    );
    expect(decls.map((d) => d.selector)).toEqual([".a"]);
  });
});

describe("resolvePx", () => {
  it("resolves px, rem, unitless, min, max, clamp and calc", () => {
    expect(resolvePx("14px", 17)).toBe(14);
    expect(resolvePx("0.8235rem", 17)).toBeCloseTo(14, 1);
    expect(resolvePx("min(0.8235rem, 22px)", 53)).toBe(22);
    expect(resolvePx("1.3571", 17, 14)).toBeCloseTo(19, 1);
    expect(resolvePx("max(0px, calc((1.3529rem - clamp(26px, 1.5294rem, 44px)) / 2))", 53)).toBeCloseTo(
      13.85,
      1,
    );
    expect(resolvePx("clamp(26px, 1.5294rem, 44px)", 14)).toBe(26);
    expect(resolvePx("calc(min(1.4118rem, 40px) * 1.2083)", 17)).toBeCloseTo(29, 1);
  });

  it("gives null for what it can't resolve", () => {
    expect(resolvePx("inherit", 17)).toBeNull();
    expect(resolvePx("normal", 17)).toBeNull();
    expect(resolvePx("var(--x)", 17)).toBeNull();
    expect(resolvePx("1.5", 17)).toBeNull();
  });
});
