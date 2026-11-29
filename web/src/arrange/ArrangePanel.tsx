// The shell of the filter and sort panels: the shared bottom sheet under
// 900px (sheets/Sheet.tsx), a popover hanging from its header button from
// 900px up. Both have the same title row: the action leading, the title,
// Done trailing (HIG step 10, option A).
import { type ReactNode, type RefObject, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Sheet, type SheetAction, SheetHead } from "../sheets/Sheet";
import { useWideLayout } from "../shell/platform";
import { useAnchoredPopup } from "../shell/useAnchoredPopup";

type ArrangePanelProps = {
  title: string;
  /** Clear, Reset: leading in the title row. */
  leading: SheetAction;
  /** The header button it opens from. */
  anchor: RefObject<HTMLElement | null>;
  /** Called once, however it closes (Done, the scrim, Escape, a swipe, a click outside). Must keep its identity. */
  onClose: () => void;
  /** The popover is placed again when this changes (its content's size does). */
  layoutKey?: unknown;
  /** Filled with how the panel closes itself (the sheet slides first), for content that closes it. */
  closer?: { current: (() => void) | null } | undefined;
  children: ReactNode;
};

function Popover(props: ArrangePanelProps) {
  const popup = useRef<HTMLDivElement>(null);
  const titleId = useId();
  if (props.closer) props.closer.current = props.onClose;
  // Not on a scroll: the panel scrolls itself, and the list behind it re-flows as a filter is typed.
  useAnchoredPopup({
    anchor: props.anchor,
    popup,
    toggle: props.anchor,
    close: props.onClose,
    layoutKey: props.layoutKey,
    closeOnScroll: false,
  });
  return createPortal(
    <div ref={popup} className="arrange-panel arrange-popover" role="dialog" aria-labelledby={titleId}>
      <SheetHead title={props.title} titleId={titleId} leading={props.leading} onDone={props.onClose} />
      {props.children}
    </div>,
    // On the body, outside the header's own layers, so the add button can't draw over it.
    document.body,
  );
}

export function ArrangePanel(props: ArrangePanelProps) {
  return useWideLayout() ? (
    <Popover {...props} />
  ) : (
    <Sheet
      title={props.title}
      leading={props.leading}
      onClose={props.onClose}
      closer={props.closer}
      className="arrange-panel"
    >
      {props.children}
    </Sheet>
  );
}
