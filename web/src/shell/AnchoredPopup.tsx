// A popup that hangs from something on the page (HIG step 16): its box, on the
// body so nothing it sits in can clip it or move it (a pressed row scales), placed
// and closed by useAnchoredPopup. AnchoredMenu is one holding the shared menu
// (MenuList). The ••• and long-press popups, View options, the sort direction
// menu, Move to…, the move and new-names questions and the desktop filter and
// sort popovers are all one of these.
import { type HTMLAttributes, type ReactNode, type RefObject, useRef } from "react";
import { createPortal } from "react-dom";
import { MenuList } from "./MenuList";
import type { MenuAction } from "./menu";
import { useAnchoredPopup } from "./useAnchoredPopup";

type Anchoring = {
  /** What it hangs from. */
  anchor: RefObject<HTMLElement | null>;
  /** The button that opens it, which closes it by itself (a tap on it isn't outside). */
  toggle?: RefObject<HTMLElement | null> | undefined;
  /** Must keep its identity. */
  close: () => void;
  /** Whether any scroll closes it (the default). */
  closeOnScroll?: boolean;
  /** Whether the tap that closes it is kept from what's underneath (menus: yes; the default is no). */
  swallowOutside?: boolean;
  /** Placed again when this changes (its size does). */
  layoutKey?: unknown;
  className: string;
};

export type AnchoredPopupProps = Anchoring &
  Omit<HTMLAttributes<HTMLDivElement>, "className" | "children"> & { children: ReactNode };

export function AnchoredPopup({
  anchor,
  toggle,
  close,
  closeOnScroll = true,
  swallowOutside = false,
  layoutKey,
  className,
  children,
  ...box
}: AnchoredPopupProps) {
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredPopup({ anchor, popup, toggle, close, layoutKey, closeOnScroll, swallowOutside });
  return createPortal(
    <div ref={popup} className={className} {...box}>
      {children}
    </div>,
    document.body,
  );
}

/** An anchored popup holding the shared menu; the focus goes back to `opener` (its toggle, unless told otherwise) when it closes. */
export function AnchoredMenu({
  label,
  items,
  opener,
  ...popup
}: Omit<AnchoredPopupProps, "children"> & {
  /** The menu's name, which VoiceOver reads. */
  label: string;
  items: MenuAction[];
  opener?: RefObject<HTMLElement | null> | undefined;
}) {
  return (
    <AnchoredPopup swallowOutside {...popup}>
      <MenuList label={label} items={items} close={popup.close} opener={opener ?? popup.toggle} />
    </AnchoredPopup>
  );
}
