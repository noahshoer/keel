// The rules every menu shares (the sidebar's and a task's long press, the page's
// and the task view's •••): what kinds of item there are, their order and the
// keys that move through them. MenuList draws them.
import type { ReactNode } from "react";

/**
 * An action; a lead action (accent on its icon, "Add section"); a toggle,
 * which shows whether it's on; or a destructive action, drawn last.
 */
export type MenuKind = "action" | "lead" | "toggle" | "destructive";

export type MenuAction = {
  kind: MenuKind;
  label: string;
  icon: ReactNode;
  /** A toggle's state; on an action, that what it opens is set (View options' Filter and Sort). */
  checked?: boolean;
  /** A second line under the label: what's set (the filter's query, the sort). */
  hint?: string;
  run: () => void;
};

export type ArrangedItem = MenuAction & { divider: boolean };

/** The items in menu order: destructive ones last, the first of them after a divider. */
export function arrangeMenu(items: MenuAction[]): ArrangedItem[] {
  const safe = items.filter((i) => i.kind !== "destructive");
  const risky = items.filter((i) => i.kind === "destructive");
  return [
    ...safe.map((i) => ({ ...i, divider: false })),
    ...risky.map((i, n) => ({ ...i, divider: n === 0 && safe.length > 0 })),
  ];
}

/** How each kind is drawn: a toggle is a checkbox item; color goes on the icon. */
export const KIND: Record<MenuKind, { role: "menuitem" | "menuitemcheckbox"; className: string }> = {
  action: { role: "menuitem", className: "menu-item" },
  lead: { role: "menuitem", className: "menu-item lead" },
  toggle: { role: "menuitemcheckbox", className: "menu-item" },
  destructive: { role: "menuitem", className: "menu-item danger" },
};

/** `item` when `shown`: for items only some menus have (`...when(recurring, streak)`). */
export const when = (shown: boolean, item: MenuAction): MenuAction[] => (shown ? [item] : []);

/**
 * What a key does in a menu of `count` items with item `index` focused (-1 when
 * the focus is elsewhere): the item to focus next, "close", or null to leave the
 * key alone.
 */
export function menuKey(key: string, index: number, count: number): number | "close" | null {
  switch (key) {
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowUp":
      // From outside the items (-1) as from the first: to the last.
      return index <= 0 ? count - 1 : index - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "Tab":
      return "close";
    default:
      return null;
  }
}
