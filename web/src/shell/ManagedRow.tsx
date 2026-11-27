// A project or label row in the sidebar whose long press opens a menu: rename
// in place (NameForm), or delete after the question.
import { type ReactNode, useRef, useState } from "react";
import { openAndFocus } from "./focus";
import type { Ask } from "./listActions";
import { NameForm, type NameNote } from "./NameForm";
import { RowMenu } from "./RowMenu";

export function ManagedRow({
  name,
  count,
  icon,
  iconClass,
  active,
  warning,
  menuId,
  renameNote,
  onOpen,
  onRename,
  onDelete,
}: {
  name: string;
  /** The number beside its name, when it has one. */
  count?: number;
  icon: ReactNode;
  iconClass: string;
  active: boolean;
  /** What Delete asks first. */
  warning: Ask;
  /** `project:<id>` / `label:<id>`. */
  menuId: string;
  /** What the rename form says about a typed name. */
  renameNote?: ((name: string) => NameNote) | undefined;
  onOpen: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  if (renaming) {
    return (
      <NameForm
        icon={icon}
        iconClass={iconClass}
        initial={name}
        placeholder="Name"
        submitText="Save"
        field={input}
        noteFor={renameNote}
        onSubmit={(n) => {
          onRename(n);
          setRenaming(false);
        }}
        onClose={() => setRenaming(false)}
      />
    );
  }
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: same markup as the Dioxus sidebar (div rows).
    // biome-ignore lint/a11y/noStaticElementInteractions: see above.
    <div ref={row} className={active ? "nav-item active" : "nav-item"} data-menu-id={menuId} onClick={onOpen}>
      <span className={`nav-icon ${iconClass}`}>{icon}</span>
      <span className="nav-name">{name}</span>
      {count !== undefined && count > 0 ? <span className="count">{count}</span> : null}
      <RowMenu
        row={row}
        label={name}
        warning={warning}
        onEdit={() => openAndFocus(() => setRenaming(true), input)}
        onDelete={onDelete}
      />
    </div>
  );
}
