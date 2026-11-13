// Dynamic Type: every text size in app.css follows the root (the iPhone's body
// size), capped per option B, and the default size is today's layout to the px.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Decl, readDecls, resolvePx } from "./cssDecls";
import baseline from "./px-baseline.json";
import { capOf, groupOf, ROOT_PX, TEXT_SIZES } from "./typeGroups";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");
const decls = readDecls(css);
const isRoot = (d: Decl) => d.selector === "html";
const sizing = decls.filter((d) => (d.prop === "font-size" || d.prop === "line-height") && !isRoot(d));
const fontSizes = sizing.filter((d) => d.prop === "font-size");

/** The rule's own font size at `rootPx`, for its unitless line height. */
function fontOf(d: Decl, rootPx: number): number | undefined {
  const own = decls.find(
    (x) => x.selector === d.selector && x.prop === "font-size" && x.media.join("|") === d.media.join("|"),
  );
  return own ? (resolvePx(own.value, rootPx) ?? undefined) : undefined;
}

/** Each baseline entry (today's px) paired, in order, with the decl that replaced it. */
const aligned: Array<[Decl, (typeof baseline)[number]]> = [];
{
  let next = 0;
  for (const d of sizing) {
    const b = baseline[next];
    if (b && b.selector === d.selector && b.prop === d.prop && b.media.join("|") === d.media.join("|")) {
      aligned.push([d, b]);
      next++;
    }
  }
}
const baseOf = new Map(aligned.map(([d, b]) => [d, b.px]));

/** Today's px for this font-size decl. */
const basePx = (d: Decl): number => {
  const px = baseOf.get(d);
  if (px === undefined) throw new Error(`no baseline for ${d.selector}`);
  return px;
};

