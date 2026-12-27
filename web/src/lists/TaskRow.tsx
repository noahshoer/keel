// One task in a list: the markup and behavior of crates/ui/src/task_row.rs
// `TaskRow` without its glass parts (Liquid Glass is parked). Tapping the
// circle completes the task after the fill and switch-off; a swipe right slides
// it off and completes it, and a swipe left opens the scheduler (gestures/row-swipe.ts). The body opens the task view, and Add sub-task opens it adding.
import {
  type CSSProperties,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CardRow, EditorValues, Label, LabelGroup, Reminder } from "../bindings";
import {
  deadlineUrgent,
  dueLabel,
  labelGroups,
  movedNote,
  movesOccurrence,
  readMarkdown,
  reminderLabels,
} from "../core";
import { labelColorVar } from "../editor/labelColors";
import { ROW_DRAG, ROW_PRESS } from "../gestures/long-press";
import { ROW_SWIPED, type RowSwiped, swipeBack } from "../gestures/row-swipe";
import { completeTask, moveTask, setParent } from "../ipc/actions";
import { MarkdownSummary } from "../markdown/MarkdownText";
import { prefersReducedMotion } from "../shell/device";
import { haptic } from "../shell/haptics";
import {
  BellRingingIcon,
  CalendarSmallIcon,
  DoneMark,
  FireIcon,
  FlagFillIcon,
  RepeatSmallIcon,
  SubtaskIcon,
  TagSmallIcon,
  TrashIcon,
} from "../shell/icons";
import { MovePrompt } from "../taskview/MovePrompt";
import { useTaskNav } from "../taskview/nav-context";
import { openRow } from "../taskview/openRow";
import { checkLabels } from "./checkName";
import { CHECK_CLASS, dueChip } from "./chips";
import {
  CompletionIconContext,
  FILL_MS,
  nextOnTap,
  OFF_MS,
  type Phase,
  RELOAD_MS,
  sleep,
} from "./completion";
import { LocationsContext } from "./locations";
import { MovePicker } from "./MovePicker";
import { NestPicker } from "./NestPicker";
import { growIn, markCollapse, type Slide, STILL, switchedOff, useSlide } from "./presence";
import type { RowPlace } from "./rowLayout";
import { SchedulePicker } from "./SchedulePicker";
import { StreakPanel } from "./StreakPanel";
import { SubtaskProgress } from "./SubtaskProgress";
import { SwipeUnder } from "./SwipeUnder";
import { TaskMenu } from "./TaskMenu";
import { deleteWithUndo, rescheduleWithUndo } from "./undoDelete";
import { useHiddenCount } from "./useHiddenCount";

