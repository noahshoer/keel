// The drawer's name form, for adding a project or label and for renaming one:
// the row's icon beside the field, then Cancel and Add (or Save) under it, as
// the filter form has. Return saves (once); Escape anywhere in it, Cancel or a
// click outside leaves without saving. A note under the field says what keel-core found about the
// name (a label that already has it).
import { type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { useCloseOnClickOutside } from "./clickOutside";

/** What the form says about a name: the note, and whether it holds the save back. */
export type NameNote = { text: string; blocks: boolean } | null;

export function NameForm({
  icon,
  iconClass,
  initial = "",
  placeholder,
  submitText,
  field,
  noteFor,
  onSubmit,
  onClose,
}: {
  icon: ReactNode;
  iconClass: string;
  initial?: string;
  placeholder: string;
  submitText: string;
  /** Focused by the caller inside the tap that opened the form. */
  field: RefObject<HTMLInputElement | null>;
  noteFor?: ((name: string) => NameNote) | undefined;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const form = useRef<HTMLFormElement>(null);
  const noteId = useId();
  // One save per form: a second Return before the reload closes it would add twice.
  const sent = useRef(false);
  useCloseOnClickOutside(form, onClose);
  const trimmed = name.trim();
  const note = trimmed && noteFor ? noteFor(trimmed) : null;
  const canSave = trimmed !== "" && !note?.blocks;
  return (
    <form
      ref={form}
      className="project-form name-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!canSave || sent.current) return;
        sent.current = true;
        onSubmit(trimmed);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="name-row">
        <span className={`nav-icon ${iconClass}`}>{icon}</span>
        <input
          ref={field}
          className="project-input"
          placeholder={placeholder}
          aria-label={placeholder}
          aria-describedby={note ? noteId : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {note ? (
        <p id={noteId} className="name-note" aria-live="polite">
          {note.text}
        </p>
      ) : null}
      <div className="confirm-actions">
        <button type="button" className="btn btn-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="btn btn-add" disabled={!canSave}>
          {submitText}
        </button>
      </div>
    </form>
  );
}
