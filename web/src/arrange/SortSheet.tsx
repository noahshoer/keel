// The sort panel's contents: the heading fields (groups) and the order levels,
// then a line on how the page lists its tasks without them (keel-core's
// default_order). A row moves by its trailing grip (dragged, or its arrow
// keys); an order level's direction is a pop-up menu (HIG step 12, A / B).
// Every edit calls onChange; the page saves it at once.
import { type ReactNode, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Arrangement, SortChoice, SortField, ViewPlace } from "../bindings";
import { defaultOrder, sortChoices } from "../core";
import { prefersReducedMotion } from "../shell/device";
import { GripIcon, PlusIcon, UpDownIcon, XSmallIcon } from "../shell/icons";
import { MenuList } from "../shell/MenuList";
import { useAnchoredPopup } from "../shell/useAnchoredPopup";
import { gripKey, reorderTarget, shiftOf } from "./reorder";
import {
  addGroup,
  addOrder,
  flipOrder,
  moveGroup,
  moveOrder,
  removeGroup,
  removeOrder,
  unusedGroups,
  unusedOrders,
} from "./sortEdit";

/** What draws a drag: the row held, where it would land, how far it has moved, a row's height, and Reduce Motion (read once as it starts). */
type Drag = { from: number; to: number; dy: number; h: number; still: boolean };

/**
 * A list whose rows move by their grips: a drag follows the finger (or the
 * mouse) and the rows it passes make room; the arrow keys move a row one place.
 */
function useReorder(count: number, onMove: (from: number, to: number) => void) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<{ y: number; centres: number[]; from: number; h: number } | null>(null);
  // The grip a key moved, to keep the focus on once the list is drawn again.
  const refocus = useRef<number | null>(null);
  useEffect(() => {
    const at = refocus.current;
    if (at === null) return;
    refocus.current = null;
    list.current?.querySelectorAll<HTMLElement>(".sort-grip")[at]?.focus();
  });
  const landing = (y: number) => {
    const s = start.current;
    return s ? reorderTarget(s.from, s.centres, (s.centres[s.from] ?? 0) + y - s.y) : 0;
  };
  const grip = (i: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || count < 2) return;
      e.preventDefault();
      // Keeps the moves coming to the grip as the finger leaves it (a pointer that isn't active can't be captured).
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {}
      const rects = [...(list.current?.children ?? [])].map((r) => r.getBoundingClientRect());
      const h = rects[i]?.height ?? 0;
      start.current = { y: e.clientY, centres: rects.map((r) => r.top + r.height / 2), from: i, h };
      setDrag({ from: i, to: i, dy: 0, h, still: prefersReducedMotion() });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s) return;
      const to = landing(e.clientY);
      setDrag((d) => d && { ...d, to, dy: e.clientY - s.y });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s) return;
      const to = landing(e.clientY);
      start.current = null;
      setDrag(null);
      if (to !== s.from) onMove(s.from, to);
    },
    onPointerCancel: () => {
      start.current = null;
      setDrag(null);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      const to = gripKey(e.key, i, count);
      if (to === null) return;
      e.preventDefault();
      refocus.current = to;
      onMove(i, to);
    },
  });
  const row = (i: number): { className?: string; style?: React.CSSProperties } => {
    if (drag === null) return {};
    if (i === drag.from) return { className: "dragging", style: { transform: `translateY(${drag.dy}px)` } };
    const by = shiftOf(i, drag.from, drag.to, drag.h);
    return {
      style: {
        transform: `translateY(${by}px)`,
        transition: drag.still ? "none" : "transform .2s var(--ease)",
      },
    };
  };
  return { list, grip, row };
}

function Row({
  name,
  index,
  count,
  reorder,
  onRemove,
  children,
}: {
  name: string;
  index: number;
  count: number;
  reorder: ReturnType<typeof useReorder>;
  onRemove: () => void;
  children?: ReactNode;
}) {
  const { className, style } = reorder.row(index);
  return (
    <li className={className ? `sort-row ${className}` : "sort-row"} style={style}>
      <span className="sort-name">{name}</span>
      {children}
      <button type="button" className="icon-btn sort-icon" aria-label={`Remove ${name}`} onClick={onRemove}>
        <XSmallIcon />
      </button>
      {/* An adjustable control: VoiceOver's swipe up and down and the arrow keys move the row.
          `data-pan-own`: a drag on it is the row's, not the sheet's swipe to close. */}
      <span
        role="slider"
        // A lone row can't move: no tab stop.
        tabIndex={count < 2 ? -1 : 0}
        className="sort-grip"
        data-pan-own=""
        aria-label={`Reorder ${name}`}
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={count - index}
        aria-valuetext={`${index + 1} of ${count}`}
        aria-disabled={count < 2 ? true : undefined}
        {...reorder.grip(index)}
      >
        <GripIcon />
      </span>
    </li>
  );
}

