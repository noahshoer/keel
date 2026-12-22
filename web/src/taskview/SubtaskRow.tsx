// One direct sub-task in the task view (crates/ui/src/task_view/view.rs
// `SubtaskRow`): its circle (complete, or reopen when checked), its name, its
// streak, its own "x/y", and a ›. The rest of the row opens its view. A long
// press or a right click opens the same menu as a list row (`TaskMenu`, with
// Move to… from the page's `LocationsContext`). Completing plays a list row's
// animation (`TaskRow`, completion.ts): the circle fills with the Keel mark,
// then, unless completed sub-tasks are shown, the row switches off and the
// rows below close the gap; only then is the task completed.
import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Id, SubtaskLine } from "../bindings";
import { ROW_PRESS } from "../gestures/long-press";
import { completeTask, moveTask, setParent, uncompleteTask } from "../ipc/actions";
import { checkLabels } from "../lists/checkName";
import { CHECK_CLASS } from "../lists/chips";
import { CompletionIconContext, FILL_MS, nextOnTap, OFF_MS, type Phase, sleep } from "../lists/completion";
import { LocationsContext } from "../lists/locations";
import { MovePicker } from "../lists/MovePicker";
import { NestPicker } from "../lists/NestPicker";
import { markCollapse, type Slide, STILL, useSlide } from "../lists/presence";
import { StreakPanel } from "../lists/StreakPanel";
import { SubtaskProgress } from "../lists/SubtaskProgress";
import { TaskMenu } from "../lists/TaskMenu";
import { deleteWithUndo } from "../lists/undoDelete";
import { haptic } from "../shell/haptics";
import { CheckIcon, ChevronRightIcon, DoneMark, FireIcon } from "../shell/icons";
import { rowButton } from "../shell/rowButton";
import { useTaskNav } from "./nav-context";

const PHASE_CLASS: Record<Phase, string> = {
  0: "tv-sub",
  1: "tv-sub completing",
  2: "tv-sub completing switch-off",
};

export function SubtaskRow({
  row,
  slide = STILL,
  onOpen,
  onChanged,
}: {
  row: SubtaskLine;
  /** Whether it's arriving in the list or on its way out. */
  slide?: Slide;
  onOpen: (id: Id) => void;
  onChanged: () => void;
}) {
  const nav = useTaskNav();
  const t = row.task;
  const done = row.done;
  const root = useRef<HTMLDivElement>(null);
  useSlide(root, slide);
  const locations = useContext(LocationsContext);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [nesting, setNesting] = useState(false);
  const [panel, setPanel] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const closeMover = useCallback(() => setMoving(false), []);
  const closeNester = useCallback(() => setNesting(false), []);
  // In the commit, not after paint: a long press on a row already on screen
  // must find its listener, even before React gets to the passive effects.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const open = () => setMenu(true);
    el.addEventListener(ROW_PRESS, open);
    return () => el.removeEventListener(ROW_PRESS, open);
  }, []);
  const icon = useContext(CompletionIconContext);
  const [phase, setPhase] = useState<Phase>(0);
  // A tap while filled cancels: each start bumps `gen`, and pending steps stop
  // when it has moved on. Leaving the view (Back, close) cancels too.
  const gen = useRef(0);
  useEffect(
    () => () => {
      gen.current += 1;
    },
    [],
  );
  // Shown completed, the reload brings the row back done: the fill goes.
  useEffect(() => {
    if (done) setPhase(0);
  }, [done]);

  const reopen = () => {
    if (!nav.holdCircles()) return;
    void uncompleteTask(t.id)
      .then(onChanged, onChanged)
      .then(() => nav.releaseCircles());
  };

  const complete = async () => {
    const tap = nextOnTap(phase);
    if (tap === "ignore") return;
    gen.current += 1;
    if (tap === "cancel") {
      setPhase(0);
      return;
    }
    const mine = gen.current;
    // Read at the tap: the row leaves the list only while completed ones are hidden.
    const leaves = !nav.showCompleted;
    haptic("complete");
    setPhase(1);
    await sleep(FILL_MS);
    if (gen.current !== mine) return;
    if (leaves) {
      if (root.current) markCollapse(root.current);
      setPhase(2);
      await sleep(OFF_MS);
      if (gen.current !== mine) return;
    }
    // Held through the save, so a tap that lands as the list shifts (or on the
    // parent's circle once its view closes) waits for it.
    const held = nav.holdCircles();
    try {
      const res = await completeTask(t.id);
      // Its parent, the task on screen, completed with it: as if ticked here.
      if (t.parent_id !== null && res.auto_completed.includes(t.parent_id)) nav.completedHere();
    } catch {
      // Not saved: the row comes back unchecked.
      setPhase(0);
    }
    onChanged();
    if (held) await nav.releaseCircles();
  };

  const recurring = t.due?.is_recurring ?? false;
  return (
    <Fragment>
      <div
        ref={root}
        className={done ? "tv-sub done" : PHASE_CLASS[phase]}
        inert={slide.leaving}
        data-menu-id={t.id}
        data-lifted={menu || moving || nesting ? "" : undefined}
      >
        <button
          type="button"
          className={done ? "check done" : CHECK_CLASS[t.priority]}
          {...checkLabels(t.content, done)}
          onClick={done ? reopen : () => void complete()}
        >
          {done ? <CheckIcon /> : <DoneMark icon={icon} />}
        </button>
        <div className="tv-sub-body" title="Open task" {...rowButton(() => onOpen(t.id))}>
          <span className="task-content">{t.content}</span>
          {t.streak_enabled ? (
            <span className="streak" title="Current streak">
              <FireIcon />
              {t.streak_current}
            </span>
          ) : null}
          {row.progress !== null ? <SubtaskProgress progress={row.progress} /> : null}
          <span className="card-chev">
            <ChevronRightIcon />
          </span>
        </div>
      </div>
      {panel && recurring ? <StreakPanel task={t} onChanged={onChanged} /> : null}
      {menu ? (
        <TaskMenu
          anchor={root}
          label={t.content}
          recurring={recurring}
          onAddSubtask={() => nav.openAdding(t.id)}
          onStreak={() => setPanel(true)}
          onMove={locations.projects.length > 0 ? () => setMoving(true) : undefined}
          onNest={() => setNesting(true)}
          onDelete={() => {
            deleteWithUndo(t).then(onChanged, onChanged);
          }}
          close={closeMenu}
        />
      ) : null}
      {moving ? (
        <MovePicker
          anchor={root}
          locations={locations}
          current={t.section_id ? `${t.project_id}|${t.section_id}` : t.project_id}
          onPick={(projectId, sectionId) => {
            moveTask(t.id, projectId, sectionId).then(onChanged, onChanged);
          }}
          close={closeMover}
        />
      ) : null}
      {nesting ? (
        <NestPicker
          anchor={root}
          task={t}
          locations={locations}
          onPick={(parentId) => {
            setParent(t.id, parentId).then(onChanged, onChanged);
          }}
          close={closeNester}
        />
      ) : null}
    </Fragment>
  );
}
