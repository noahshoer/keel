// The popup of a project, label, filter or section: Edit, then Delete (the
// shared menu, MenuList), which asks keel-core's question first in the same
// place. It opens under what it belongs to, or above it near the bottom.
// Portaled, since a sidebar row scales while pressed and a fixed element
// inside it would move with it.
import { type ReactNode, type RefObject, useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "./focus";
import { PencilIcon, TrashSmallIcon } from "./icons";
import type { Ask } from "./listActions";
import { MenuList } from "./MenuList";
import type { MenuAction } from "./menu";
import { useAnchoredPopup } from "./useAnchoredPopup";

export type PopupStep = "closed" | "menu" | "confirm";

/** An action ahead of Edit and Delete, its icon in the accent color (a project's "Add section"). */
export type PopupLead = { label: string; icon: ReactNode; run: () => void };

/**
 * The question: its focus starts on Cancel, the safe answer, and goes back to
 * the ••• (or where it was) when it closes, as the menu step's does.
 */
function ConfirmStep({
  warning,
  back,
  cancel,
  confirm,
}: {
  warning: Ask;
  back: RefObject<HTMLElement | null> | undefined;
  cancel: () => void;
  confirm: () => void;
}) {
  // Asked once as the question opens: each ask is a wasm call over every task.
  const [{ title, detail }] = useState(warning);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, { into: ".btn-cancel", back });
  return (
    <div ref={ref} className="confirm-step">
      <div className="confirm-text">
        <strong className="confirm-title">{title}</strong>
        <span className="confirm-detail">{detail}</span>
      </div>
      <div className="confirm-actions">
        <button type="button" className="btn btn-cancel" onClick={cancel}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={confirm}>
          Delete
        </button>
      </div>
    </div>
  );
}

export function ActionPopup({
  anchor,
  toggle,
  lead,
  step,
  setStep,
  warning,
  onEdit,
  onDelete,
  label,
}: {
  /** What it opens against. */
  anchor: RefObject<HTMLElement | null>;
  /** The button that opens it, which closes it by itself and gets the focus back. */
  toggle?: RefObject<HTMLElement | null>;
  lead?: PopupLead | undefined;
  step: Exclude<PopupStep, "closed">;
  setStep: (step: PopupStep) => void;
  /** keel-core's question, which Delete asks first. */
  warning: Ask;
  onEdit: () => void;
  onDelete: () => void;
  /** The menu's name, which VoiceOver reads. */
  label: string;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setStep("closed"), [setStep]);
  useAnchoredPopup({ anchor, popup, toggle, close, layoutKey: step });

  const items: MenuAction[] = [
    ...(lead ? [{ kind: "lead", ...lead } satisfies MenuAction] : []),
    { kind: "action", label: "Edit", icon: <PencilIcon />, run: onEdit },
    { kind: "destructive", label: "Delete", icon: <TrashSmallIcon />, run: () => setStep("confirm") },
  ];

  return createPortal(
    // biome-ignore lint/a11y/useKeyWithClickEvents: only keeps a click in the portal from reaching the row.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above.
    <div ref={popup} className="popover menu row-menu action-menu" onClick={(e) => e.stopPropagation()}>
      {step === "menu" ? (
        <MenuList label={label} items={items} close={close} opener={toggle} />
      ) : (
        <ConfirmStep
          warning={warning}
          back={toggle}
          cancel={close}
          confirm={() => {
            close();
            onDelete();
          }}
        />
      )}
    </div>,
    document.body,
  );
}
