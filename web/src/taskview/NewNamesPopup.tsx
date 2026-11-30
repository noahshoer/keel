// The save prompt for a retyped title that names new projects or labels,
// hung from the task view's title line like the streak's move prompt.

import type { RefObject } from "react";
import type { NewNames } from "../bindings";
import { NewNamesPrompt } from "../editor/NewNamesPrompt";
import { AnchoredPopup } from "../shell/AnchoredPopup";

export function NewNamesPopup({
  anchor,
  names,
  onBack,
  onClose,
  onSave,
}: {
  anchor: RefObject<HTMLElement | null>;
  names: NewNames;
  /** "Back to editing": the typed title stays, unsaved. */
  onBack: () => void;
  /** A tap outside, Escape or a scroll; must keep its identity. */
  onClose: () => void;
  onSave: (unticked: NewNames) => void;
}) {
  return (
    <AnchoredPopup
      anchor={anchor}
      close={onClose}
      className="popover nn-popover"
      role="dialog"
      aria-label="Create these with the task?"
    >
      <NewNamesPrompt names={names} onBack={onBack} onSave={onSave} />
    </AnchoredPopup>
  );
}