describe("text sizes in app.css", () => {
  // Written as today's px over 17, so the default size is exact, not nearly:
  // 13.999993px instead of 14px drifts a pixel a dozen rows down.
  it("no px font sizes: each is today's px over 17", () => {
    const bad = fontSizes.filter(
      (d) => !/^(inherit|calc\([\d.]+rem \/ 17\)|min\([\d.]+rem \/ 17, [\d.]+px\))$/.test(d.value),
    );
    expect(bad.map((d) => `${d.selector}: ${d.value}`)).toEqual([]);
  });

  it("no px line heights: each is today's line over today's size", () => {
    const bad = sizing.filter(
      (d) =>
        d.prop === "line-height" &&
        d.selector !== ".wheel-item" &&
        !/^(normal|inherit|[\d.]+|calc\([\d.]+(rem)? \/ [\d.]+\))$/.test(d.value),
    );
    expect(bad.map((d) => `${d.selector}: ${d.value}`)).toEqual([]);
  });

  // A unitless line height multiplies whichever font size wins, so it is only
  // safe where no other rule changes that selector's font size without also
  // setting the line height (the task view's description at 900px and up, the
  // time wheel on touch). There, the line height is today's px over 17 instead.
  it("no unitless line height meets a font size set elsewhere", () => {
    const parts = (sel: string) => sel.split(/,\s*(?![^()]*\))/);
    const bad: string[] = [];
    for (const lh of sizing.filter(
      (d) => d.prop === "line-height" && /^calc\([\d.]+ \/ [\d.]+\)$/.test(d.value),
    )) {
      for (const part of parts(lh.selector)) {
        const others = fontSizes.filter(
          (f) =>
            parts(f.selector).includes(part) &&
            !decls.some(
              (x) =>
                x.selector === f.selector &&
                x.prop === "line-height" &&
                x.media.join("|") === f.media.join("|"),
            ),
        );
        if (others.length > 0)
          bad.push(
            `${part} (font size also in ${others.map((o) => o.media.join(" ") || "base").join(", ")})`,
          );
      }
    }
    expect(bad).toEqual([]);
  });

  it("the time wheel's line is its fixed 36px row (wheel.ts ROW)", () => {
    expect(
      decls.filter((d) => d.selector === ".wheel-item" && d.prop === "line-height").map((d) => d.value),
    ).toEqual(["36px"]);
  });

  it("every px size is exactly today's at a 17px root", () => {
    expect(aligned.length).toBe(baseline.length);
    for (const [d, b] of aligned) {
      const px = resolvePx(d.value, ROOT_PX, fontOf(d, ROOT_PX));
      expect(px, `${d.selector} ${d.prop} @${d.media.join(" ")}`).toBeCloseTo(b.px, 9);
    }
  });

  it.each(TEXT_SIZES)("capped groups stop at their cap at $name", ({ rootPx }) => {
    for (const d of fontSizes) {
      const group = groupOf(d.selector);
      if (group === "body" || !baseOf.has(d)) continue;
      const base = basePx(d);
      const want = Math.min((base * rootPx) / ROOT_PX, capOf(group, base));
      expect(resolvePx(d.value, rootPx), `${d.selector} (${group})`).toBeCloseTo(want, 2);
    }
  });

  it("the meta group reaches the badge rows by name", () => {
    for (const sel of [
      ".task-when, .task-bottom, .task-deadline",
      ".task-project",
      ".task-count",
      ".view-sub",
    ]) {
      expect(groupOf(sel), sel).toBe("meta");
      expect(fontSizes.some((d) => d.selector === sel)).toBe(true);
    }
    expect(groupOf(".section-title.section-row .muted")).toBe("meta");
    expect(groupOf(".tv-field-btn.due-chip")).toBe("body");
    expect(groupOf(".streak-panel")).toBe("body");
    expect(groupOf(".tv-streak-best")).toBe("meta");
    // The calendar counts as pills: its month title and the Time / Repeat labels too.
    expect(groupOf(".cal-title.chooser")).toBe("pill");
    expect(groupOf(".sched-row-label")).toBe("pill");
  });

  it.each(TEXT_SIZES)("body text follows the size at $name", ({ rootPx }) => {
    for (const cls of [
      ".task-content",
      ".setting-name",
      ".setting-hint",
      ".tv-sub-body",
      ".tv-desc",
      ".editor .name",
    ]) {
      const ds = fontSizes.filter((d) => d.selector === cls);
      expect(ds.length, cls).toBeGreaterThan(0);
      for (const d of ds)
        expect(resolvePx(d.value, rootPx), cls).toBeCloseTo((basePx(d) * rootPx) / ROOT_PX, 2);
    }
  });

  it("sizes never shrink as the setting grows", () => {
    for (const d of sizing) {
      const at = TEXT_SIZES.map(({ rootPx }) => resolvePx(d.value, rootPx, fontOf(d, rootPx)) ?? 0);
      at.forEach((px, i) => {
        if (i > 0) expect(px, d.selector).toBeGreaterThanOrEqual((at[i - 1] ?? 0) - 1e-9);
      });
    }
  });

  it("only html takes the system body size, and body stays Inter", () => {
    const system = decls.filter((d) => d.value.includes("-apple-system-body"));
    expect(system).toEqual([
      {
        media: ["(pointer: coarse)", "(font: -apple-system-body)"],
        selector: "html",
        prop: "font",
        value: "-apple-system-body",
      },
    ]);
    const family = decls.find((d) => d.selector === "body" && d.prop === "font-family");
    expect(family?.value.startsWith('"Inter"')).toBe(true);
  });

  it("the root is 17px elsewhere", () => {
    expect(decls).toContainEqual({ media: [], selector: "html", prop: "font-size", value: "17px" });
  });
});

/** The last value for `prop` on exactly `selector` in the touch rules (later rules win). */
function touch(selector: string, prop: string): string | undefined {
  const parts = (s: string) => s.split(/,\s*(?![^()]*\))/);
  return decls.findLast(
    (d) =>
      parts(d.selector).includes(selector) && d.prop === prop && d.media.join("|") === "(pointer: coarse)",
  )?.value;
}

