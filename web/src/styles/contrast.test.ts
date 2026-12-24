// Text must reach 4.5:1 against every surface it sits on, in both themes.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LABEL_COLORS } from "../editor/labelColors";
import { readDecls } from "./cssDecls";

// From disk: Vitest empties CSS imports, `?raw` included.
const css = readFileSync(resolve(process.cwd(), "src/styles/app.css"), "utf8");

type Tokens = Record<string, string>;

function block(start: string): Tokens {
  const from = css.indexOf(start);
  if (from < 0) throw new Error(`no block ${start}`);
  const open = css.indexOf("{", from + start.length - 1);
  const body = css.slice(open + 1, css.indexOf("\n}", open));
  const tokens: Tokens = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    const [, name, value] = m;
    if (name !== undefined && value !== undefined) tokens[name] = value;
  }
  return tokens;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES: Array<[string, Tokens]> = [
  ["light", block(":root {")],
  ["dark (system)", block(':root:not([data-theme="light"]) {')],
  ["dark (chosen)", block(':root[data-theme="dark"] {')],
];

const TEXT = [
  "--text",
  "--secondary",
  "--subtle",
  "--muted",
  "--due-overdue",
  "--due-today",
  "--due-tomorrow",
  "--due-week",
  "--due-later",
  "--p1",
  "--p2-text",
  "--p3-text",
  "--accent-text",
  "--streak",
];
const SURFACES = ["--bg", "--app-bg", "--page", "--page-wide", "--chrome", "--panel"];

/** `fg` at `share` over `bg`, as `color-mix(in srgb, fg share, bg)`. */
function mix(fg: string, share: number, bg: string): string {
  const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const part = (i: number) =>
    Math.round(channel(fg, i) * share + channel(bg, i) * (1 - share))
      .toString(16)
      .padStart(2, "0");
  return `#${part(0)}${part(1)}${part(2)}`;
}

/** The colors a filled pill's text can be: the tint behind it is the same color. */
const PILL_TEXT = [
  "--accent-text",
  "--due-overdue",
  "--due-today",
  "--due-tomorrow",
  "--due-week",
  "--due-later",
  "--p1",
  "--p2-text",
  "--p3-text",
  ...LABEL_COLORS.map((c) => `--label-${c.id}`),
];

