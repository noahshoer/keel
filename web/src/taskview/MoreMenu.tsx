// The task view's ••• menu (the shared menu, MenuList): Streak for a repeating
// task, "Done with sub-tasks" for one with sub-tasks (a toggle), Make sub-task
// of…, then Delete.
// It stays in the view's header, placed under the •••, so it moves with the sheet.
import { type RefObject, useRef } from "react";
import { usePlacedPopover } from "../editor/popover";
import { FireIcon, ListChecksIcon, NestIcon, TrashSmallIcon } from "../shell/icons";
import { useLayer } from "../shell/layers";
import { MenuList } from "../shell/MenuList";
import { type MenuAction, when } from "../shell/menu";

export function MoreMenu({
  recurring,
  onStreak,
  doneWith,
  onDoneWith,
  onNest,
  onDelete,
  close,
  opener,
}: {
  recurring: boolean;
  onStreak: () => void;
  /** Whether "Done with sub-tasks" is on; `null` hides it. */
  doneWith: boolean | null;
  onDoneWith: () => void;
  /** Opens the Make sub-task of… list. */
  onNest: () => void;
  onDelete: () => void;
  /** Closes it (Tab, Escape). */
  close: () => void;
  /** The •••, which the focus goes back to. */
  opener: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Its right edge on the •••'s, as the page ••• and the long-press menus keep theirs.
  usePlacedPopover(ref, "end");
  useLayer(true, close);
  const items: MenuAction[] = [
    ...when(recurring, { kind: "action", label: "Streak", icon: <FireIcon />, run: onStreak }),
    ...when(doneWith !== null, {
      kind: "toggle",
      label: "Done with sub-tasks",
      icon: <ListChecksIcon />,
      checked: doneWith === true,
      run: onDoneWith,
    }),
    { kind: "action", label: "Make sub-task of…", icon: <NestIcon />, run: onNest },
    { kind: "destructive", label: "Delete task", icon: <TrashSmallIcon />, run: onDelete },
  ];
  return (
    <div ref={ref} className="popover menu action-menu">
      <MenuList label="Task options" items={items} close={close} opener={opener} />
    </div>
  );
}
