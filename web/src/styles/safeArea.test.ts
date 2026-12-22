// The iPad's status bar: what reaches the top of the screen beside the main
// pane starts below it.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const decls = readDecls(readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8"));
const values = (media: string, selector: string, prop: string) =>
  decls
    .filter((d) => d.media.join(" and ") === media && d.selector === selector && d.prop === prop)
    .map((d) => d.value);

describe("below the status bar", () => {
  it("the sidebar's box starts there, so its rows don't scroll under the clock", () => {
    expect(values("(min-width: 701px)", ".sidebar", "margin-top")).toEqual(["var(--safe-top)"]);
  });

  it("the strip above the sidebar dims with it while a row's popup is open", () => {
    expect(values("(min-width: 701px)", ".sidebar:has(.nav-item[data-lifted])", "box-shadow")).toEqual([
      "0 calc(var(--safe-top) * -1) rgba(0,0,0,.55)",
    ]);
  });

  it("Browse, inside the phone's list, takes no inset of its own", () => {
    const margins = decls.filter((d) => d.prop === "margin-top" && /^\.sidebar(\.browse)?$/.test(d.selector));
    for (const d of margins) expect(d.media).toContain("(min-width: 701px)");
  });

  it("the task panel's buttons start there", () => {
    expect(values("(min-width: 900px)", ".tv-sheet", "padding-top")).toEqual(["var(--safe-top)"]);
  });
});
