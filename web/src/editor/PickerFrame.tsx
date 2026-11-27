// The frame every field picker draws in: the placed popover next to its chip,
// or, where `PickerHost` says so (the task view on the phone), the shared
// sheet titled for the picker. The picker's own classes go on the element
// that holds its content either way, so its styles and the scenarios'
// selectors (`.scheduler`, `.reminder-pop`) find it.
import { type KeyboardEventHandler, type ReactNode, type RefObject, useContext, useRef } from "react";
import { PickerHost } from "../sheets/pickerHost";
import { Sheet } from "../sheets/Sheet";
import { usePlacedPopover } from "./popover";

type FrameProps = {
  /** The sheet's title: what the picker sets. */
  title: string;
  /** The picker's own classes ("menu reminder-pop"), without `popover`. */
  className: string;
  /** Closes the picker (its `setOpen(null)`): the sheet's Done, scrim, Escape and swipe. */
  onClose: () => void;
  /** The popover's element, for a picker that rides the task card (the Scheduler). */
  frameRef?: RefObject<HTMLDivElement | null> | undefined;
  /** The popover's own keys (the Scheduler's Escape); the sheet has its own. */
  onKeyDown?: KeyboardEventHandler<HTMLDivElement> | undefined;
  children: ReactNode;
};

function Placed({ className, frameRef, onKeyDown, children }: Omit<FrameProps, "title" | "onClose">) {
  const own = useRef<HTMLDivElement>(null);
  const ref = frameRef ?? own;
  usePlacedPopover(ref);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape in it is the picker's (the Scheduler closes on it).
    <div ref={ref} className={`popover ${className}`} onKeyDown={onKeyDown}>
      {children}
    </div>
  );
}

export function PickerFrame({ title, onClose, ...placed }: FrameProps) {
  if (!useContext(PickerHost)) return <Placed {...placed} />;
  return (
    <Sheet title={title} onClose={onClose} className="picker-sheet" bodyClassName={placed.className}>
      {placed.children}
    </Sheet>
  );
}
