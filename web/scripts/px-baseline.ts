// Records every px font size and line height in app.css, in order, so
// fontSizes.test.ts can prove the rem conversion changes nothing at a 17px
// root (Dynamic Type, docs/superpowers/plans/2026-11-13-dynamic-type.md).
// Run once on the unconverted app.css: `node scripts/px-baseline.ts`.
// To regenerate, check out app.css from before the conversion first.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readDecls } from "../src/styles/cssDecls.ts";

export type BaselineEntry = {
  media: string[];
  selector: string;
  prop: "font-size" | "line-height";
  px: number;
};

export function baseline(css: string): BaselineEntry[] {
  return readDecls(css).flatMap((d) => {
    if (d.prop !== "font-size" && d.prop !== "line-height") return [];
    const m = /^(\d+\.?\d*)px$/.exec(d.value);
    return m?.[1] ? [{ media: d.media, selector: d.selector, prop: d.prop, px: Number(m[1]) }] : [];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const css = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  const entries = baseline(css);
  writeFileSync(
    new URL("../src/styles/px-baseline.json", import.meta.url),
    `${JSON.stringify(entries, null, 1)}\n`,
  );
  const count = (p: string) => entries.filter((e) => e.prop === p).length;
  console.log(`px-baseline: ${count("font-size")} font sizes, ${count("line-height")} line heights`);
}
