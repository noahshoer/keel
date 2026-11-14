// HIG: a pressed control dims or highlights; it never grows (step 4 of the HIG
// roadmap). Every `:active` rule in app.css scales to 1 at most.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

/** Every factor in `scale(…)`, `scaleX(…)`, `scale3d(…)` and the `scale` property. */
function factors(prop: string, value: string): number[] {
  if (prop === "scale") return value.split(/\s+/).map(Number).filter(Number.isFinite);
  const out: number[] = [];
  for (const m of value.matchAll(/scale(?:[XYZ]|3d)?\(([^)]*)\)/g))
    for (const n of (m[1] ?? "").split(",")) out.push(Number(n.trim()));
  return out;
}

it("no :active rule makes a control grow", () => {
  const grows = readDecls(css)
    .filter((d) => d.selector.includes(":active") && (d.prop === "transform" || d.prop === "scale"))
    .filter((d) => factors(d.prop, d.value).some((f) => f > 1))
    .map((d) => `${d.selector} { ${d.prop}: ${d.value} }`);
  expect(grows).toEqual([]);
});

it("finds a scale above 1 when there is one", () => {
  expect(factors("transform", "translateY(2px) scale(1.18)")).toContain(1.18);
  expect(factors("scale", "1.05")).toEqual([1.05]);
});
