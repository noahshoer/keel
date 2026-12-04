// The frame every field picker draws in: the placed popover next to its chip,
// or, where `PickerHost` says so (the task view on the phone), the shared
// sheet titled for the picker. The picker's own classes go on the element
// that holds its content either way, so its styles and the scenarios'
// selectors (`.scheduler`, `.reminder-pop`) find it.
import { type ReactNode, type RefObject, useContext, useRef } from "react";
import { PickerHost } from "../sheets/pickerHost";
import { Sheet, type SheetCloser } from "../sheets/Sheet";
import { useLayer } from "../shell/layers";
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
  /**
   * Filled, in a sheet, with its slide close (then `onClose`), so a pick that ends the picker
   * slides it away. The placed popover leaves it empty: its picks close it at once.
   */
  closer?: SheetCloser | undefined;
  children: ReactNode;
};

// The placed popover is a layer, as the sheet is: Escape closes the picker, not the card under it.
function Placed({ className, frameRef, onClose, children }: Omit<FrameProps, "title" | "closer">) {
  const own = useRef<HTMLDivElement>(null);
  const ref = frameRef ?? own;
  usePlacedPopover(ref);
  useLayer(true, onClose);
  return (
    <div ref={ref} className={`popover ${className}`}>
      {children}
    </div>
  );
}

export function PickerFrame({ title, onClose, closer, ...placed }: FrameProps) {
  if (!useContext(PickerHost)) return <Placed onClose={onClose} {...placed} />;
  return (
    <Sheet
      title={title}
      onClose={onClose}
      closer={closer}
      className="picker-sheet"
      bodyClassName={placed.className}
    >
      {placed.children}
    </Sheet>
  );
}
