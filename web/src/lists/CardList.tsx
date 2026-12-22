// Lists as cards (crates/ui/src/cards.rs): each top-level task is a card,
// and in dated views the sub-tasks that match sit inside their parent's card.
import type { Card, CardRow, Id, Label, Reminder } from "../bindings";
import { ChevronRightIcon, FlagFilledIcon } from "../shell/icons";
import { rowButton } from "../shell/rowButton";
import { useTaskNav } from "../taskview/nav-context";
import { dueChip, FLAG_CLASS } from "./chips";
import type { Slide } from "./presence";
import { type RowLocation, type RowPage, rowLocationOf } from "./rowLayout";
import { SlideBox, SlideList } from "./SlideList";
import { SubtaskProgress } from "./SubtaskProgress";
import { TaskRow } from "./TaskRow";

/** A card's header when its task doesn't match the view: context only, no circle. */
function CardHead({ row, today }: { row: CardRow; today: string }) {
  const { task, progress } = row;
  const flag = FLAG_CLASS[task.priority];
  const due = dueChip(task, today);
  const nav = useTaskNav();
  // Dioxus opens just [id]; the chain open is the same here, as card heads are top-level.
  return (
    <div className="card-head" title="Open task" {...rowButton(() => nav.open(task.id))}>
      {flag !== null ? (
        <span className={flag}>
          <FlagFilledIcon />
        </span>
      ) : null}
      <span className="pname">{task.content}</span>
      <span className="card-head-side">
        {due !== null ? <span className={due.cls}>{due.label}</span> : null}
        {progress !== null ? <SubtaskProgress progress={progress} /> : null}
        <span className="card-chev">
          <ChevronRightIcon />
        </span>
      </span>
    </div>
  );
}

export function CardList({
  cards,
  today,
  locations,
  page,
  labels,
  reminders,
  fresh = false,
  onChanged,
}: {
  cards: Card[];
  today: string;
  /** Each task's project and section. */
  locations: Map<Id, RowLocation>;
  /** What the page already says about where its tasks are; rows leave that out. */
  page: RowPage;
  labels: Label[];
  reminders: Reminder[];
  /** The list itself just arrived (a new day's group), so its first cards open too. */
  fresh?: boolean;
  onChanged: () => void;
}) {
  const where = (id: Id) => rowLocationOf(locations, id, page);
  const taskRow = (row: CardRow, slide?: Slide) => (
    <TaskRow
      row={row}
      today={today}
      location={where(row.task.id)}
      labels={labels}
      reminders={reminders}
      slide={slide}
      onChanged={onChanged}
    />
  );
  return (
    <SlideList
      fresh={fresh}
      items={cards.map((card) => ({
        key: card.head.task.id,
        node: (slide) => (
          <SlideBox slide={slide} className="task-card">
            {card.head_matches ? taskRow(card.head) : <CardHead row={card.head} today={today} />}
            <SlideList items={card.rows.map((r) => ({ key: r.task.id, node: (own) => taskRow(r, own) }))} />
          </SlideBox>
        ),
      }))}
    />
  );
}
