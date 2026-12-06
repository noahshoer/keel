import { expect, it } from "vitest";
import type { Label, SpanKind, TitleSegment } from "../bindings";
import { MIRROR_HOLD, markClass, markStyle, mirrorEnd } from "./titleMarks";

function seg(kind: SpanKind, extra: Partial<TitleSegment> = {}): TitleSegment {
  return { text: "x", kind, level: 0, bucket: null, urgent: false, is_new: false, unknown: false, ...extra };
}

function label(name: string, color: string): Label {
  return { id: name, name, color, item_order: 0, is_favorite: false, is_deleted: false };
}

it("paints a date by its bucket, as the date pill is", () => {
  expect(markClass(seg("Date", { bucket: "Tomorrow" }))).toBe("hl hl-due-tomorrow");
  expect(markClass(seg("Time", { bucket: "ThisWeek" }))).toBe("hl hl-due-week");
  expect(markClass(seg("Date", { bucket: "Overdue" }))).toBe("hl hl-due-overdue");
  expect(markClass(seg("Date"))).toBe("hl hl-due-later");
});

it("paints a priority by its level", () => {
  expect(markClass(seg("Priority", { level: 1 }))).toBe("hl hl-p1");
  expect(markClass(seg("Priority", { level: 4 }))).toBe("hl hl-p4");
});

it("paints a deadline neutral until it is urgent, then red", () => {
  expect(markClass(seg("Deadline"))).toBe("hl hl-deadline");
  expect(markClass(seg("Deadline", { urgent: true }))).toBe("hl hl-deadline hl-urgent");
});

it("gives project, section, repeat and streak their own colors", () => {
  expect(markClass(seg("Project"))).toBe("hl hl-project");
  expect(markClass(seg("Section"))).toBe("hl hl-project");
  expect(markClass(seg("Repeat"))).toBe("hl hl-repeat");
  expect(markClass(seg("Streak"))).toBe("hl hl-streak");
});

it("paints a label in its own color, the accent when it has none or is new", () => {
  const labels = [label("home", "red"), label("plain", "charcoal")];
  expect(markStyle(seg("Label", { text: "@home" }), labels)).toEqual({ "--hl-color": "var(--label-red)" });
  expect(markStyle(seg("Label", { text: "@HOME" }), labels)).toEqual({ "--hl-color": "var(--label-red)" });
  expect(markStyle(seg("Label", { text: "@plain" }), labels)).toBeUndefined();
  expect(markStyle(seg("Label", { text: "@new" }), labels)).toBeUndefined();
  expect(markStyle(seg("Date"), labels)).toBeUndefined();
});

it("marks a name that doesn't exist yet as new, and an unreadable one as unknown", () => {
  const labels = [label("new", "red")];
  const fresh = seg("Label", { text: "@new", is_new: true });
  expect(markClass(fresh)).toContain("hl-new");
  expect(markStyle(fresh, labels)).toBeUndefined();
  expect(markClass(seg("Project", { is_new: true }))).toBe("hl hl-project hl-new");
  expect(markClass(seg("Keyword", { unknown: true }))).toContain("hl-unknown");
  expect(markClass(seg("Label"))).not.toContain("hl-new");
});

// Issue #45: in WebKit a zero-width space after a trailing space that ends at the
// line's edge wraps onto a line of its own, while the textarea hangs the space,
// so the mirror (and the card) kept a second line once the text was back on one.
it("ends the mirror with nothing after text, so a trailing space adds no line", () => {
  expect(mirrorEnd("Call mom every monday at ")).toBe("");
  expect(mirrorEnd("Call mom")).toBe("");
  expect(mirrorEnd("   ")).toBe("");
});

it("holds a line where the text has none: empty, or after a final line break", () => {
  expect(mirrorEnd("")).toBe(MIRROR_HOLD);
  expect(mirrorEnd("first line\n")).toBe(MIRROR_HOLD);
  expect(MIRROR_HOLD).toBe("​");
});