// Icons that sit in text, with today's size on the phone and the size they stop at:
// beside badge text (14px) or pill text (15px) they stop where that text does; beside
// body text at 28px.
const ICONS: Array<[selector: string, px: number, cap: number]> = [
  [".task-body :is(.due, .task-label-group, .task-repeat) svg", 12, (12 * 22) / 14],
  [".task-deadline svg", 14, 22],
  // The dashed circle and the ring are 15px; the check circle (all done) 16px.
  [".subtask-icon svg", 15, (15 * 22) / 14],
  ['.subtask-icon[data-progress="all"] svg', 16, (16 * 22) / 14],
  [".reminder-tag svg", 14, 22],
  [".tv-field-btn svg", 20, 28],
  // The streak's best and goal are badges beside the "0 day streak" text.
  [".tv-field-btn .tv-streak-stat svg", 16, (16 * 22) / 15],
  [".tv-sub .card-chev svg", 16, 28],
  [".tv-add-sub svg", 14, 28],
  [".on-keyboard .chip-btn svg", 16, (16 * 22) / 15],
  // The streak's flame beside its 13px number in a row's title.
  [".task-title .streak svg", 16, (16 * 22) / 13],
];

describe("icons and the check circle", () => {
  it.each(TEXT_SIZES)("icons in text follow their text at $name", ({ rootPx }) => {
    for (const [sel, px, cap] of ICONS) {
      const want = Math.min((px * rootPx) / ROOT_PX, cap);
      for (const prop of ["width", "height"]) {
        const value = touch(sel, prop);
        expect(value, `${sel} ${prop}`).toBeDefined();
        expect(resolvePx(value ?? "", rootPx), `${sel} ${prop}`).toBeCloseTo(want, 1);
      }
    }
  });

  it.each(TEXT_SIZES)("the check circle is 26 to 44px at $name", ({ rootPx }) => {
    const want = Math.min(Math.max((26 * rootPx) / ROOT_PX, 26), 44);
    for (const prop of ["width", "height", "min-width"])
      expect(resolvePx(touch(".check", prop) ?? "", rootPx), prop).toBeCloseTo(want, 1);
    expect(resolvePx(touch(".check .icon svg.done-mark", "width") ?? "", rootPx)).toBeCloseTo(
      (want * 16) / 26,
      1,
    );
  });

  it.each(TEXT_SIZES)("a row's check sits on the title's first line at $name", ({ rootPx }) => {
    const check = Math.min(Math.max((26 * rootPx) / ROOT_PX, 26), 44);
    const line = (23 * rootPx) / ROOT_PX;
    expect(resolvePx(touch(".task-row > .check", "margin-top") ?? "", rootPx)).toBeCloseTo(
      Math.max(0, (line - check) / 2),
      1,
    );
    // The task view's title keeps today's 4px (2.5px under centre) at every size.
    const title = Math.min((24 * rootPx) / ROOT_PX, 40) * 1.2083;
    expect(resolvePx(touch(".tv-titleline .check", "margin-top") ?? "", rootPx)).toBeCloseTo(
      Math.max(0, (title - check) / 2 + 2.5),
      1,
    );
  });

  it("a touch screen at 900px and up keeps the panel's own icon sizes (iPad)", () => {
    const wide = (selector: string, prop: string) =>
      decls.findLast(
        (d) =>
          d.selector === selector &&
          d.prop === prop &&
          d.media.join("|") === "(pointer: coarse)|(min-width: 900px)",
      )?.value;
    for (const [sel, px] of [
      [".tv-field-btn svg", 18],
      [".tv-field-btn .tv-streak-stat svg", 14],
    ] as const) {
      expect(resolvePx(wide(sel, "width") ?? "", ROOT_PX), sel).toBeCloseTo(px, 6);
      expect(resolvePx(wide(sel, "height") ?? "", ROOT_PX), sel).toBeCloseTo(px, 6);
    }
  });

  it("matches today at the default size", () => {
    expect(resolvePx(touch(".task-row > .check", "margin-top") ?? "", ROOT_PX)).toBe(0);
    expect(resolvePx(touch(".tv-titleline .check", "margin-top") ?? "", ROOT_PX)).toBeCloseTo(4, 1);
  });
});

