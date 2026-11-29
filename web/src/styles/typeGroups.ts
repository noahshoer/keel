// Dynamic Type (docs/superpowers/plans/2026-11-13-dynamic-type.md): the root
// font size is the iPhone's body text size, 17px at the default setting. Text
// that you read grows with it; these groups stop at a cap (option B, chosen
// 2026-11-13). Screen rules only: nothing here is about a task.

/** The root at the default text size (iOS "Large"), and on every non-touch device. */
export const ROOT_PX = 17;
/** The first accessibility size (AX1): from here rows reflow. */
export const AX_ROOT_PX = 28;
/** Screen titles stop here (iOS's large title at XXXL). */
export const TITLE_CAP = 40;
/** Row badges, the date under the title, pills, the time wheel and the calendar stop here (about AX1). */
export const TEXT_CAP = 22;
/** Icons in body text stop here. */
export const ICON_CAP = 28;

export type TextSize = { name: string; simctl: string; rootPx: number };

/** iOS's text sizes, smallest first, with the body size each gives the root. */
export const TEXT_SIZES: ReadonlyArray<TextSize> = [
  { name: "xS", simctl: "extra-small", rootPx: 14 },
  { name: "S", simctl: "small", rootPx: 15 },
  { name: "M", simctl: "medium", rootPx: 16 },
  { name: "L", simctl: "large", rootPx: 17 },
  { name: "XL", simctl: "extra-large", rootPx: 19 },
  { name: "XXL", simctl: "extra-extra-large", rootPx: 21 },
  { name: "XXXL", simctl: "extra-extra-extra-large", rootPx: 23 },
  { name: "AX1", simctl: "accessibility-medium", rootPx: 28 },
  { name: "AX2", simctl: "accessibility-large", rootPx: 33 },
  { name: "AX3", simctl: "accessibility-extra-large", rootPx: 40 },
  { name: "AX4", simctl: "accessibility-extra-extra-large", rootPx: 47 },
  { name: "AX5", simctl: "accessibility-extra-extra-extra-large", rootPx: 53 },
];

export type TypeGroup = "title" | "meta" | "pill" | "fixed" | "body";

const cls = (names: string[]) => new RegExp(`\\.(${names.join("|")})(?![\\w-])`);

const TITLE = cls(["view-title", "modal-title", "tv-title"]);
const META = cls([
  "task-when",
  "task-bottom",
  "task-deadline",
  "task-project",
  "task-count",
  "task-subtasks",
  "task-repeat",
  "task-meta",
  "streak",
  "reminder-tag",
  "due",
  "deadline",
  "pill-tag",
  "mark-name",
  "view-sub",
  "tv-crumb",
  "tv-sub-head",
  "tv-streak-best",
  "arrange-sub",
]);
/** A section's count: `.muted` inside a `.section-title` (compound classes allowed). */
const SECTION_COUNT = /\.section-title(?![\w-])[^\s,]*\s+\.muted(?![\w-])/;
const PILL = cls([
  "chip",
  "chip-btn",
  "tv-pill",
  "wheel-item",
  "cal-day",
  "cal-dow",
  "cal-title",
  "sched-row-label",
]);
/** Keeps today's size and never grows: the sidebar's brand, and the tab bar's labels (as iOS's do). */
const FIXED = cls(["brand-name", "tab-label"]);

/** Which cap a rule's text takes, from its selector (a list takes the first group any part is in). */
export function groupOf(selector: string): TypeGroup {
  if (TITLE.test(selector)) return "title";
  if (META.test(selector) || SECTION_COUNT.test(selector)) return "meta";
  if (PILL.test(selector)) return "pill";
  if (FIXED.test(selector)) return "fixed";
  return "body";
}

/** The largest px a group's text reaches; `basePx` is its size at the default. */
export function capOf(group: TypeGroup, basePx: number): number {
  switch (group) {
    case "title":
      return TITLE_CAP;
    case "meta":
    case "pill":
      return TEXT_CAP;
    case "fixed":
      return basePx;
    case "body":
      return Number.POSITIVE_INFINITY;
  }
}