/** An order level's direction: a pop-up button and its menu of the two (step 11's menu). */
function Direction({
  name,
  choice,
  reversed,
  onFlip,
}: {
  name: string;
  choice: SortChoice;
  reversed: boolean;
  onFlip: () => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const label = reversed ? choice.reversed_label : choice.order_label;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="sort-dir"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${name} order, ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="sort-dir-label">{label}</span>
        <UpDownIcon />
      </button>
      {open ? (
        <DirectionMenu
          name={name}
          choice={choice}
          reversed={reversed}
          anchor={button}
          close={close}
          onPick={(r) => {
            close();
            if (r !== reversed) onFlip();
          }}
        />
      ) : null}
    </>
  );
}

function DirectionMenu({
  name,
  choice,
  reversed,
  anchor,
  close,
  onPick,
}: {
  name: string;
  choice: SortChoice;
  reversed: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  close: () => void;
  onPick: (reversed: boolean) => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
  useAnchoredPopup({ anchor, popup, toggle: anchor, close, closeOnScroll: false });
  return createPortal(
    // Over the sheet, on the body. Escape here closes the menu and stops, so the sheet stays.
    // biome-ignore lint/a11y/noStaticElementInteractions: the menu inside takes the keys; this only keeps Escape to it.
    <div
      ref={popup}
      className="popover menu action-menu sort-dir-menu"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        close();
      }}
    >
      <MenuList
        label={`${name} order`}
        opener={anchor}
        close={close}
        items={[
          {
            kind: "toggle",
            label: choice.order_label,
            icon: null,
            checked: !reversed,
            run: () => onPick(false),
          },
          {
            kind: "toggle",
            label: choice.reversed_label,
            icon: null,
            checked: reversed,
            run: () => onPick(true),
          },
        ]}
      />
    </div>,
    document.body,
  );
}

function AddList({
  label,
  choices,
  onPick,
}: {
  label: string;
  choices: SortChoice[];
  onPick: (field: SortField) => void;
}) {
  const [open, setOpen] = useState(false);
  if (choices.length === 0) return null;
  return open ? (
    <div className="sort-choices">
      {choices.map((c) => (
        <button
          key={c.field}
          type="button"
          className="sort-choice"
          onClick={() => {
            setOpen(false);
            onPick(c.field);
          }}
        >
          {c.name}
        </button>
      ))}
    </div>
  ) : (
    <button type="button" className="sort-add" onClick={() => setOpen(true)}>
      <PlusIcon size={14} />
      {label}
    </button>
  );
}

export function SortSheet({
  arrangement,
  place,
  onChange,
}: {
  arrangement: Arrangement;
  /** The page, for the line on its own order. */
  place?: ViewPlace | null | undefined;
  onChange: (a: Arrangement) => void;
}) {
  // The fields and their labels never change.
  const choices = useMemo(sortChoices, []);
  const find = (field: SortField) => choices.find((c) => c.field === field);
  const groups = useReorder(arrangement.groups.length, (from, to) =>
    onChange(moveGroup(arrangement, from, to)),
  );
  const sorted = arrangement.order.length > 0;
  // Not on every drag move: one wasm call when the page or whether it's sorted changes.
  const defaultLine = useMemo(() => (place ? defaultOrder(place, sorted) : null), [place, sorted]);
  const order = useReorder(arrangement.order.length, (from, to) =>
    onChange(moveOrder(arrangement, from, to)),
  );
  return (
    <div className="sort-sheet">
      <h3 className="sort-section">Group under headings</h3>
      <ul ref={groups.list} className="sort-list">
        {arrangement.groups.map((field, i) => (
          <Row
            key={field}
            name={find(field)?.name ?? field}
            index={i}
            count={arrangement.groups.length}
            reorder={groups}
            onRemove={() => onChange(removeGroup(arrangement, i))}
          />
        ))}
      </ul>
      <AddList
        label="Add group"
        choices={unusedGroups(arrangement, choices)}
        onPick={(f) => onChange(addGroup(arrangement, f))}
      />
      <h3 className="sort-section">Then order tasks by</h3>
      <ul ref={order.list} className="sort-list">
        {arrangement.order.map((level, i) => {
          const choice = find(level.field);
          const name = choice?.name ?? level.field;
          return (
            <Row
              key={level.field}
              name={name}
              index={i}
              count={arrangement.order.length}
              reorder={order}
              onRemove={() => onChange(removeOrder(arrangement, i))}
            >
              {choice ? (
                <Direction
                  name={name}
                  choice={choice}
                  reversed={level.reversed}
                  onFlip={() => onChange(flipOrder(arrangement, i))}
                />
              ) : null}
            </Row>
          );
        })}
      </ul>
      <AddList
        label="Add order"
        choices={unusedOrders(arrangement, choices)}
        onPick={(f) => onChange(addOrder(arrangement, f))}
      />
      {defaultLine !== null ? <p className="sort-default">{defaultLine}</p> : null}
    </div>
  );
}
