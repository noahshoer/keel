import { beforeAll, describe, expect, it } from "vitest";
import * as fx from "../ipc/fixtures";
import { loadCoreForTests } from "../test/wasm";
import {
  hiddenCount,
  INBOX_LOCATION,
  locationsOf,
  placeOf,
  ringDash,
  rowLocation,
  rowLocationOf,
  showsSectionHeads,
  subtaskState,
} from "./rowLayout";

beforeAll(() => {
  loadCoreForTests();
});

describe("subtaskState", () => {
  it.each([
    [0, 4, "none"],
    [2, 5, "some"],
    [3, 3, "all"],
  ] as const)("%i of %i is %s", (done, total, want) => {
    expect(subtaskState({ done, total })).toBe(want);
  });
});

describe("ringDash", () => {
  it("fills the ring's edge by the share done", () => {
    expect(ringDash({ done: 2, total: 5 })).toBe("241 603");
  });
});

describe("hiddenCount", () => {
  it("counts the labels that start past the visible edge", () => {
    expect(hiddenCount([0, 40, 110, 140], 100)).toBe(2);
    expect(hiddenCount([0, 40], 100)).toBe(0);
    expect(hiddenCount([0, 110, 220], 100)).toBe(2);
  });

  it("counts a label with too little showing to read", () => {
    expect(hiddenCount([0, 40, 90], 100)).toBe(1);
    expect(hiddenCount([0, 40, 70], 100)).toBe(0);
  });

  it("always leaves the first label showing", () => {
    expect(hiddenCount([0], 0)).toBe(0);
    expect(hiddenCount([0, 10], 0)).toBe(1);
  });
});

describe("locationsOf", () => {
  const inbox = fx.projects.find((p) => p.is_inbox);
  const other = fx.projects.find((p) => !p.is_inbox);
  const base = fx.tasks[0];
  if (!inbox || !other || !base) throw new Error("fixtures");

  it("names the project, and the section when there is one", () => {
    const section = fx.sections.find((s) => s.project_id === other.id);
    const inSection = { ...base, id: "a", project_id: other.id, section_id: section?.id ?? null };
    const plain = { ...base, id: "b", project_id: other.id, section_id: null };
    const map = locationsOf([inSection, plain], fx.projects, fx.sections);
    expect(map.get("a")).toEqual({ project: other.name, section: section?.name ?? null });
    expect(map.get("b")).toEqual({ project: other.name, section: null });
  });

  it("falls back to the Inbox's name for a project it can't find", () => {
    const lost = { ...base, id: "c", project_id: "gone", section_id: null };
    expect(locationsOf([lost], fx.projects, fx.sections).get("c")).toEqual({
      project: inbox.name,
      section: null,
    });
  });
});

describe("rowLocation", () => {
  const chores = { project: "Home", section: "Chores" };
  const loose = { project: "Home", section: null };

  it("pages that mix projects name the project and section", () => {
    expect(rowLocation(chores, { names: true, sectionHeads: false })).toEqual({
      name: "Home",
      sub: "Chores",
    });
    expect(rowLocation(chores, { names: true, sectionHeads: true })).toEqual({ name: "Home", sub: "Chores" });
    expect(rowLocation(loose, { names: true, sectionHeads: true })).toEqual({ name: "Home", sub: null });
  });

  it("a project's own page with its section headers names neither", () => {
    expect(rowLocation(chores, { names: false, sectionHeads: true })).toBeNull();
    expect(rowLocation(loose, { names: false, sectionHeads: true })).toBeNull();
  });

  it("a project page headed by something else keeps the row's section", () => {
    expect(rowLocation(chores, { names: false, sectionHeads: false })).toEqual({ name: "Chores", sub: null });
    expect(rowLocation(loose, { names: false, sectionHeads: false })).toBeNull();
  });
});

describe("placeOf", () => {
  it("names the project, with the section after it", () => {
    expect(placeOf({ project: "Home", section: "Chores" })).toEqual({ name: "Home", sub: "Chores" });
    expect(placeOf(INBOX_LOCATION)).toEqual({ name: "Inbox", sub: null });
  });
});

describe("showsSectionHeads", () => {
  it("a page as it comes, or ordered and filtered only, keeps its section headers", () => {
    expect(showsSectionHeads([])).toBe(true);
  });
  it("headings by section are the section headers", () => {
    expect(showsSectionHeads(["section"])).toBe(true);
    expect(showsSectionHeads(["priority", "section"])).toBe(true);
  });
  it("headings by anything else replace them", () => {
    expect(showsSectionHeads(["priority"])).toBe(false);
    expect(showsSectionHeads(["due_date", "label"])).toBe(false);
  });
});

describe("rowLocationOf", () => {
  const locations = new Map([["t1", { project: "Home", section: "Chores" }]]);
  it("looks the task up and applies the page's rule", () => {
    expect(rowLocationOf(locations, "t1", { names: true, sectionHeads: true })).toEqual({
      name: "Home",
      sub: "Chores",
    });
    expect(rowLocationOf(locations, "t1", { names: false, sectionHeads: true })).toBeNull();
  });
  it("a task it can't find is in the Inbox", () => {
    expect(rowLocationOf(locations, "nope", { names: true, sectionHeads: true })).toEqual({
      name: "Inbox",
      sub: null,
    });
  });
});
