// The # / @ list for a title field (issue #38): where the caret is, whether the
// list was dismissed, which row is chosen, and what a pick does. Which names
// match and the title each leaves are keel-core's (`titleSuggestions`).
import { type KeyboardEvent, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { EditorValues, Label, Project, Section, Suggestion } from "../bindings";
import { titleSuggestions } from "../core";
import { SuggestList } from "./SuggestList";

export function useSuggestions({
  values,
  projects,
  sections,
  labels,
  today,
  field,
  closed = false,
  onPick,
}: {
  /** The title being typed, with its kept-plain phrases. */
  values: EditorValues;
  projects: Project[];
  sections: Section[];
  labels: Label[];
  today: string;
  field: RefObject<HTMLTextAreaElement | null>;
  /** Something else is open over the field. */
  closed?: boolean;
  /** Puts the picked title in the field. */
  onPick: (title: string) => void;
}): {
  list: ReactNode;
  /** The field's caret, `null` while it has none or a selection. */
  onCaret: (caret: number | null) => void;
  /** True when the key was the list's. */
  onKey: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean;
} {
  const [caret, setCaret] = useState<number | null>(null);
  // The `#` or `@` (by its place) whose list is shut: dismissed, or picked from.
  const [shut, setShut] = useState<number | null>(null);
  // The chosen row, for the list it was chosen in.
  const [moved, setMoved] = useState<{ list: string; row: number } | null>(null);
  // Where the caret goes once a picked title is in the field.
  const caretAfter = useRef<number | null>(null);
  useLayoutEffect(() => {
    const at = caretAfter.current;
    if (at === null || !field.current) return;
    caretAfter.current = null;
    field.current.setSelectionRange(at, at);
  });

  // The word is gone: a new one at the same place gets its list.
  if (shut !== null && !/[#@]/.test(values.content[shut] ?? "")) setShut(null);

  const found =
    caret === null || closed ? null : titleSuggestions(values, projects, sections, labels, today, caret);
  const open = found !== null && found.at !== shut;
  const listKey = open ? `${found.at}:${found.items.map((i) => i.name).join("\n")}` : "";
  const row = moved?.list === listKey ? moved.row : open && found.preselect ? 0 : -1;

  const pick = (item: Suggestion) => {
    if (!found) return;
    setShut(found.at);
    caretAfter.current = item.caret;
    setCaret(item.caret);
    onPick(item.title);
    field.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || e.nativeEvent.isComposing) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const next = e.key === "ArrowDown" ? row + 1 : row - 1;
      setMoved({ list: listKey, row: Math.max(0, Math.min(next, found.items.length - 1)) });
    } else if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
      const item = found.items[row];
      if (!item) return false;
      pick(item);
    } else return false;
    e.preventDefault();
    return true;
  };

  return {
    list: open ? (
      <SuggestList
        found={found}
        row={row}
        typed={values.content}
        onPick={pick}
        onDismiss={() => setShut(found.at)}
      />
    ) : null,
    onCaret: setCaret,
    onKey,
  };
}
