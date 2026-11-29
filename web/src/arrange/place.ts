// Which saved arrangement belongs to the page being shown. Only the lookup is
// here; what an arrangement does to the tasks is keel-core's (`arrange`).

import type { Loaded } from "../app/load";
import type { View } from "../app/view";
import type { Arrangement, PlacedArrangement, ViewPlace } from "../bindings";
import { arrangementFlags } from "../core";

export const NO_ARRANGEMENT: Arrangement = { filter: "", groups: [], order: [] };

/** null for Search and Browse, and for a label page whose name has no label row. */
export function placeOf(view: View, loaded: Pick<Loaded, "inbox" | "labels">): ViewPlace | null {
  switch (view.kind) {
    case "inbox":
      return { kind: "project", id: loaded.inbox.id };
    case "today":
      return { kind: "today" };
    case "upcoming":
      return { kind: "upcoming" };
    case "project":
      return { kind: "project", id: view.id };
    case "filter":
      return { kind: "filter", id: view.id };
    case "label": {
      const label = labelNamed(loaded.labels, view.name);
      return label ? { kind: "label", id: label.id } : null;
    }
    case "search":
    case "browse":
      return null;
  }
}

export const samePlace = (a: ViewPlace, b: ViewPlace): boolean =>
  a.kind === b.kind && (a.kind === "today" || a.kind === "upcoming" || ("id" in b && a.id === b.id));

/** The page's saved arrangement, or `NO_ARRANGEMENT`. */
export function arrangementOf(place: ViewPlace | null, all: PlacedArrangement[]): Arrangement {
  if (!place) return NO_ARRANGEMENT;
  return all.find((p) => samePlace(p.place, place))?.arrangement ?? NO_ARRANGEMENT;
}

/** Whether it filters the page (a blank filter doesn't): keel-core's `Arrangement::flags`. */
export const hasFilter = (a: Arrangement): boolean => arrangementFlags(a).filtered;

/** Whether it groups or orders the page. */
export const hasSort = (a: Arrangement): boolean => arrangementFlags(a).sorted;

/** Whether the arrangement changes the page at all. */
export const isArranged = (a: Arrangement): boolean => {
  const { filtered, sorted } = arrangementFlags(a);
  return filtered || sorted;
};

/** The label row a label page's name stands for (names match regardless of case), if it still exists. */
export function labelNamed<L extends { name: string; is_deleted: boolean }>(
  labels: L[],
  name: string,
): L | undefined {
  const n = name.toLowerCase();
  return labels.find((l) => !l.is_deleted && l.name.toLowerCase() === n);
}
