// Menu items shared by the editor's chips and the task view's fields
// (crates/ui/src/editor.rs `priority_items`, `location_items`, `flag_class`).
import type { EditorPick, EditorView, LocationChoice, LocationKind } from "../bindings";
import { priorityName } from "../core";
import { FlagFilledIcon, HashSmallIcon, InboxIcon, SectionSmallIcon } from "../shell/icons";
import type { MenuItem } from "./Menu";
import type { TypedRepeat } from "./RepeatField";
import type { RepeatChoice } from "./Scheduler";

/** A priority's flag colour ("4" is no priority). */
export const flagClass = (priority: string) =>
  ["1", "2", "3"].includes(priority) ? `pri-${priority}` : "pri-4";

let priorityMenu: MenuItem[] | null = null;

/** The priority menu's items, named by keel-core ("No priority" for 4); built once, after the wasm loads. */
export function priorityItems(): MenuItem[] {
  priorityMenu ??= ["1", "2", "3", "4"].map((p) => ({
    value: p,
    label: priorityName(Number(p)),
    icon: <FlagFilledIcon />,
    iconClass: flagClass(p),
    checkedClass: ["1", "2", "3"].includes(p) ? `row-p${p}` : undefined,
  }));
  return priorityMenu;
}

const LOCATION: Record<LocationKind, { icon: React.ReactNode; iconClass: string; indent: boolean }> = {
  Inbox: { icon: <InboxIcon />, iconClass: "loc-inbox", indent: false },
  Project: { icon: <HashSmallIcon />, iconClass: "loc-project", indent: false },
  Section: { icon: <SectionSmallIcon />, iconClass: "loc-section", indent: true },
};

/** The project / section menu's items (`EditorView.locations`). */
export const locationItems = (choices: LocationChoice[]): MenuItem[] =>
  choices.map((c) => ({ value: c.value, label: c.label, ...LOCATION[c.kind] }));

/** The icon of the chosen project or section, for its pill. */
export const locationFace = (choices: LocationChoice[], selected: string) =>
  LOCATION[choices.find((c) => c.value === selected)?.kind ?? "Project"];

/** Whether a project or section was chosen: the Inbox is where a task goes unless told otherwise. */
export const locationChosen = (choices: LocationChoice[], selected: string): boolean =>
  choices.find((c) => c.value === selected)?.kind !== "Inbox";

/** The Repeat menu's items (`EditorView.repeat_options`). */
export const repeatItems = (view: EditorView): MenuItem[] =>
  view.repeat_options.map(([value, label]) => ({ value, label }));

/** The date card's Repeat row and options. */
export const repeatChoice = (
  view: EditorView,
  onPick: (p: EditorPick) => void,
  typed: TypedRepeat,
): RepeatChoice => ({
  items: repeatItems(view),
  selected: view.repeat_selected,
  text: view.repeat_options.find(([value]) => value === view.repeat_selected)?.[1] ?? view.repeat_chip_text,
  onSelect: (value) => onPick({ type: "repeat", value }),
  typed,
});
