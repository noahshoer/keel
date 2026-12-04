// The items of a menu (menu.ts): an icon leading each, a hint under the label,
// a check trailing what's on, the destructive ones last after a divider. Focus goes to the first
// item as it opens and back to where it was when it goes; the arrow keys,
// Home and End move through the items, and Tab closes it.
import { Fragment, type KeyboardEvent, type RefObject, useRef } from "react";
import { useDialogFocus } from "./focus";
import { CheckCircleIcon } from "./icons";
import { arrangeMenu, KIND, type MenuAction, menuKey } from "./menu";

const ITEM = '[role="menuitem"], [role="menuitemcheckbox"]';

export function MenuList({
  label,
  items,
  close,
  opener,
}: {
  label: string;
  items: MenuAction[];
  close: () => void;
  /** The button that opened it, which the focus goes back to. */
  opener?: RefObject<HTMLElement | null> | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, { into: ITEM, back: opener });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])];
    const next = menuKey(e.key, all.indexOf(document.activeElement as HTMLElement), all.length);
    if (next === null) return;
    e.preventDefault();
    if (next === "close") close();
    else all[next]?.focus();
  };
  return (
    <div ref={ref} role="menu" aria-label={label} className="menu-list" onKeyDown={onKeyDown}>
      {arrangeMenu(items).map((item, i) => (
        // The order is fixed while it's open, and labels may repeat.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above.
        <Fragment key={i}>
          {item.divider ? <hr className="menu-divider" /> : null}
          {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: a toggle's role is menuitemcheckbox (KIND); Biome can't see it. */}
          <button
            type="button"
            role={KIND[item.kind].role}
            aria-checked={item.kind === "toggle" ? item.checked === true : undefined}
            className={KIND[item.kind].className}
            // The hint is its own line, which VoiceOver would run into the label.
            aria-label={item.hint ? `${item.label}, ${item.hint}` : undefined}
            onClick={item.run}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="menu-label">
              {item.label}
              {item.hint ? <span className="menu-hint">{item.hint}</span> : null}
            </span>
            {item.checked ? (
              <span className="menu-check">
                <CheckCircleIcon />
              </span>
            ) : null}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
