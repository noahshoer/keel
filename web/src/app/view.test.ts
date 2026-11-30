import { beforeAll, describe, expect, it } from "vitest";
import { loadCoreForTests } from "../test/wasm";
import {
  canShowCompleted,
  emptyText,
  pageKind,
  sameView,
  searchScopeFor,
  showsProject,
  type View,
  viewMotion,
  viewPlace,
  viewSubtitle,
  viewTitle,
} from "./view";

beforeAll(() => {
  loadCoreForTests();
});

const today: View = { kind: "today" };
const inbox: View = { kind: "inbox" };
const search: View = { kind: "search" };
const upcoming: View = { kind: "upcoming" };
const project: View = { kind: "project", id: "p", name: "Home" };
const label: View = { kind: "label", name: "home" };
const filter: View = { kind: "filter", id: "f", name: "Important", query: "p1" };

it("search pushes in and pops out; everything else fades", () => {
  expect(viewMotion(today, search)).toBe("push");
  expect(viewMotion(search, inbox)).toBe("pop");
  expect(viewMotion(today, inbox)).toBe("fade");
  expect(viewMotion(search, search)).toBe("fade");
});

it("a page opened from Browse pushes in and pops back; tab switches fade", () => {
  const browse: View = { kind: "browse" };
  for (const v of [project, label, filter]) {
    expect(viewMotion(browse, v)).toBe("push");
    expect(viewMotion(v, browse)).toBe("pop");
  }
  expect(viewMotion(today, browse)).toBe("fade");
  expect(viewMotion(project, today)).toBe("fade");
  expect(pageKind(browse, "p-inbox")).toBeNull();
});

it("each list view is a page kind keel-core draws; Search isn't one", () => {
  expect(pageKind(inbox, "p-inbox")).toEqual({ kind: "project", id: "p-inbox" });
  expect(pageKind(project, "p-inbox")).toEqual({ kind: "project", id: "p" });
  expect([today, upcoming, label, filter].map((v) => pageKind(v, "p-inbox"))).toEqual([
    { kind: "today" },
    { kind: "upcoming" },
    { kind: "label" },
    { kind: "filter" },
  ]);
  expect(pageKind(search, "p-inbox")).toBeNull();
});

it("titles, subtitles and what each view shows", () => {
  expect([today, upcoming, inbox, project, label, filter, search].map(viewTitle)).toEqual([
    "Today",
    "Upcoming",
    "Inbox",
    "Home",
    "home",
    "Important",
    "Search",
  ]);
  const fri = "2026-10-30";
  expect(viewSubtitle(today, fri)).toBe("Friday 30 Oct");
  expect(viewSubtitle(upcoming, fri)).toBe("Next 14 days");
  expect(viewSubtitle(filter, fri)).toBe("p1");
  expect(viewSubtitle(inbox, fri)).toBe("");
  expect(showsProject(today)).toBe(true);
  expect(showsProject(project)).toBe(false);
});

it("empty states match the Dioxus text", () => {
  expect(emptyText(today)).toEqual(["You're all done for today!", "Enjoy the rest of your day."]);
  expect(emptyText(upcoming)).toEqual([
    "Nothing scheduled.",
    "Tasks with dates in the next two weeks show up here.",
  ]);
  expect(emptyText(filter)).toEqual([
    "No tasks match this filter.",
    "Edit it from the sidebar to widen the query.",
  ]);
  expect(emptyText(inbox)).toEqual(["No tasks yet.", "Add one below."]);
});

it("views compare by content", () => {
  expect(sameView({ kind: "project", id: "p", name: "Home" }, project)).toBe(true);
  expect(sameView(project, { kind: "project", id: "q", name: "Home" })).toBe(false);
  expect(sameView(today, inbox)).toBe(false);
});

describe("viewPlace", () => {
  const home = { kind: "project", id: "p1", name: "Home" } as const;

  it("is the same across a rename", () => {
    expect(viewPlace({ ...home, name: "House" })).toBe(viewPlace(home));
    const filter = { kind: "filter", id: "f1", name: "Soon", query: "today" } as const;
    expect(viewPlace({ ...filter, name: "Next", query: "tomorrow" })).toBe(viewPlace(filter));
  });

  it("differs between views", () => {
    const places = [
      home,
      { kind: "project", id: "p2", name: "Home" },
      { kind: "filter", id: "p1", name: "Home", query: "" },
      { kind: "label", name: "Home" },
      { kind: "today" },
      { kind: "search" },
    ].map((v) => viewPlace(v as View));
    expect(new Set(places).size).toBe(places.length);
  });
});

it("a search opened from a project or label stays inside it; other pages search everything", () => {
  expect(searchScopeFor(project)).toEqual({ kind: "project", id: "p" });
  expect(searchScopeFor(label)).toEqual({ kind: "label", name: "home" });
  for (const v of [today, inbox, upcoming, filter, search]) expect(searchScopeFor(v)).toBeNull();
});

it("which list pages have a completed list comes from keel-core; Search and Browse aren't list pages", () => {
  for (const v of [today, inbox, project, label]) expect(canShowCompleted(v, "inbox-id")).toBe(true);
  for (const v of [upcoming, filter, search, { kind: "browse" } as View])
    expect(canShowCompleted(v, "inbox-id")).toBe(false);
});
