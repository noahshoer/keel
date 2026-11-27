// The ••• in a project, label or filter page's header: the same popup as a long
// press on its sidebar row. Edit happens on the page (PageEdit).
import { useRef, useState } from "react";
import { ActionPopup, type PopupLead, type PopupStep } from "../shell/ActionPopup";
import { MoreIcon } from "../shell/icons";
import type { Ask } from "../shell/listActions";

export function ViewMenu({
  warning,
  onEdit,
  onDelete,
  lead,
  label,
  className = "icon-btn view-more",
}: {
  warning: Ask;
  onEdit: () => void;
  onDelete: () => void;
  /** An action ahead of Edit and Delete. */
  lead?: PopupLead | undefined;
  /** The button's name, which VoiceOver reads. */
  label: string;
  className?: string;
}) {
  const [step, setStep] = useState<PopupStep>("closed");
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={step !== "closed"}
        onClick={() => setStep((s) => (s === "closed" ? "menu" : "closed"))}
      >
        <MoreIcon />
      </button>
      {step !== "closed" ? (
        <ActionPopup
          anchor={button}
          toggle={button}
          label={label}
          lead={
            lead && {
              ...lead,
              run: () => {
                setStep("closed");
                lead.run();
              },
            }
          }
          step={step}
          setStep={setStep}
          warning={warning}
          onEdit={() => {
            setStep("closed");
            onEdit();
          }}
          onDelete={onDelete}
        />
      ) : null}
    </>
  );
}
