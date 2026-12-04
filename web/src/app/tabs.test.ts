import { describe, expect, it } from "vitest";
import {
  backOf,
  forgetGone,
  remember,
  TABS,
  type TabMemory,
  tabOf,
  tapTab,
  viewExists,
  wideView,
} from "./tabs";
import type { View } from "./view";

const browse: View = { kind: "browse" };
const project: View = { kind: "project", id: "p1", name: "E2E" };
const label: View = { kind: "label", name: "finance" };
const filter: View = { kind: "filter", id: "f1", name: "Soon", query: "today" };
const search: View = { kind: "search" };
const fresh: TabMemory = { browse };

describe("tabOf", () => {
  it("puts each view in its place", () => {
    expect(tabOf({ kind: "inbox" })).toBe("inbox");
    expect(tabOf({ kind: "today" })).toBe("today");
    expect(tabOf({ kind: "upcoming" })).toBe("upcoming");
    for (const v of [browse, project, label, filter]) expect(tabOf(v)).toBe("browse");
    expect(tabOf(search)).toBe("search");
  });
  it("the bar has four tabs; Search is its own button", () => {
    expect(TABS).toEqual(["inbox", "today", "upcoming", "browse"]);
  });
});

describe("backOf", () => {
  it("a page opened from Browse goes back to Browse", () => {
    for (const v of [project, label, filter]) expect(backOf(v)).toEqual(browse);
  });
  it("a tab's first page has nothing to go back to", () => {
    for (const v of [{ kind: "inbox" }, { kind: "today" }, { kind: "upcoming" }, browse, search] as View[])
      expect(backOf(v)).toBeNull();
  });
});

describe("remember", () => {
  it("Browse remembers its last page", () => {
    expect(remember(fresh, project)).toEqual({ browse: project });
    expect(remember({ browse: project }, browse)).toEqual({ browse });
  });
  it("other tabs leave it alone", () => {
    const m = { browse: label };
    expect(remember(m, { kind: "today" })).toBe(m);
    expect(remember(m, search)).toBe(m);
  });
});

describe("tapTab", () => {
  it("another list tab goes to it", () => {
    expect(tapTab(fresh, { kind: "today" }, "inbox")).toEqual({ view: { kind: "inbox" }, effect: "none" });
    expect(tapTab(fresh, project, "upcoming")).toEqual({ view: { kind: "upcoming" }, effect: "none" });
  });
  it("Browse from elsewhere returns to its last page", () => {
    expect(tapTab({ browse: project }, { kind: "today" }, "browse")).toEqual({
      view: project,
      effect: "none",
    });
    expect(tapTab(fresh, search, "browse")).toEqual({ view: browse, effect: "none" });
  });
  it("Browse again on a pushed page goes to its root", () => {
    expect(tapTab({ browse: label }, label, "browse")).toEqual({ view: browse, effect: "none" });
  });
  it("the current list tab, or Browse at its root, scrolls to the top", () => {
    expect(tapTab(fresh, { kind: "today" }, "today")).toEqual({ view: { kind: "today" }, effect: "top" });
    expect(tapTab(fresh, browse, "browse")).toEqual({ view: browse, effect: "top" });
  });
  it("Search opens Search; again, it focuses the field", () => {
    expect(tapTab(fresh, { kind: "today" }, "search")).toEqual({ view: search, effect: "none" });
    expect(tapTab(fresh, search, "search")).toEqual({ view: search, effect: "focus" });
  });
});

describe("wideView", () => {
  it("Browse doesn't exist on the wide layout: it shows Today", () => {
    expect(wideView(browse)).toEqual({ kind: "today" });
  });
  it("every other view stays", () => {
    for (const v of [project, search, { kind: "inbox" }] as View[]) expect(wideView(v)).toBe(v);
  });
});

describe("forgetGone", () => {
  it("Browse forgets a page whose place is gone (deleted from its own page, say)", () => {
    expect(forgetGone({ browse: project }, () => false)).toEqual({ browse });
  });
  it("keeps a page whose place is still there, and its root always", () => {
    const m = { browse: label };
    expect(forgetGone(m, () => true)).toBe(m);
    expect(forgetGone(fresh, () => false)).toBe(fresh);
  });
});

describe("viewExists", () => {
  const lists = {
    projects: [{ id: "p1" }],
    labels: [
      { name: "Finance", is_deleted: false },
      { name: "old", is_deleted: true },
    ],
    filters: [{ id: "f1" }],
  };
  it("finds a project, a filter and a label (any case) that are still there", () => {
    expect(viewExists(project, lists)).toBe(true);
    expect(viewExists(filter, lists)).toBe(true);
    expect(viewExists(label, lists)).toBe(true);
  });
  it("misses one that's gone, a deleted label included", () => {
    expect(viewExists({ kind: "project", id: "p2", name: "X" }, lists)).toBe(false);
    expect(viewExists({ kind: "label", name: "old" }, lists)).toBe(false);
    expect(viewExists({ kind: "filter", id: "f9", name: "Y", query: "" }, lists)).toBe(false);
  });
  it("the tabs' own places always exist", () => {
    for (const v of [browse, search, { kind: "today" }] as View[]) expect(viewExists(v, lists)).toBe(true);
  });
});