describe("layout fixes only above the default size", () => {
  const gated = decls.filter((d) => d.selector.startsWith("[data-text-size"));
  const has = (selector: string, prop: string, value: string) =>
    expect(gated, `${selector} { ${prop}: ${value} }`).toContainEqual({
      media: ["(pointer: coarse)"],
      selector,
      prop,
      value,
    });

  it("badge rows wrap at their own size instead of cutting the project short", () => {
    has("[data-text-size] :is(.task-when, .task-bottom)", "flex-wrap", "wrap");
    has("[data-text-size] :is(.task-when, .task-bottom, .task-label-items)", "white-space", "normal");
    has("[data-text-size] .task-label-items", "overflow", "visible");
    has("[data-text-size] .task-label-group", "white-space", "nowrap");
    has("[data-text-size] :is(.task-bottom .row-shrink, .task-row > .task-project)", "flex-shrink", "0");
    has("[data-text-size] :is(.task-bottom .row-shrink, .task-row > .task-project)", "max-width", "100%");
  });

  it("pills grow taller instead of clipping", () => {
    has("[data-text-size] .on-keyboard .chip-btn", "height", "auto");
    has("[data-text-size] .on-keyboard .chip-btn", "min-height", "44px");
    expect(decls).toContainEqual(
      expect.objectContaining({ selector: ".on-keyboard .chip-btn", prop: "height", value: "44px" }),
    );
  });

  it("sub-task rows put the count under the title and keep the chevron right", () => {
    has('[data-text-size="ax"] .tv-sub-body', "display", "grid");
    has('[data-text-size="ax"] .tv-sub-body > .card-chev', "grid-column", "2");
    has('[data-text-size="ax"] .tv-sub-body > :not(.card-chev)', "grid-column", "1");
    has("[data-text-size] .tv-sub", "align-items", "flex-start");
  });

  it("the streak's best and goal move under it at accessibility sizes", () => {
    has('[data-text-size="ax"] .tv-field-btn.tv-streak', "flex-wrap", "wrap");
  });

  it("a Settings name breaks inside its column rather than running under the switch", () => {
    has('[data-text-size="ax"] .setting-name', "overflow-wrap", "anywhere");
    has('[data-text-size="ax"] .setting-name', "hyphens", "auto");
  });

  it("the completion marks wrap rather than scroll sideways", () => {
    has("[data-text-size] .mark-choices", "flex-wrap", "wrap");
  });

  it("the task view's + Field pills sit centred in their row", () => {
    has(
      "[data-text-size] :is(.tv-pills, .tv-pill-slot, .tv-pill-slot > .chip-wrap)",
      "align-items",
      "center",
    );
    // A pill with a picker sits in a block .chip-wrap whose line box takes the body's size.
    has("[data-text-size] .tv-pill-slot > .chip-wrap", "display", "flex");
  });

  it("Settings rows with a menu stack at accessibility sizes", () => {
    has('[data-text-size="ax"] .setting-row:not(:has(> .switch))', "flex-direction", "column");
  });

  it("a sub-task's check sits on its title's first line", () => {
    const margin = gated.find(
      (d) => d.selector === "[data-text-size] .tv-sub > .check" && d.prop === "margin-top",
    );
    // The sub-task title is 16px at the default, Inter's normal line height 1.21.
    for (const { rootPx } of TEXT_SIZES.filter((s) => s.rootPx > ROOT_PX)) {
      const check = Math.min(Math.max((26 * rootPx) / ROOT_PX, 26), 44);
      const line = ((16 * rootPx) / ROOT_PX) * 1.21;
      expect(resolvePx(margin?.value ?? "", rootPx)).toBeCloseTo(Math.max(0, (line - check) / 2), 1);
    }
  });
});
