// The Make sub-task of… list: a search over the tasks this one can go under
// (keel-core's `parentChoices`), with No parent first for a sub-task. A sheet
// on the phone, which sits on the keyboard; on a wide window it hangs from the
// row or button that opened it.

import { type RefObject, useEffect, useRef, useState } from "react";
import type { Id, Task } from "../bindings";
import { localToday } from "../clock";
import { parentChoices } from "../core";
import { Sheet } from "../sheets/Sheet";
import { AnchoredPopup } from "../shell/AnchoredPopup";
import { useWideLayout } from "../shell/platform";
import type { Locations } from "./locations";

const TITLE = "Make sub-task of";

export function NestPicker({
  anchor,
  task,
  locations: { all, projects, sections },
  onPick,
  close,
}: {
  anchor: RefObject<HTMLElement | null>;
  task: Task;
  locations: Locations;
  /** The new parent, or `null` for the top level. */
  onPick: (parentId: Id | null) => void;
  /** Must keep its identity. */
  close: () => void;
}) {
  const wide = useWideLayout();
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const choices = parentChoices(task.id, query, all, projects, sections, localToday());
  // With a keyboard at hand, type straight away. On the phone the list shows
  // first and a tap on the field raises the keyboard.
  useEffect(() => {
    if (wide) field.current?.focus({ preventScroll: true });
  }, [wide]);
  const pick = (parentId: Id | null) => {
    close();
    onPick(parentId);
  };
  const noParent = task.parent_id !== null && query === "";
  const body = (
    <>
      <input
        ref={field}
        type="search"
        className="label-new"
        placeholder="Search tasks"
        aria-label="Search tasks"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {noParent ? (
        <button type="button" className="menu-item nest-choice" onClick={() => pick(null)}>
          <span className="menu-label">No parent</span>
        </button>
      ) : null}
      {choices.map((c) => (
        <button key={c.id} type="button" className="menu-item nest-choice" onClick={() => pick(c.id)}>
          <span className="menu-label">{c.content}</span>
          <span className="nest-place">{c.place}</span>
        </button>
      ))}
      {choices.length === 0 && !noParent ? <div className="label-empty">No matching tasks</div> : null}
    </>
  );
  // Keeps a click in the portal from reaching the row.
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: only stops the click's bubbling.
    // biome-ignore lint/a11y/noStaticElementInteractions: same.
    <div onClick={(e) => e.stopPropagation()}>
      {wide ? (
        <AnchoredPopup
          anchor={anchor}
          close={close}
          className="popover menu row-menu nest-picker"
          layoutKey={choices.length}
          role="dialog"
          aria-label={TITLE}
        >
          {body}
        </AnchoredPopup>
      ) : (
        <Sheet title={TITLE} onClose={close} className="picker-sheet" bodyClassName="menu nest-picker">
          {body}
        </Sheet>
      )}
    </div>
  );
}
