// Which list the main pane shows, and the screen's rules per view: title,
// subtitle, empty text, motion, and which kind of page keel-core draws
// (crates/ui/src/main.rs `View`, `view_motion`, `MainPane`). How a page
// groups its tasks into cards is keel-core's (`pageCards`).
import type { Id, PageKind, SearchScope } from "../bindings";
import { daySubtitle, hasCompletedList } from "../core";

export type View =
  | { kind: "inbox" }
  | { kind: "today" }
  | { kind: "upcoming" }
  | { kind: "project"; id: Id; name: string }
  | { kind: "label"; name: string }
  | { kind: "filter"; id: Id; name: string; query: string }
  | { kind: "search" }
  // The narrow layout's Browse tab: projects, labels and filters, with Settings in its header (app/tabs.ts).
  | { kind: "browse" };

export type Motion = "fade" | "push" | "pop" | "still";

/** What a search opened from `v` stays inside: a project's or a label's tasks. Other pages search everything. */
export function searchScopeFor(v: View): SearchScope | null {
  if (v.kind === "project") return { kind: "project", id: v.id };
  if (v.kind === "label") return { kind: "label", name: v.name };
  return null;
}

/** How many days Upcoming shows. */
export const UPCOMING_DAYS = 14;

/** A stable string for a view (React keys, equality). */
export function viewKey(v: View): string {
  switch (v.kind) {
    case "project":
      return `project:${v.id}:${v.name}`;
    case "label":
      return `label:${v.name}`;
    case "filter":
      return `filter:${v.id}:${v.name}:${v.query}`;
    default:
      return v.kind;
  }
}

/** Which view this is across a rename or an edit, unlike `viewKey`: what keeps its scroll. */
export function viewPlace(v: View): string {
  return v.kind === "project" || v.kind === "filter" ? `${v.kind}:${v.id}` : viewKey(v);
}

export function sameView(a: View, b: View): boolean {
  return viewKey(a) === viewKey(b);
}

/** The kind of list a view is, for keel-core's `pageCards` (which picks how it draws its cards); Search has none. */
export function pageKind(v: View, inbox: Id): PageKind | null {
  switch (v.kind) {
    case "inbox":
      return { kind: "project", id: inbox };
    case "project":
      return { kind: "project", id: v.id };
    case "today":
    case "upcoming":
    case "label":
    case "filter":
      return { kind: v.kind };
    case "search":
    case "browse":
      return null;
  }
}

/**
 * Search slides in over the page and back out, like an iOS push / pop, and so
 * does a page opened from Browse; everything else fades.
 */
export function viewMotion(from: View, to: View): "fade" | "push" | "pop" {
  const a = from.kind === "search";
  const b = to.kind === "search";
  if (!a && b) return "push";
  if (a && !b) return "pop";
  const opened = (v: View) => v.kind === "project" || v.kind === "label" || v.kind === "filter";
  if (from.kind === "browse" && opened(to)) return "push";
  if (opened(from) && to.kind === "browse") return "pop";
  return "fade";
}

export function viewTitle(v: View): string {
  switch (v.kind) {
    case "today":
      return "Today";
    case "upcoming":
      return "Upcoming";
    case "inbox":
      return "Inbox";
    case "search":
      return "Search";
    case "browse":
      return "Browse";
    default:
      return v.name;
  }
}

/** `today` is `YYYY-MM-DD` (the Today subtitle's text is keel-core's). */
export function viewSubtitle(v: View, today: string): string {
  switch (v.kind) {
    case "today":
      return daySubtitle(today);
    case "upcoming":
      return `Next ${UPCOMING_DAYS} days`;
    case "filter":
      return v.query;
    default:
      return "";
  }
}

/**
 * Whether a list page offers Show completed (View options): keel-core's rule
 * (`page::has_completed_list`). Search and Browse aren't list pages; Search
 * has its own completed toggle.
 */
export function canShowCompleted(v: View, inbox: Id): boolean {
  const kind = pageKind(v, inbox);
  return kind !== null && hasCompletedList(kind);
}

/** Views that mix projects name each row's project. */
export function showsProject(v: View): boolean {
  return v.kind === "today" || v.kind === "upcoming" || v.kind === "label" || v.kind === "filter";
}

export function emptyText(v: View): [string, string] {
  switch (v.kind) {
    case "today":
      return ["You're all done for today!", "Enjoy the rest of your day."];
    case "upcoming":
      return ["Nothing scheduled.", "Tasks with dates in the next two weeks show up here."];
    case "filter":
      return ["No tasks match this filter.", "Edit it from the sidebar to widen the query."];
    default:
      return ["No tasks yet.", "Add one below."];
  }
}
