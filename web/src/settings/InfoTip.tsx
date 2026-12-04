// An ⓘ beside a setting's name that opens a short note, for what its footer
// leaves out (HIG: footers stay short; longer help sits behind an ⓘ). It shares
// Settings' one open popover, so Escape and the backdrop close it as they close
// the menus.
import { useId, useRef } from "react";
import type { Pop, PopProps } from "../editor/pop";
import { usePlacedPopover } from "../editor/popover";

function Note({ id, title, text }: { id: string; title: string; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  usePlacedPopover(ref);
  return (
    <div ref={ref} id={id} className="popover info-tip" role="note">
      <strong className="info-tip-title">{title}</strong>
      {text}
    </div>
  );
}

export function InfoTip({
  id,
  title,
  text,
  open,
  setOpen,
}: PopProps & {
  id: Exclude<Pop, null>;
  /** The setting it explains, also the note's heading. */
  title: string;
  text: string;
}) {
  const isOpen = open === id;
  const noteId = useId();
  return (
    <span className="chip-wrap">
      <button
        type="button"
        className="info-btn"
        aria-label={`About ${title.toLowerCase()}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? noteId : undefined}
        onClick={() => setOpen(isOpen ? null : id)}
      >
        <span className="info-dot" aria-hidden="true">
          i
        </span>
      </button>
      {isOpen ? <Note id={noteId} title={title} text={text} /> : null}
    </span>
  );
}
