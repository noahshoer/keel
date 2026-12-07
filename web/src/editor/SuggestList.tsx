// The projects or labels offered for the word at the caret (issue #38): a
// popover under the title, or above the card while it sits on the keyboard.
import { useLayoutEffect, useRef } from "react";
import type { Suggestion, Suggestions } from "../bindings";
import { HashSmallIcon, InboxIcon, TagSmallIcon } from "../shell/icons";
import { useLayer } from "../shell/layers";
import { labelColorVar } from "./labelColors";
import { cx } from "./pop";
import { usePlacedPopover } from "./popover";

export function SuggestList({
  found,
  row,
  typed,
  onPick,
  onDismiss,
}: {
  found: Suggestions;
  /** The chosen row, -1 for none. */
  row: number;
  /** The title as typed: the list follows the field as it changes. */
  typed: string;
  onPick: (item: Suggestion) => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePlacedPopover(ref, "start", typed);
  useLayer(true, onDismiss);
  // The arrows can walk past what a long list shows.
  useLayoutEffect(() => {
    ref.current?.children[row]?.scrollIntoView?.({ block: "nearest" });
  }, [row]);
  const labels = found.kind === "Label";
  return (
    <div
      ref={ref}
      className="popover menu suggest"
      role="listbox"
      aria-label={labels ? "Labels" : "Projects"}
    >
      {found.items.map((item, i) => (
        <button
          key={item.name}
          type="button"
          role="option"
          aria-selected={i === row}
          tabIndex={-1}
          className={cx("menu-item", i === row && "checked")}
          // The title keeps the focus (and the phone its keyboard).
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(item)}
        >
          {labels ? (
            <span className="menu-icon" style={{ color: labelColorVar(item.color) }}>
              <TagSmallIcon />
            </span>
          ) : (
            <span className={cx("menu-icon", item.inbox ? "loc-inbox" : "loc-project")}>
              {item.inbox ? <InboxIcon /> : <HashSmallIcon />}
            </span>
          )}
          <span className="menu-label">{item.name}</span>
        </button>
      ))}
    </div>
  );
}
