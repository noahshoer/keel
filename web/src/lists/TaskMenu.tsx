// What a long press (or a right click) on a task opens: add a sub-task, its
// streak when it repeats, Move to…, and Delete last (the shared menu,
// MenuList). It opens under the row, or above it near the bottom; the row is
// lifted out of the dimmed page (`.lifted`).
import { type RefObject, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRightIcon, FireIcon, SubtaskIcon, TrashSmallIcon } from "../shell/icons";
import { MenuList } from "../shell/MenuList";
import { type MenuAction, when } from "../shell/menu";
import { useAnchoredPopup } from "../shell/useAnchoredPopup";

export function TaskMenu({
  anchor,
  label,
  recurring,
  onAddSubtask,
  onStreak,
  onMove,
  onDelete,
  close,
}: {
  anchor: RefObject<HTMLElement | null>;
  /** The task's name: the menu's name for VoiceOver. */
  label: string;
  /** Streak is for repeating tasks. */
  recurring: boolean;
  onAddSubtask: () => void;
  onStreak: () => void;
  /** Opens the Move to… list. */
  onMove: (() => void) | undefined;
  onDelete: () => void;
  /** Must keep its identity. */
  close: () => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredPopup({ anchor, popup, close });
  const choose = (act: () => void) => () => {
    close();
    act();
  };
  const items: MenuAction[] = [
    { kind: "action", label: "Add sub-task", icon: <SubtaskIcon />, run: choose(onAddSubtask) },
    ...when(recurring, { kind: "action", label: "Streak", icon: <FireIcon />, run: choose(onStreak) }),
    // Narrowed here: `when` can't tell TypeScript that onMove is set.
    ...(onMove
      ? [
          {
            kind: "action",
            label: "Move to…",
            icon: <ArrowRightIcon />,
            run: choose(onMove),
          } satisfies MenuAction,
        ]
      : []),
    { kind: "destructive", label: "Delete", icon: <TrashSmallIcon />, run: choose(onDelete) },
  ];
  return createPortal(
    // biome-ignore lint/a11y/useKeyWithClickEvents: only keeps a click in the portal from reaching the row.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above.
    <div
      ref={popup}
      className="popover menu row-menu action-menu task-menu"
      onClick={(e) => e.stopPropagation()}
    >
      <MenuList label={label} items={items} close={close} />
    </div>,
    document.body,
  );
}