describe.each(THEMES)("a new name's pill, %s", (_theme, tokens) => {
  it("text on its fill is at least 4.5:1", () => {
    expect(tokens["--new-text"]).toBeDefined();
    expect(contrast(tokens["--new-text"] as string, tokens["--new-fill"] as string)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

/** The token's color over `--bg`: hex as is, `rgba()` mixed in. */
function onBg(value: string, bg: string): string {
  const m = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (!m) return value;
  const hex = (n: number) => n.toString(16).padStart(2, "0");
  return mix(`#${hex(Number(m[1]))}${hex(Number(m[2]))}${hex(Number(m[3]))}`, Number(m[4]), bg);
}

describe.each(THEMES)("the tab bar (HIG step 14), %s", (_theme, tokens) => {
  it("a tab's label on the bar, and the current tab's on --active-tint, are at least 4.5:1", () => {
    expect(css).toMatch(/\.tab-btn \{[^}]*color: var\(--icon\)/);
    expect(css).toMatch(
      /\.tab-btn\.on, \.tab-search\.on \{ background: var\(--active-tint\); color: var\(--active-text\); \}/,
    );
    // The bar is --bg at 94% over the page; the label is read against --bg (the page under it is lighter or the same).
    expect(contrast(tokens["--icon"] as string, tokens["--bg"] as string)).toBeGreaterThanOrEqual(4.5);
    const rgba = [...css.matchAll(/--active-tint:\s*(rgba\([^)]*\))/g)].pop()?.[1];
    const tint = onBg(tokens["--active-tint"] ?? (rgba as string), tokens["--bg"] as string);
    expect(contrast(tokens["--active-text"] as string, tint)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("the filter and sort buttons and chips, %s", (_theme, tokens) => {
  it("a set button's icon on --active-tint is at least 4.5:1", () => {
    expect(css).toMatch(
      /\.arrange-btn\.on \{[^}]*background: var\(--active-tint\)[^}]*color: var\(--accent-text\)/,
    );
    // `block` reads hex only; the dark themes' tint is an rgba() (both dark blocks use the same one).
    const rgba = [...css.matchAll(/--active-tint:\s*(rgba\([^)]*\))/g)].pop()?.[1];
    const tint = onBg(tokens["--active-tint"] ?? (rgba as string), tokens["--bg"] as string);
    expect(contrast(tokens["--accent-text"] as string, tint)).toBeGreaterThanOrEqual(4.5);
  });
  it("a broken filter's chip text on its fill is at least 4.5:1", () => {
    expect(css).toMatch(
      /\.arrange-chip\.problem \{[^}]*background: color-mix\(in srgb, var\(--due-overdue\) 16%, var\(--bg\)\); color: var\(--due-overdue\)/,
    );
    const fg = tokens["--due-overdue"] as string;
    expect(contrast(fg, mix(fg, 0.16, tokens["--bg"] as string))).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("a filled pill, %s", (_theme, tokens) => {
  it.each(PILL_TEXT)("%s on its own tint is at least 4.5:1", (t) => {
    const fg = tokens[t] as string;
    expect(fg, t).toBeDefined();
    expect(contrast(fg, mix(fg, 0.16, tokens["--bg"] as string))).toBeGreaterThanOrEqual(4.5);
  });
});

it("a filled pill's tint is that 16%", () => {
  expect(css).toMatch(
    /\.chip-btn\.pill-set[^{]*\{[^}]*background: color-mix\(in srgb, currentColor 16%, var\(--bg\)\)/,
  );
});

describe.each(THEMES)("contrast, %s", (_theme, tokens) => {
  it.each(TEXT.flatMap((t) => SURFACES.map((s) => [t, s] as const)))("%s on %s is at least 4.5:1", (t, s) => {
    const fg = tokens[t];
    const bg = tokens[s];
    expect(fg, t).toBeDefined();
    expect(bg, s).toBeDefined();
    expect(contrast(fg as string, bg as string)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("label colors, %s", (_theme, tokens) => {
  it.each(LABEL_COLORS.map((c) => c.id))("--label-%s is at least 4.5:1 on --bg", (id) => {
    const fg = tokens[`--label-${id}`];
    expect(fg).toBeDefined();
    expect(contrast(fg as string, tokens["--bg"] as string)).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("a day outside the shown month, %s", (_theme, tokens) => {
  it("is readable on --bg", () => {
    expect(contrast(tokens["--cal-other"] as string, tokens["--bg"] as string)).toBeGreaterThanOrEqual(4.5);
  });
  it("is grayer than other secondary text", () => {
    const toBg = (t: string) => contrast(tokens[t] as string, tokens["--bg"] as string);
    expect(toBg("--cal-other")).toBeLessThan(toBg("--secondary"));
  });
});

describe.each(THEMES)("a day before today, %s", (_theme, tokens) => {
  // Noah's pick (step 13): dimmed, but darker than other months' days so a past month still lights up.
  it("is readable on --bg and sits between full text and the other-month gray", () => {
    const toBg = (t: string) => contrast(tokens[t] as string, tokens["--bg"] as string);
    expect(toBg("--secondary")).toBeGreaterThanOrEqual(4.5);
    expect(toBg("--secondary")).toBeLessThan(toBg("--text"));
    expect(toBg("--secondary")).toBeGreaterThan(toBg("--cal-other"));
  });
});

describe("the approved light values", () => {
  const light = block(":root {");
  it.each([
    ["--secondary", "#5a5a5a"],
    ["--due-today", "#1f6f55"],
    ["--due-overdue", "#b83328"],
    ["--p4", "#767676"],
    ["--icon", "#3d3d3d"],
  ])("%s is %s", (token, value) => {
    expect(light[token]).toBe(value);
  });
});

describe.each(THEMES)("a selected day, %s", (_theme, tokens) => {
  it.each(["--due-overdue", "--due-today", "--due-tomorrow", "--due-week", "--accent"])(
    "--on-fill is at least 4.5:1 on %s",
    (fill) => {
      expect(contrast(tokens["--on-fill"] as string, tokens[fill] as string)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe("icons", () => {
  it.each(THEMES.slice(1))("are pure white, %s", (_theme, tokens) => {
    expect(tokens["--icon"]).toBe("#ffffff");
  });
});

describe("due date colors", () => {
  it.each(THEMES)("are told apart by when, %s", (_theme, tokens) => {
    const due = ["--due-overdue", "--due-today", "--due-tomorrow", "--due-week", "--due-later"];
    expect(new Set(due.map((t) => tokens[t])).size).toBe(due.length);
  });
});

function blend(fg: string, bg: string, share: number): string {
  const part = (h: string, i: number) => Number.parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const mix = (i: number) => Math.round(part(fg, i) * share + part(bg, i) * (1 - share));
  return `#${[0, 1, 2].map((i) => mix(i).toString(16).padStart(2, "0")).join("")}`;
}

describe.each(THEMES)("an open pill's tint, %s", (_theme, tokens) => {
  const share =
    Number(
      css.match(
        /\.pill-tinted\.chip-btn\.chip-open \{ background: color-mix\(in srgb, currentColor (\d+)%, var\(--bg\)\)/,
      )?.[1],
    ) / 100;
  it("is a share of the color over the card", () => {
    expect(share).toBeGreaterThan(0);
  });
  it.each(["--p1", "--p2-text", "--p3-text"])("keeps %s at least 4.5:1", (t) => {
    const fg = tokens[t] as string;
    expect(contrast(fg, blend(fg, tokens["--bg"] as string, share))).toBeGreaterThanOrEqual(4.5);
  });
});

describe.each(THEMES)("a chosen label's color on its tint, %s", (_theme, tokens) => {
  const bg = tokens["--bg"] as string;
  const row =
    Number(
      css.match(
        /\.label-row\.on\[style\*="color"\] \{ background: color-mix\(in srgb, currentColor (\d+)%/,
      )?.[1],
    ) / 100;
  const pill =
    Number(
      css.match(
        /\.pill-tinted\.chip-btn\.chip-open \{ background: color-mix\(in srgb, currentColor (\d+)%/,
      )?.[1],
    ) / 100;
  it.each(LABEL_COLORS.map((c) => c.id))("--label-%s is at least 4.5:1 on a row and a pill", (id) => {
    const fg = tokens[`--label-${id}`] as string;
    expect(contrast(fg, blend(fg, bg, row))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(fg, blend(fg, bg, pill))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("text that used to miss the rule", () => {
  it("every quick choice has its color, later dates in Keel green", () => {
    expect(css).toMatch(
      /\.quick-later \.menu-label, \.quick-later \.menu-hint \{ color: var\(--accent-text\); \}/,
    );
  });
  it("other-month days aren't faded below it", () => {
    expect(css).not.toMatch(/\.cal-day\.other \{[^}]*opacity/);
  });
  it("a past month still lights up: past days take the darker gray, keep their weight, and give way", () => {
    const rule = css.match(/\.cal-day\.past\s*\{([^}]*)\}/)?.[1];
    expect(rule).toMatch(/color:\s*var\(--secondary\)/);
    expect(rule).not.toMatch(/font-weight|opacity/);
    // Other months' days and the chosen day come later at the same weight, so their colors win.
    const at = (sel: string) => css.indexOf(`${sel} {`);
    expect(at(".cal-day.past")).toBeLessThan(at(".cal-day.other"));
    expect(at(".cal-day.past")).toBeLessThan(at(".cal-day.selected"));
  });
});

describe("quick date choices", () => {
  it.each([
    ["overdue", "--due-overdue"],
    ["today", "--due-today"],
    ["tomorrow", "--due-tomorrow"],
    ["week", "--due-week"],
    ["later", "--accent-text"],
  ])("%s colors its name and its day alike", (bucket, token) => {
    expect(css).toContain(
      `.quick-${bucket} .menu-label, .quick-${bucket} .menu-hint { color: var(${token}); }`,
    );
  });
});

describe("phone tap targets", () => {
  it.each([".search-clear", ".view-toggle", ".tv-toggle", ".btn"])("%s reaches 44pt", (sel) => {
    const touch = css.slice(css.indexOf("/* Tap targets reach 44pt"));
    expect(touch).toContain(`${sel}::after`);
  });
});

describe("the view header", () => {
  const phone = () => css.slice(css.indexOf("/* The phone's header, as iOS draws large titles"));

  it("has a fade below it that comes on once the list goes under it", () => {
    expect(css).toMatch(/\.view-head::after \{[^}]*linear-gradient\(\s*var\(--page-bg\) 14%,/);
    expect(css).toMatch(/\.view-head::after \{[^}]*transform: scaleY\(0\); transition: transform \.2s/);
    expect(css).toContain('.view-head[data-list-under="true"]::after { transform: scaleY(1); }');
  });

  it("is never moved frame by frame or by a scroll-linked animation", () => {
    expect(css).not.toContain("animation-timeline");
    expect(css).not.toMatch(/--(head-collapse|title-move|list-fade)/);
  });

  it("on the phone, is the top bar alone, over the list; the large title starts the list", () => {
    expect(phone()).toMatch(/\.view-head \{[^}]*position: absolute;/);
    expect(phone()).toMatch(/\.list-body \{ padding-top: var\(--head-top\); \}/);
    expect(phone()).toMatch(/\.large-title \{ display: block; height: var\(--title-row\);/);
    expect(css).toContain(".large-title { display: none; }");
  });

  it("a page with no line under its title starts its tasks 12px below it, the large title too", () => {
    expect(css).toContain(
      ".list-body > :is(.task-card, [data-drop-zone], .presence):first-child, .list-body > .large-title:first-child + :is(.task-card, [data-drop-zone], .presence) { margin-top: 12px; }",
    );
  });

  it("Today's date sits under the small title and fades with it, and is only drawn on the phone", () => {
    expect(css).toContain(".head-sub { display: none; }");
    expect(phone()).toMatch(
      /\.view-head \.head-sub \{ display: block;[^}]*opacity: 0; transition: opacity \.2s/,
    );
    expect(phone()).toContain(
      '.view-head[data-title-under="true"] :is(.view-title, .head-sub) { opacity: 1; }',
    );
  });

  it("on the phone, the small title fades in once the large title is under the bar", () => {
    expect(phone()).toMatch(
      /\.view-head \.view-title:not\(\.view-title-edit\) \{[^}]*opacity: 0; transition: opacity \.2s/,
    );
    expect(phone()).toContain(
      '.view-head[data-title-under="true"] :is(.view-title, .head-sub) { opacity: 1; }',
    );
  });
});

describe("lists on touch", () => {
  it("always scroll, however short, so they bounce like a full list", () => {
    expect(css).toContain(
      "@media (pointer: coarse) { .list-scroll > .list-body { min-height: calc(100% + 1px); } }",
    );
  });
});

describe("calendar days on the phone", () => {
  it("reach 44pt beyond their drawn 40", () => {
    expect(css).toMatch(/\.cal-day::after \{ content: ''; position: absolute; inset: -2px; \}/);
  });
});

describe("radii", () => {
  it("has the card, panel and item radii", () => {
    expect(css).toMatch(/--r-card:\s*20px/);
    expect(css).toMatch(/--r-panel:\s*20px/);
    expect(css).toMatch(/--r-item:\s*12px/);
    expect(css).toMatch(/@media \(min-width: 900px\) \{ :root \{ --r-card: 16px; \} \}/);
  });
});

describe("a new-name pill with its picker open", () => {
  // Every rule whose selector names `.pill-new.chip-open`: selector and body.
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...bare.matchAll(/([^{}]*\.pill-new\.chip-open[^{}]*)\{([^}]*)\}/g)].map((m) => ({
    selector: m[1] ?? "",
    body: m[2] ?? "",
  }));

  it("turns its border solid and its text bold, in both cards", () => {
    const rule = rules.find(
      (r) => /border(-style)?:[^;]*solid/.test(r.body) && /font-weight:\s*600/.test(r.body),
    );
    expect(rule).toBeDefined();
    const selectors = (rule?.selector ?? "").split(",").map((s) => s.trim());
    expect(selectors).toContain(".chip-btn.pill-new.chip-open");
    expect(selectors).toContain(".on-keyboard .pill-tinted.chip-btn.pill-new.chip-open");
    expect(rule?.body).toContain("var(--new-");
  });
});

// HIG step 5: tomorrow and P2 shared an amber; tomorrow turned teal (Noah, 2026-11-14).
describe.each(THEMES)("tomorrow's teal, %s", (theme, tokens) => {
  const tomorrow = tokens["--due-tomorrow"] as string;
  const bg = tokens["--bg"] as string;

  it("is the teal labels use", () => {
    expect(tomorrow).toBe(theme === "light" ? "#0b6c7a" : "#4ec3d4");
    expect(tomorrow).toBe(tokens["--label-teal"]);
  });

  // Apart from today, and on a filled pill's tint: "due date colors" and "a filled pill" above.
  it("isn't P2's color", () => {
    expect(tomorrow).not.toBe(tokens["--p2-text"]);
  });

  it("leaves the title at least 4.5:1 over its highlight", () => {
    const share = theme === "light" ? 0.22 : 0.36;
    expect(css).toContain(`--hl-a: ${share * 100}%;`);
    expect(contrast(tokens["--text"] as string, blend(tomorrow, bg, share))).toBeGreaterThanOrEqual(4.5);
  });
});

// HIG step 5: the reminder bell shared tomorrow's teal; reminders turned pink (Noah, 2026-11-14).
describe("the reminder color", () => {
  it("is the pink labels use", () => {
    const decl = readDecls(css).find((d) => d.selector === ":root" && d.prop === "--c-reminder");
    expect(decl?.value).toBe("var(--label-pink)");
  });

  it.each(THEMES)("isn't tomorrow's, today's or P2's, %s", (_theme, tokens) => {
    const pink = tokens["--label-pink"];
    expect(pink).toBeDefined();
    for (const t of ["--due-tomorrow", "--due-today", "--p2-text"]) expect(pink).not.toBe(tokens[t]);
  });
});

// White words on a filled button (Add task, Save): the dark theme's brighter
// accent is only 3.76:1, so the fill has its own token.
describe.each(THEMES)("a filled green button, %s", (_theme, tokens) => {
  const light = block(":root {");
  it.each(["--accent-fill", "--accent-fill-hover"])("white on %s is at least 4.5:1", (t) => {
    const fill = tokens[t] ?? light[t];
    expect(fill, t).toBeDefined();
    expect(contrast("#ffffff", fill as string)).toBeGreaterThanOrEqual(4.5);
  });
  it("is what .btn-add is filled with", () => {
    expect(css).toMatch(/\.btn-add \{ background: var\(--accent-fill\); color: #fff;/);
    expect(css).toMatch(/\.btn-add:hover \{ background: var\(--accent-fill-hover\);/);
  });
});

// The Undo message under a finger: the card, or its Undo button, is tinted.
describe.each(THEMES)("a touched Undo message, %s", (_theme, tokens) => {
  const color = (t: string) => tokens[t] as string;
  it("keeps its text readable on the card", () => {
    expect(css).toContain(
      '.undo-toast[data-pressed="card"] { background: color-mix(in srgb, var(--text) 10%, var(--bg));',
    );
    const card = mix(color("--text"), 0.1, color("--bg"));
    for (const t of ["--text", "--secondary", "--accent-text"])
      expect(contrast(color(t), card), t).toBeGreaterThanOrEqual(4.5);
  });
  it("keeps Undo readable on the button", () => {
    expect(css).toContain(
      '.undo-toast[data-pressed="undo"] .undo-btn { background: color-mix(in srgb, var(--accent-text) 20%, var(--bg));',
    );
    const button = mix(color("--accent-text"), 0.2, color("--bg"));
    expect(contrast(color("--accent-text"), button)).toBeGreaterThanOrEqual(4.5);
  });
});