/** The labels on a row: one tag per color, then "+N" for any cut off. */
function RowLabels({ groups }: { groups: LabelGroup[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const hidden = useHiddenCount(ref, groups.flatMap((g) => g.names).join("\n"));
  return (
    <div className="task-labels row-shrink">
      <div ref={ref} className="task-label-items">
        {groups.map((group) => (
          <span
            key={group.color}
            className="task-label-group"
            style={{ "--tint": labelColorVar(group.color) } as CSSProperties}
          >
            <TagSmallIcon />
            {group.names.map((name, i) => (
              <Fragment key={name}>
                {i > 0 ? ", " : null}
                <span data-label="">{name}</span>
              </Fragment>
            ))}
          </span>
        ))}
      </div>
      {hidden > 0 ? <span className="label-more">{`+${hidden}`}</span> : null}
    </div>
  );
}

/** A completed row that's still in the list this long after the list was told comes back. */
const STAYED_MS = 1200;

const PHASE_CLASS: Record<Phase, string> = {
  0: "task",
  1: "task completing",
  2: "task completing switch-off",
};

export function TaskRow({
  row,
  today,
  location,
  labels,
  reminders,
  slide = STILL,
  onChanged,
}: {
  row: CardRow;
  today: string;
  /** The task's project and section; null on a page that already says them (`rowLocation`). */
  location: RowPlace | null;
  /** Every label; a task's are grouped by their colors. */
  labels: Label[];
  /** Every task reminder; the row shows its own. */
  reminders: Reminder[];
  /** A sub-task's row in its parent's card, arriving or leaving; a card's own row goes with its card. */
  slide?: Slide | undefined;
  onChanged: () => void;
}) {
  const { task, progress } = row;
  const icon = useContext(CompletionIconContext);
  const nav = useTaskNav();
  const [phase, setPhase] = useState<Phase>(0);
  const [panel, setPanel] = useState(false);
  // A long press or a right click opens the task's menu, with the row lifted out of the dimmed page.
  const root = useRef<HTMLDivElement>(null);
  useSlide(root, slide);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [nesting, setNesting] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  // A new date that would end a streak, waiting for an answer.
  const [asking, setAsking] = useState<(() => void) | null>(null);
  const locations = useContext(LocationsContext);
  const closeMenu = useCallback(() => setMenu(false), []);
  const closeMover = useCallback(() => setMoving(false), []);
  const closeNester = useCallback(() => setNesting(false), []);
  const closeScheduler = useCallback(() => setScheduling(false), []);
  const closeAsking = useCallback(() => setAsking(null), []);
  const onSwiped = useRef<(swiped: RowSwiped) => void>(() => {});
  // In the commit, so a long press on a row already on screen finds it (see SubtaskRow).
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const open = () => setMenu(true);
    // A drag from the hold that opened the menu: the menu goes, and the ghost carries the task.
    const drag = () => setMenu(false);
    const swiped = (e: Event) => onSwiped.current((e as CustomEvent<RowSwiped>).detail);
    el.addEventListener(ROW_PRESS, open);
    el.addEventListener(ROW_DRAG, drag);
    el.addEventListener(ROW_SWIPED, swiped);
    return () => {
      el.removeEventListener(ROW_PRESS, open);
      el.removeEventListener(ROW_DRAG, drag);
      el.removeEventListener(ROW_SWIPED, swiped);
    };
  }, []);
  // A tap while filled cancels: each start bumps `gen`, and pending steps
  // stop when it has moved on.
  const gen = useRef(0);
  // Leaving the screen cancels a completion still filling.
  useEffect(
    () => () => {
      gen.current += 1;
    },
    [],
  );
  // The due date it was completed with, once it has switched off. The list
  // drops the row when the reload lands; a repeating task stays in project
  // views with a new due date, and that new date brings it back.
  const [doneDue, setDoneDue] = useState<string | null>(null);
  const dueNow = task.due?.date ?? "";
  useEffect(() => {
    if (doneDue !== null && doneDue !== dueNow) {
      setDoneDue(null);
      setPhase(0);
    }
  }, [doneDue, dueNow]);
  // Back on, it opens again from the nothing it closed to.
  const off = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (phase === 2 && root.current !== null) {
      off.current = switchedOff(root.current);
    } else if (off.current !== null) {
      growIn(off.current, prefersReducedMotion());
      off.current = null;
    }
  }, [phase]);

  const complete = async () => {
    const tap = nextOnTap(phase);
    if (tap === "ignore") return;
    gen.current += 1;
    if (tap === "cancel") {
      setPhase(0);
      return;
    }
    const mine = gen.current;
    haptic("complete");
    setPhase(1);
    await sleep(FILL_MS);
    if (gen.current !== mine) return;
    if (root.current) markCollapse(root.current);
    setPhase(2);
    // Saved as the row switches off, not after, so the rest of what changes (a
    // heading left with nothing under it, the Completed list) moves with it.
    // The list keeps the row until it has closed; if the save fails, the row
    // returns unchecked.
    const closing = sleep(RELOAD_MS);
    const closed = sleep(OFF_MS);
    try {
      await completeTask(task.id);
    } catch {
      await closed;
      setPhase(0);
      onChanged();
      return;
    }
    await closing;
    onChanged();
    await closed;
    setDoneDue(dueNow);
  };

  // Swiped off to the right: the row has gone already, so once it's off the list
  // is told and closes the gap. One that stays (a repeating task, with its next
  // date) or couldn't be saved slides back in.
  const away = useRef(false);
  const comeBack = useCallback(() => {
    if (away.current && root.current) swipeBack(root.current);
    away.current = false;
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new date is what brings it back.
  useEffect(comeBack, [dueNow]);
  const completeAway = async (ms: number) => {
    away.current = true;
    haptic("complete");
    // The gap starts closing as the last of the row leaves, not after a pause.
    const gone = sleep(Math.max(0, ms - RELOAD_MS));
    try {
      await completeTask(task.id);
    } catch {
      await gone;
      comeBack();
      onChanged();
      return;
    }
    await gone;
    onChanged();
    await sleep(STAYED_MS);
    comeBack();
  };

  const reschedule = (before: EditorValues, after: EditorValues) => {
    const save = () => void rescheduleWithUndo(task, before, after).then(onChanged, onChanged);
    const losesStreak =
      task.streak_enabled &&
      task.streak_current > 0 &&
      movesOccurrence(before, after, task.due?.recurrence ?? null);
    if (losesStreak) setAsking(() => save);
    else save();
  };
  onSwiped.current = ({ action, awayMs }) => {
    if (action === "postpone") setScheduling(true);
    // Under reduced motion the row didn't slide off: it goes as from its circle.
    else if (awayMs === 0) void complete();
    else void completeAway(awayMs);
  };

  const mine = reminders.filter((r) => r.task_id === task.id);
  const reminderTitle = mine.length === 0 ? "" : reminderLabels(mine, task, today).join(", ");
  const description = useMemo(() => readMarkdown(task.description), [task.description]);
  const deadline = task.deadline
    ? { cls: deadlineUrgent(task.deadline, today) ? "urgent" : "set", label: dueLabel(task.deadline, today) }
    : null;
  const due = dueChip(task, today);
  const recurring = task.due?.is_recurring ?? false;
  const moved = recurring ? movedNote(task) : null;
  // A wasm call serializes both lists, so only when there's something to group.
  const groups = useMemo(
    () => (task.labels.length > 0 ? labelGroups(task.labels, labels) : []),
    [task.labels, labels],
  );
  const hasWhen = progress !== null || due !== null || mine.length > 0;
  const whenGroup = hasWhen ? (
    <div className="task-when task-badges">
      {progress !== null ? <SubtaskProgress progress={progress} /> : null}
      {due !== null ? (
        <span className={due.cls}>
          <CalendarSmallIcon />
          {due.label}
        </span>
      ) : null}
      {recurring ? (
        <span className={moved === null ? "task-repeat" : "task-repeat moved"} title={moved ?? "Repeats"}>
          <RepeatSmallIcon />
          {moved === null ? null : "moved"}
        </span>
      ) : null}
      {mine.length > 0 ? (
        <span className="reminder-tag" title={reminderTitle}>
          <BellRingingIcon />
        </span>
      ) : null}
    </div>
  ) : null;
  const labelRow = groups.length > 0 ? <RowLabels groups={groups} /> : null;
  // A when group and labels each take a row; otherwise whichever there is shares the project's.
  const whenOwnRow = whenGroup !== null && labelRow !== null;
  const bottom = whenOwnRow ? labelRow : (whenGroup ?? labelRow);
  const project =
    location === null ? null : (
      <span className="task-project row-shrink">
        <span className="task-project-name">{location.name}</span>
        {location.sub !== null ? <span className="task-project-section">{` / ${location.sub}`}</span> : null}
      </span>
    );

  return (
    // One root per row (keyed rows reorder cleanly when a priority changes).
    <div
      ref={root}
      className={
        menu || moving || nesting || scheduling || asking
          ? `${PHASE_CLASS[phase]} lifted`
          : PHASE_CLASS[phase]
      }
      inert={slide.leaving}
      data-menu-id={task.id}
      data-project={task.project_id}
      data-section={task.section_id ?? ""}
      data-draggable={task.parent_id === null ? "" : undefined}
    >
      <SwipeUnder task={root} />
      <div className="task-row">
        <button
          type="button"
          className={CHECK_CLASS[task.priority]}
          {...checkLabels(task.content, false)}
          onClick={() => void complete()}
        >
          <DoneMark icon={icon} />
        </button>
        <div className="task-body" title="Open task" {...openRow(nav, task.id)}>
          <div className="task-title">
            <span className="task-content">{task.content}</span>
            {task.streak_enabled ? (
              <span className="streak" title="Current streak">
                <FireIcon />
                {task.streak_current}
              </span>
            ) : null}
          </div>
          {deadline !== null ? (
            <div className="task-deadline">
              <span className={`deadline ${deadline.cls}`} title="Deadline">
                <FlagFillIcon />
                {deadline.label}
              </span>
            </div>
          ) : null}
          {task.description ? (
            <div className="task-desc">
              {description.formatted ? <MarkdownSummary markdown={description} /> : task.description}
            </div>
          ) : null}
          {whenOwnRow ? whenGroup : null}
          {bottom !== null || project !== null ? (
            <div className="task-bottom">
              {bottom}
              {project}
            </div>
          ) : null}
        </div>
        <div className="task-actions">
          <button
            type="button"
            className="icon-btn"
            title="Add sub-task"
            onClick={() => nav.openAdding(task.id)}
          >
            <SubtaskIcon />
          </button>
          {recurring ? (
            <button type="button" className="icon-btn" title="Streak" onClick={() => setPanel((p) => !p)}>
              <FireIcon />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn danger"
            title="Delete task"
            onClick={() => {
              deleteWithUndo(task).then(onChanged, onChanged);
            }}
          >
            <TrashIcon />
          </button>
        </div>
      </div>
      {panel && recurring ? <StreakPanel task={task} onChanged={onChanged} /> : null}
      {menu ? (
        <TaskMenu
          anchor={root}
          label={task.content}
          recurring={recurring}
          onSchedule={() => setScheduling(true)}
          onAddSubtask={() => nav.openAdding(task.id)}
          onStreak={() => setPanel(true)}
          onMove={locations.projects.length > 0 ? () => setMoving(true) : undefined}
          onNest={() => setNesting(true)}
          onDelete={() => {
            deleteWithUndo(task).then(onChanged, onChanged);
          }}
          close={closeMenu}
        />
      ) : null}
      {scheduling ? (
        <SchedulePicker anchor={root} task={task} today={today} onSave={reschedule} close={closeScheduler} />
      ) : null}
      {asking ? (
        <MovePrompt
          anchor={root}
          streak={task.streak_current}
          onCancel={closeAsking}
          onMove={() => {
            setAsking(null);
            asking();
          }}
        />
      ) : null}
      {moving ? (
        <MovePicker
          anchor={root}
          locations={locations}
          current={task.section_id ? `${task.project_id}|${task.section_id}` : task.project_id}
          onPick={(projectId, sectionId) => {
            moveTask(task.id, projectId, sectionId).then(onChanged, onChanged);
          }}
          close={closeMover}
        />
      ) : null}
      {nesting ? (
        <NestPicker
          anchor={root}
          task={task}
          locations={locations}
          onPick={(parentId) => {
            setParent(task.id, parentId).then(onChanged, onChanged);
          }}
          close={closeNester}
        />
      ) : null}
    </div>
  );
}
