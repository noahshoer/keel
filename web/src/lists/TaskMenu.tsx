// What a long press (or a right click) on a task opens: postpone it, add a sub-task, its
// streak when it repeats, Move to…, Make sub-task of…, and Delete last (the shared menu,
// MenuList). It opens under the row, or above it near the bottom; the row is
// lifted out of the dimmed page (`.lifted`).

import type { RefObject } from "react";
import { AnchoredMenu } from "../shell/AnchoredPopup";
import {
  ArrowRightIcon,
  FireIcon,
  NestIcon,
  PostponeIcon,
  SubtaskIcon,
  TrashSmallIcon,
} from "../shell/icons";
import { type MenuAction, when } from "../shell/menu";

export function TaskMenu({
  anchor,
  label,
  recurring,
  postpone,
  onAddSubtask,
  onStreak,
  onMove,
  onNest,
  onDelete,
  close,
}: {
  anchor: RefObject<HTMLElement | null>;
  /** The task's name: the menu's name for VoiceOver. */
  label: string;
  /** Streak is for repeating tasks. */
  recurring: boolean;
  /** Postpone, and the day it moves to ("Tomorrow"); a sub-task in the task view has none. */
  postpone?: { to: string; run: () => void };
  onAddSubtask: () => void;
  onStreak: () => void;
  /** Opens the Move to… list. */
  onMove: (() => void) | undefined;
  /** Opens the Make sub-task of… list. */
  onNest: () => void;
  onDelete: () => void;
  /** Must keep its identity. */
  close: () => void;
}) {
  const choose = (act: () => void) => () => {
    close();
    act();
  };
  const items: MenuAction[] = [
    ...(postpone
      ? [
          {
            kind: "action",
            label: "Postpone",
            hint: postpone.to,
            icon: <PostponeIcon />,
            run: choose(postpone.run),
          } satisfies MenuAction,
        ]
      : []),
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
    { kind: "action", label: "Make sub-task of…", icon: <NestIcon />, run: choose(onNest) },
    { kind: "destructive", label: "Delete", icon: <TrashSmallIcon />, run: choose(onDelete) },
  ];
  return (
    <AnchoredMenu
      anchor={anchor}
      close={close}
      className="popover menu row-menu action-menu task-menu"
      // Keeps a click in the portal from reaching the row.
      onClick={(e) => e.stopPropagation()}
      label={label}
      items={items}
    />
  );
}
