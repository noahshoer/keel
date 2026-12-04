// The narrow layout's tab bar (HIG step 14, spec
// docs/superpowers/specs/2026-11-29-tab-bar-design.md): which tab each view
// belongs to, where Back goes, and what a tap on a tab shows. These only sort
// views into places on the screen; which projects, labels and filters exist,
// and their counts, come from the loaded data.

import { labelNamed } from "../arrange/place";
import type { Filter, Label, Project } from "../bindings";
import type { View } from "./view";

/** A place in the tab bar: its four tabs, and Search, the round button at its end. */
export type Tab = "inbox" | "today" | "upcoming" | "browse" | "search";

/** The bar's tabs, in order (Search is its own button). */
export const TABS = ["inbox", "today", "upcoming", "browse"] as const;

/** What a tap on the tab already showing does besides showing it. */
export type TabEffect = "none" | "top" | "focus";

/** Where each tab was: Browse keeps its last page (its root, or one opened from it). */
export type TabMemory = { browse: View };

const BROWSE: View = { kind: "browse" };

export function tabOf(v: View): Tab {
  switch (v.kind) {
    case "inbox":
    case "today":
    case "upcoming":
    case "search":
      return v.kind;
    default:
      return "browse";
  }
}

/** Where Back goes from `v`: a page opened from Browse goes back to it; a tab's first page has nowhere. */
export function backOf(v: View): View | null {
  return v.kind === "project" || v.kind === "label" || v.kind === "filter" ? BROWSE : null;
}

/** The memory after showing `v`. */
export function remember(m: TabMemory, v: View): TabMemory {
  return tabOf(v) === "browse" ? { browse: v } : m;
}

/**
 * The memory without a page whose place is gone (`has` looks it up in the
 * loaded projects, labels and filters): a project deleted from its own page
 * leaves Browse at its root, not on an empty page under the old name.
 */
export function forgetGone(m: TabMemory, has: (v: View) => boolean): TabMemory {
  return m.browse.kind === "browse" || has(m.browse) ? m : { browse: BROWSE };
}

/**
 * What a tap on `tab` shows, from `current`. Another tab: where it was (Browse
 * its last page). The tab already showing: Browse on a pushed page goes to its
 * root; otherwise the page scrolls to the top ("top"), or Search focuses its
 * field ("focus").
 */
export function tapTab(m: TabMemory, current: View, tab: Tab): { view: View; effect: TabEffect } {
  if (tabOf(current) !== tab) {
    if (tab === "browse") return { view: m.browse, effect: "none" };
    return { view: { kind: tab }, effect: "none" };
  }
  if (tab === "browse" && current.kind !== "browse") return { view: BROWSE, effect: "none" };
  return { view: current, effect: tab === "search" ? "focus" : "top" };
}

/** The wide layout has no Browse page: there it shows Today. */
export function wideView(v: View): View {
  return v.kind === "browse" ? { kind: "today" } : v;
}

/** Whether the place `v` shows is still in the loaded lists (a project, label or filter can be deleted from its own page). */
export function viewExists(
  v: View,
  lists: {
    projects: Pick<Project, "id">[];
    labels: Pick<Label, "name" | "is_deleted">[];
    filters: Pick<Filter, "id">[];
  },
): boolean {
  switch (v.kind) {
    case "project":
      return lists.projects.some((p) => p.id === v.id);
    case "filter":
      return lists.filters.some((f) => f.id === v.id);
    case "label":
      return labelNamed(lists.labels, v.name) !== undefined;
    default:
      return true;
  }
}
