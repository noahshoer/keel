// The words for a completed list's range (issue #53). Which tasks a range
// holds, and which ranges a page offers, are keel-core's
// (`views::CompletedRange`, `views::completed_ranges`); this is only copy.
import type { CompletedRange } from "../bindings";

/** The range a page opens on. */
export const DEFAULT_RANGE: CompletedRange = "Week";

/** The menu's label for each range. */
export const RANGE_LABEL: Record<CompletedRange, string> = {
  Week: "Past week",
  Month: "Past month",
  ThreeMonths: "Past 3 months",
  All: "All time",
};

const RANGE_SPAN: Record<CompletedRange, string | null> = {
  Week: "the past week",
  Month: "the past month",
  ThreeMonths: "the past 3 months",
  All: null,
};

/** What an empty completed list says on a project or label page. */
export function emptyCompletedText(range: CompletedRange): string {
  const span = RANGE_SPAN[range];
  return span === null ? "No completed tasks here yet." : `Nothing completed here in ${span}.`;
}
