// The header's View options (HIG step 15, option B): one button whose menu
// holds Filter, Sort and Show completed, beside a project, label or filter
// page's •••. It's tinted while the page is filtered or sorted, so the bar
// still says so once the chips under the title have scrolled away. The menu is
// the shared one (MenuList, the step 11 style), hanging from the button.
import { type RefObject, useCallback, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircleIcon, FunnelIcon, SlidersIcon, SortIcon } from "../shell/icons";
import { MenuList } from "../shell/MenuList";
import { type MenuAction, when } from "../shell/menu";
import { useAnchoredPopup } from "../shell/useAnchoredPopup";

const NAME = "View options";

export type ViewOptionsProps = {
  /** The button, which the filter and sort panels hang from and give the focus back to. */
  button: RefObject<HTMLButtonElement | null>;
  /** What's set (the filter's query, keel-core's sort summary), or null on a page with nothing to arrange. */
  arrange: { filter: string | null; sort: string | null } | null;
  /** Whether completed tasks show, or null on a page with no completed list. */
  completed: { shown: boolean } | null;
  /** Whether the filter or sort panel is open: a tap then closes it instead. */
  panelOpen: boolean;
  onClosePanel: () => void;
  onFilter: () => void;
  onSort: () => void;
  onToggleCompleted: () => void;
};

function Menu({
  items,
  anchor,
  close,
}: {
  items: MenuAction[];
  anchor: ViewOptionsProps["button"];
  close: () => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredPopup({ anchor, popup, toggle: anchor, close });
  return createPortal(
    <div ref={popup} className="popover menu row-menu action-menu">
      <MenuList label={NAME} items={items} close={close} opener={anchor} />
    </div>,
    document.body,
  );
}

export function ViewOptions(props: ViewOptionsProps) {
  const { button, arrange, completed } = props;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // Each item closes the menu first, so the sheet it opens is the only layer.
  const then = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  // Filter and Sort, each with what's set (the query, keel-core's sort summary) or null.
  const settings = arrange
    ? ([
        { label: "Filter", icon: <FunnelIcon />, value: arrange.filter, run: props.onFilter },
        { label: "Sort", icon: <SortIcon />, value: arrange.sort, run: props.onSort },
      ] as const)
    : [];
  const set = settings.filter((s) => s.value !== null);
  const items: MenuAction[] = [
    ...settings.map(
      ({ label, icon, value, run }): MenuAction => ({
        kind: "action",
        label,
        icon,
        ...(value !== null ? { hint: value, checked: true } : {}),
        run: then(run),
      }),
    ),
    ...when(completed !== null, {
      kind: "toggle",
      label: "Show completed",
      icon: <CheckCircleIcon />,
      checked: completed?.shown === true,
      run: then(props.onToggleCompleted),
    }),
  ];
  // What the tint says, for VoiceOver: the same values the menu's hints show.
  const describedId = useId();
  const described = set.map((s) => `${s.label}: ${s.value}.`).join(" ");
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`icon-btn arrange-btn view-options${set.length > 0 ? " on" : ""}`}
        title={NAME}
        aria-label={NAME}
        aria-haspopup="menu"
        // Its filter or sort panel counts as what it has open.
        aria-expanded={open || props.panelOpen}
        aria-describedby={described === "" ? undefined : describedId}
        onClick={() => {
          if (props.panelOpen) props.onClosePanel();
          else setOpen((o) => !o);
        }}
      >
        <SlidersIcon />
      </button>
      {described === "" ? null : (
        <span id={describedId} hidden>
          {described}
        </span>
      )}
      {open ? <Menu items={items} anchor={button} close={close} /> : null}
    </>
  );
}
