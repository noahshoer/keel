import type { View } from "../app/view";
import type { EditorValues, Id } from "../bindings";
import { blankValues } from "../core";

/**
 * What a page's "+ Add task" starts with: its project (else the Inbox), today
 * in dated views, the label in a label view.
 */
export function addDefaults(view: View, inbox: Id, today: string): EditorValues {
  return blankValues(
    view.kind === "project" ? view.id : inbox,
    null,
    view.kind === "today" || view.kind === "upcoming" ? today : "",
    view.kind === "label" ? [view.name] : [],
  );
}
