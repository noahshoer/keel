// The collapsed "+ Add task" row; a tap opens a quick-add editor that stays
// open after each add (crates/ui/src/editor.rs `AddTask`, no-glass path).
// The editor's title is focused inside the tap, so iOS raises the keyboard.
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import type { EditorValues, Label, Project, Section } from "../bindings";
import { localToday } from "../clock";
import { AddRow } from "../lists/AddRow";
import { isTouch } from "../shell/device";
import { closeAndReturn } from "../shell/focus";
import { PlusIcon } from "../shell/icons";
import { addFromEditor } from "./save";
import { TaskEditor } from "./TaskEditor";

export function AddTask({
  defaults,
  projects,
  sections,
  labels,
  main = false,
  openNow = false,
  onOpened,
  onChanged,
}: {
  /** What a new task starts with (the view's project, date or label). */
  defaults: EditorValues;
  projects: Project[];
  sections: Section[];
  labels: Label[];
  /** The view's own row (`view-add`), as opposed to a section's. */
  main?: boolean;
  /** Opens the editor without a tap (the Add Task widget); `onOpened` says it did. */
  openNow?: boolean;
  onOpened?: (() => void) | undefined;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const [touch] = useState(isTouch);
  const title = useRef<HTMLTextAreaElement>(null);
  // The view's own row also gets a round button floating over the page, in the
  // `.content` that holds the list (a section's row doesn't).
  const anchor = useRef<HTMLSpanElement>(null);
  const [page, setPage] = useState<Element | null>(null);
  useLayoutEffect(() => {
    setPage(main ? (anchor.current?.closest(".content") ?? null) : null);
  }, [main]);
  // Inside the tap, so iOS raises the keyboard.
  const openEditor = () => {
    flushSync(() => setOpen(true));
    title.current?.focus();
  };
  // keel-ios lets a focus outside a tap raise the keyboard (PageFocus.swift).
  useLayoutEffect(() => {
    if (!openNow) return;
    if (open) {
      title.current?.focus();
      onOpened?.();
    } else setOpen(true);
  }, [openNow, open, onOpened]);
  const rowClass = main ? "add-task-row view-add" : "add-task-row";
  if (!open) {
    return (
      <>
        <AddRow ref={row} className={rowClass} label="Add task" onClick={openEditor} />
        {main ? <span ref={anchor} hidden /> : null}
        {page !== null
          ? createPortal(
              <button type="button" className="fab" aria-label="New task" onClick={openEditor}>
                <PlusIcon size={26} />
              </button>,
              page,
            )
          : null}
      </>
    );
  }
  const editor = (
    <TaskEditor
      initial={defaults}
      projects={projects}
      sections={sections}
      labels={labels}
      submitText="Add task"
      onSubmit={(v) => {
        addFromEditor(v, projects, sections, labels, localToday()).then(onChanged, onChanged);
      }}
      onCancel={(by) => closeAndReturn(() => setOpen(false), row, by)}
      onChanged={onChanged}
      titleRef={title}
    />
  );
  // On touch the card leaves for the keyboard (portaled to body), so its row
  // stays behind, inert under the dim layer: otherwise the list below would
  // close up while the card is open and open again when it closes.
  if (!touch) return editor;
  return (
    <>
      <AddRow ref={row} className={rowClass} label="Add task" inert aria-hidden="true" />
      {editor}
    </>
  );
}

/**
 * The add card on its own, open from the start: the Add Task widget's, which
 * doesn't wait for its page to load (app/App.tsx). Touch only, where the card
 * is above the page and not in it.
 */
export function AddCard({
  defaults,
  projects,
  sections,
  labels,
  onClose,
  onChanged,
}: {
  defaults: EditorValues;
  projects: Project[];
  sections: Section[];
  labels: Label[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const title = useRef<HTMLTextAreaElement>(null);
  // keel-ios lets a focus outside a tap raise the keyboard (PageFocus.swift).
  useLayoutEffect(() => title.current?.focus(), []);
  return (
    <TaskEditor
      initial={defaults}
      projects={projects}
      sections={sections}
      labels={labels}
      submitText="Add task"
      onSubmit={(v) => {
        addFromEditor(v, projects, sections, labels, localToday()).then(onChanged, onChanged);
      }}
      onCancel={onClose}
      onChanged={onChanged}
      titleRef={title}
    />
  );
}
