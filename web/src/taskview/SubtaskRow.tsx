// One direct sub-task in the task view (crates/ui/src/task_view/view.rs
// `SubtaskRow`): its circle (complete, or reopen when checked), its name, its
// streak, its own "x/y", and a ›. The rest of the row opens its view. A long
// press or a right click opens the same menu as a list row (`TaskMenu`, with
// Move to… from the page's `LocationsContext`).
import { Fragment, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Id, SubtaskLine } from "../bindings";
import { ROW_PRESS } from "../gestures/long-press";
import { completeTask, deleteTask, moveTask, setParent, uncompleteTask } from "../ipc/actions";
import { checkLabels } from "../lists/checkName";
import { CHECK_CLASS } from "../lists/chips";
import { LocationsContext } from "../lists/locations";
import { MovePicker } from "../lists/MovePicker";
import { NestPicker } from "../lists/NestPicker";
import { StreakPanel } from "../lists/StreakPanel";
import { SubtaskProgress } from "../lists/SubtaskProgress";
import { TaskMenu } from "../lists/TaskMenu";
import { haptic } from "../shell/haptics";
import { CheckIcon, ChevronRightIcon, FireIcon } from "../shell/icons";
import { useTaskNav } from "./nav-context";

export function SubtaskRow({
  row,
  onOpen,
  onChanged,
}: {
  row: SubtaskLine;
  onOpen: (id: Id) => void;
  onChanged: () => void;
}) {
  const nav = useTaskNav();
  const t = row.task;
  const done = row.done;
  const root = useRef<HTMLDivElement>(null);
  const locations = useContext(LocationsContext);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [nesting, setNesting] = useState(false);
  const [panel, setPanel] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const closeMover = useCallback(() => setMoving(false), []);
  const closeNester = useCallback(() => setNesting(false), []);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const open = () => setMenu(true);
    el.addEventListener(ROW_PRESS, open);
    return () => el.removeEventListener(ROW_PRESS, open);
  }, []);
  const recurring = t.due?.is_recurring ?? false;
  return (
    <Fragment>
      <div
        ref={root}
        className={done ? "tv-sub done" : "tv-sub"}
        data-menu-id={t.id}
        data-lifted={menu || moving || nesting ? "" : undefined}
      >
        <button
          type="button"
          className={done ? "check done" : CHECK_CLASS[t.priority]}
          {...checkLabels(t.content, done)}
          onClick={() => {
            if (!nav.holdCircles()) return;
            if (!done) haptic("complete");
            // Not tied to the row: it goes once the task is done.
            const sent = done ? uncompleteTask(t.id) : completeTask(t.id);
            void sent
              .then((res) => {
                // Its parent, the task on screen, completed with it: as if ticked here.
                if (t.parent_id !== null && res.auto_completed.includes(t.parent_id)) nav.completedHere();
                onChanged();
              }, onChanged)
              .then(() => nav.releaseCircles());
          }}
        >
          <CheckIcon />
        </button>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the Dioxus row body is a plain div (app.css styles it). */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: same markup as the Dioxus UI. */}
        <div className="tv-sub-body" title="Open task" onClick={() => onOpen(t.id)}>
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
            deleteTask(t.id).then(onChanged, onChanged);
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
