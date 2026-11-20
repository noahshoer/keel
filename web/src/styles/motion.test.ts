// Reduce Motion stops movement the page makes on its own, smooth scrolling
// included (HIG step 5: the pill row's reveal glided sideways under it).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

it("Reduce Motion turns smooth scrolling off everywhere", () => {
  const off = readDecls(css).some(
    (d) =>
      d.media.some((m) => m.includes("prefers-reduced-motion: reduce")) &&
      d.selector.startsWith("*,") &&
      d.prop === "scroll-behavior" &&
      d.value.startsWith("auto"),
  );
  expect(off).toBe(true);
});
