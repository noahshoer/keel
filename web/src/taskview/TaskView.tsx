// The task view: header, title line, fields card and sub-task card for one
// level of the view stack (crates/ui/src/task_view/view.rs `TaskView`, without
// the native glass branches). Every change saves right away through
// `saveEdit`, the same path as the editor; saves are fire-and-forget, so the
// view moves at once and the reload that follows catches up.
import { type ComponentProps, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Loaded } from "../app/load";
import type { EditorPick, EditorValues, Id, NewNames, Recurrence, TaskDetail } from "../bindings";
import { localToday } from "../clock";
import {
  applyPick,
  applyTitle,
  editorView,
  fieldLayout,
  keepAsText,
  movesOccurrence,
  newNames,
  reminderDraftOf,
  repeatText,
  streakText,
  toggleLabel,
  unhighlightAt,
  valuesFromTask,
  withProject,
  withStoredPlain,
  withTitle,
} from "../core";
import { useAllDayTime } from "../editor/allDayTime";
import { usePillFade } from "../editor/pillFade";
import { FIELD_PICKERS, type Pop } from "../editor/pop";
import { saveEdit } from "../editor/save";
import { useSuggestions } from "../editor/useSuggestions";
import { slideClose } from "../gestures/sheet";
import {
  addLabel,
  addProjectGetId,
  completeTask,
  setDoneWithSubtasks,
  setParent,
  setStreak,
  uncompleteTask,
} from "../ipc/actions";
import { checkLabels } from "../lists/checkName";
import { CHECK_CLASS } from "../lists/chips";
import { NestPicker } from "../lists/NestPicker";
import { deleteWithUndo } from "../lists/undoDelete";
import { PickerHost } from "../sheets/pickerHost";
import { isTouch } from "../shell/device";
import { openAndFocus } from "../shell/focus";
import { haptic } from "../shell/haptics";
import {
  CheckIcon,
  ChevronLeftIcon,
  FireIcon,
  MoreIcon,
  TargetSmallIcon,
  TrophySmallIcon,
  XIcon,
} from "../shell/icons";
import { useLayer } from "../shell/layers";
import { useWideLayout } from "../shell/platform";
import { Description } from "./Description";
import { commitDrafts, takesStoredText } from "./drafts";
import { FieldControl } from "./FieldControl";
import { GrowingText } from "./GrowingText";
import { MoreMenu } from "./MoreMenu";
import { MovePrompt } from "./MovePrompt";
import { NewNamesPopup } from "./NewNamesPopup";
import { useTaskNav } from "./nav-context";
import { StreakOnKeyboard, StreakPopover } from "./StreakPopover";
import { SubtaskCard } from "./SubtaskCard";
import { fieldsShown, sameValues, settle } from "./view-rules";

/** Where the view goes after saving a pending title or description. */
type NavTo = { push: Id } | "back" | "close";

/** Nothing new to create. */
const NO_NAMES: NewNames = { projects: [], labels: [] };

/** One task's view; on the phone layout its field pickers are sheets (`PickerHost`). */
export function TaskView(props: ComponentProps<typeof TaskViewBody>) {
  return (
    <PickerHost.Provider value={!useWideLayout()}>
      <TaskViewBody {...props} />
    </PickerHost.Provider>
  );
}

function TaskViewBody({
  detail,
  depth,
  active,
  loaded,
  onChanged,
}: {
  detail: TaskDetail;
  /** How many views are stacked (Back shows above one). */
  depth: number;
  /**
   * False for the view under a sub-task's, kept mounted and out of sight for
   * the edge swipe: no header (a spacer of its height), and it leaves the
   * shared flags (add sub-task, close) to the top one.
   */
  active: boolean;
  loaded: Loaded;
  /** Reload after a change. */
  onChanged: () => void;
}) {
  const nav = useTaskNav();
  const { projects, sections, labels } = loaded;
  const today = localToday();
  const task = detail.task;
  const id = task.id;
  const rule = task.due?.recurrence ?? null;
  const recurring = task.due?.is_recurring ?? false;

  // The task as the editor sees it, with its reminders.
  const stored = useMemo<EditorValues>(
    () => ({
      ...valuesFromTask(task),
      reminders: loaded.reminders.filter((r) => r.task_id === task.id).map(reminderDraftOf),
    }),
    [task, loaded.reminders],
  );
  const keepLabel = stored.repeat === "keep" ? (rule !== null ? repeatText(rule) : "") : null;

  // `base` is what was last saved (ahead of the reload that confirms it);
  // `title` and `desc` are the drafts typed in place. Refs mirror them, so a
  // second call in the same tick sees the first one's change.
  const [base, setBaseState] = useState(stored);
  const baseRef = useRef(stored);
  const setBase = (v: EditorValues) => {
    baseRef.current = v;
    setBaseState(v);
  };
  const seen = useRef(stored);
  const [title, setTitleState] = useState(stored.content);
  const titleRef = useRef(stored.content);
  // The phrases in the title that stay text: all of the stored title's, until
  // they're retyped, and any backspaced to plain (so they don't apply).
  const plainOf = (content: string) =>
    withStoredPlain({ ...stored, content, plain: [] }, projects, sections, today).plain;
  const plainRef = useRef(plainOf(stored.content));
  const [plain, setPlainState] = useState(plainRef.current);
  const setPlain = (p: Array<[number, number]>) => {
    plainRef.current = p;
    setPlainState(p);
  };
  // The title replaced by the stored one or a save.
  const setTitle = (s: string) => {
    titleRef.current = s;
    setTitleState(s);
    setPlain(plainOf(s));
  };
  // The title typed: the kept-plain phrases follow the text.
  const typeTitle = (s: string) => {
    const typed = withTitle({ ...baseRef.current, content: titleRef.current, plain: plainRef.current }, s);
    titleRef.current = s;
    setTitleState(s);
    setPlain(typed.plain);
  };
  const [desc, setDescState] = useState(stored.description);
  const descRef = useRef(stored.description);
  const setDesc = (s: string) => {
    descRef.current = s;
    setDescState(s);
  };
  // The stored task changed (a save landed, or an edit elsewhere): take it,
  // and reset only the drafts whose stored text changed. Our own save coming
  // back leaves a draft typed since alone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the stored values change; the setters write refs.
  useEffect(() => {
    const old = seen.current;
    if (sameValues(stored, old)) return;
    const saved = baseRef.current;
    if (takesStoredText(stored.content, old.content, saved.content)) setTitle(stored.content);
    if (takesStoredText(stored.description, old.description, saved.description)) setDesc(stored.description);
    setBase(stored);
    seen.current = stored;
  }, [stored]);

  const [descOpen, setDescOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [nesting, setNesting] = useState(false);
  const closeNester = useCallback(() => setNesting(false), []);
  const [open, setOpen] = useState<Pop>(null);
  // On the phone layout a field picker is a sheet over the view, with its own scrim and Escape.
  const sheetOpen = useContext(PickerHost) && open !== null && FIELD_PICKERS.has(open);
  const popoverOpen = (open !== null && !sheetOpen) || moreOpen;
  // The field pickers, the ••• menu and the dialogs are layers themselves; the streak's
  // popovers aren't, so they are one here.
  useLayer(active && open?.startsWith("streak") === true, () => setOpen(null));

  type Pair = { before: EditorValues; after: EditorValues; rule: Recurrence | null };
  // A move of one occurrence resets a streak going, so it waits for an answer;
  // so does a retyped title naming projects or labels that don't exist yet.
  type PendingMove =
    | { kind: "move"; move: () => void; cancel: () => void }
    | { kind: "names"; names: NewNames; save: (unticked: NewNames) => void };
  const [pendingMove, setPendingMoveState] = useState<PendingMove | null>(null);
  const pendingRef = useRef<PendingMove | null>(null);
  const setPendingMove = (p: PendingMove | null) => {
    pendingRef.current = p;
    setPendingMoveState(p);
  };
  const asksFirst = (before: EditorValues, after: EditorValues) =>
    task.streak_enabled && task.streak_current > 0 && movesOccurrence(before, after, rule);
  // Reads the ref, so it keeps its identity (the prompt's outside-click close).
  // The names prompt goes back to editing: the typed title stays, unsaved.
  const cancelMove = useCallback(() => {
    const p = pendingRef.current;
    pendingRef.current = null;
    setPendingMoveState(null);
    if (p?.kind === "move") p.cancel();
  }, []);
  // Creates the ticked names first (labels best effort), then saves; a
  // created project takes the task.
  const save = async (pair: Pair, create: NewNames = NO_NAMES) => {
    for (const name of create.labels) await settle(addLabel(name));
    const project = create.projects[0];
    const projectId = project === undefined ? null : await addProjectGetId(project).catch(() => null);
    const after = projectId === null ? pair.after : withProject(pair.after, projectId);
    await saveEdit(id, pair.before, after, pair.rule, localToday());
  };
  // The title / description edit to save, if any (`base` moves ahead). An
  // emptied title goes back to the saved one. A retyped title applies what it
  // says (a date, a priority, ...) and loses those words; one with nothing
  // else in it goes back too.
  // What the drafts would save (`pair`) and the title they leave, without
  // applying either; `take` applies it.
  type Draft = { pair: Pair | null; title: string };
  const readDrafts = (): Draft => {
    const before = baseRef.current;
    const typed = titleRef.current.trim();
    const retyped = typed !== "" && typed !== before.content;
    const applied = retyped
      ? applyTitle(
          { ...before, content: titleRef.current, description: descRef.current, plain: plainRef.current },
          rule,
          projects,
          sections,
          today,
        )
      : null;
    if (applied !== null) {
      const after = { ...applied.values, description: descRef.current };
      return {
        pair: sameValues(before, after) ? null : { before, after, rule: applied.rule },
        title: after.content,
      };
    }
    const drafts = commitDrafts(before, retyped ? before.content : titleRef.current, descRef.current);
    return { pair: drafts.save === null ? null : { ...drafts.save, rule }, title: drafts.title };
  };
  const take = (d: Draft, create: NewNames = NO_NAMES) => {
    if (d.title !== titleRef.current) setTitle(d.title);
    if (d.pair !== null) {
      setBase(d.pair.after);
      // Not tied to the view: it may close before the save lands.
      void settle(save(d.pair, create)).then(onChanged);
    }
  };
  // The values the typed title and description would save from.
  const typedValues = (): EditorValues => ({
    ...baseRef.current,
    content: titleRef.current,
    description: descRef.current,
    plain: plainRef.current,
  });
  // The new names a retyped title has, if any.
  const retypedNames = (): NewNames | null => {
    const typed = titleRef.current.trim();
    if (typed === "" || typed === baseRef.current.content) return null;
    const names = newNames(typedValues(), projects, sections, labels, today);
    return names.projects.length > 0 || names.labels.length > 0 ? names : null;
  };
  // Runs `go` with the names to create: none when the retyped title names no
  // new projects or labels, else the ones ticked in the prompt (the unticked
  // ones stay text in the title). Back to editing never runs it.
  const withNewNames = (go: (create: NewNames) => void) => {
    const names = retypedNames();
    if (names === null) {
      go(NO_NAMES);
      return;
    }
    setOpen(null);
    setPendingMove({
      kind: "names",
      names,
      save: (unticked) => {
        setPlain(keepAsText(typedValues(), unticked, projects, sections, today).plain);
        go({
          projects: names.projects.filter((n) => !unticked.projects.includes(n)),
          labels: names.labels.filter((n) => !unticked.labels.includes(n)),
        });
      },
    });
  };
  // Saves the drafts, then `then`. A retyped title naming new projects or
  // labels asks which to create; Back to editing saves nothing and stays.
  const saveDrafts = (then?: () => void) => withNewNames((create) => saveRead(readDrafts(), create, then));
  // A typed date that would reset a streak asks first; Cancel keeps the
  // description but not the retyped title.
  const saveRead = (d: Draft, create: NewNames, then?: () => void) => {
    if (d.pair !== null && asksFirst(d.pair.before, d.pair.after)) {
      setOpen(null);
      setPendingMove({
        kind: "move",
        move: () => {
          take(d, create);
          then?.();
        },
        cancel: () => {
          const before = baseRef.current;
          const drafts = commitDrafts(before, before.content, descRef.current);
          take({ pair: drafts.save === null ? null : { ...drafts.save, rule }, title: before.content });
          then?.();
        },
      });
      return;
    }
    take(d, create);
    then?.();
  };
  // Moves at once (a second fast tap on Back acts on the view below, not
  // again on this one); the pending edit still saves. Only a move that would
  // reset a streak holds it, until it's answered.
  const navigate = (to: NavTo) =>
    saveDrafts(() => {
      if (to === "back") nav.back();
      else if (to === "close") nav.close();
      else nav.push(to.push);
    });
  // A list row's "Add sub-task" opens the view with the editor showing.
  useEffect(() => {
    if (active && nav.addSub) {
      nav.clearAddSub();
      setAdding(true);
    }
  }, [active, nav]);
  // A tap on the scrim, a drag that pulled the sheet down, or Escape.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  useEffect(() => {
    if (active && nav.closeAsked) {
      nav.clearCloseAsked();
      navigateRef.current("close");
    } else if (active && nav.backAsked) {
      nav.clearBackAsked();
      navigateRef.current("back");
    }
  }, [active, nav]);

  // A picker's change, saved now; a move that would reset a streak asks first.
  const fieldsCard = useRef<HTMLDivElement>(null);
  const titleLine = useRef<HTMLDivElement>(null);
  const commitValues = (after: EditorValues) => {
    const before = baseRef.current;
    if (sameValues(before, after)) return;
    setBase(after);
    void settle(save({ before, after, rule })).then(onChanged);
  };
  const saveValues = (after: EditorValues) => {
    if (asksFirst(baseRef.current, after)) {
      setOpen(null);
      setPendingMove({ kind: "move", move: () => commitValues(after), cancel: () => {} });
    } else {
      commitValues(after);
    }
  };
  // Today at pick time, as Dioxus reads it: a view left open past midnight.
  const pick = (p: EditorPick) =>
    saveValues(applyPick(baseRef.current, p, false, projects, sections, localToday()));
  const toggle = (name: string) =>
    saveValues(toggleLabel(baseRef.current, name, false, projects, sections, localToday()));

  // On touch a tracked streak opens on the keyboard, which only a focus inside
  // the tap raises. Otherwise it hangs from what opened it.
  const goalField = useRef<HTMLInputElement>(null);
  const openStreak = (from: "streak-row" | "streak-more") => {
    const onKeyboard = isTouch() && task.streak_enabled;
    openAndFocus(() => {
      setMoreOpen(false);
      setOpen(onKeyboard ? "streak-keyboard" : open === from ? null : from);
    }, goalField);
  };

  // Completing saves the drafts first. A streak reset doesn't ask (the
  // occurrence is done either way); new names in a retyped title do, and Back
  // to editing neither saves nor completes.
  const completeHere = () => withNewNames(completeWith);
  const completeWith = (create: NewNames) => {
    if (!nav.holdCircles()) return;
    const { pair, title } = readDrafts();
    if (title !== titleRef.current) setTitle(title);
    if (pair !== null) setBase(pair.after);
    const done = detail.done;
    if (!done) haptic("complete");
    void (async () => {
      if (pair !== null) await settle(save(pair, create));
      if (done) await settle(uncompleteTask(id));
      // Back to the parent, or closed at the top.
      else if (await settle(completeTask(id))) nav.completedHere();
      onChanged();
      await nav.releaseCircles();
    })();
  };

  // The fields show what the title being typed says (and the stored values
  // again once a phrase is backspaced to plain).
  const draft: EditorValues = { ...base, content: title, description: desc, plain };
  const allDay = useAllDayTime();
  const view = editorView(draft, true, keepLabel, rule, projects, sections, labels, today, allDay ?? null);
  const v: EditorValues = { ...view.shown, content: base.content, description: desc };
  const { fields, missing } = fieldsShown(fieldLayout(v, task.streak_enabled, loaded.inbox.id), descOpen);
  const rows = fields.filter((f) => f !== "Description");
  const pillRow = usePillFade(missing.length);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const suggestions = useSuggestions({
    values: draft,
    projects,
    sections,
    labels,
    today,
    field: titleField,
    closed: open !== null || moreOpen || pendingMove !== null,
    onPick: typeTitle,
  });
  const fieldProps = {
    values: v,
    view,
    labels,
    today,
    open,
    setOpen,
    onPick: pick,
    onToggle: toggle,
    onLabelsChanged: onChanged,
    onOpenDescription: () => flushSync(() => setDescOpen(true)),
    streak: {
      on: task.streak_enabled,
      // Its goal stays, for when it's turned on again.
      onToggle: () => void settle(setStreak(id, !task.streak_enabled, task.streak_goal)).then(onChanged),
    },
  };

  return (
    <div
      className={active ? "task-view" : "task-view tv-under"}
      data-view-id={task.id}
      aria-hidden={active ? "false" : "true"}
    >
      {popoverOpen ? (
        // biome-ignore lint/a11y/useKeyWithClickEvents: a transparent click-away layer, as in the Dioxus view.
        // biome-ignore lint/a11y/noStaticElementInteractions: same markup as the Dioxus UI.
        <div
          // Not under the ••• menu: only a long press dims the page (step 11, option B).
          className={open === null ? "pop-backdrop" : "pop-backdrop dim"}
          onClick={() => {
            setOpen(null);
            setMoreOpen(false);
          }}
        />
      ) : null}
      {open === "streak-keyboard" ? (
        <StreakOnKeyboard task={task} onChanged={onChanged} goal={goalField} />
      ) : null}
      {active ? (
        <div className="tv-head">
          {depth > 1 ? (
            <button
              type="button"
              className="tv-back tv-round"
              title="Back"
              aria-label="Back"
              onClick={() => navigate("back")}
            >
              <ChevronLeftIcon />
            </button>
          ) : (
            <button
              type="button"
              className="tv-close tv-round"
              title="Close"
              aria-label="Close"
              // On the phone layout the sheet slides down first.
              onClick={() => {
                if (!slideClose(document, window)) navigate("close");
              }}
            >
              <XIcon />
            </button>
          )}
          <div className="chip-wrap tv-head-actions">
            <button
              type="button"
              ref={moreButton}
              className="tv-more tv-round"
              title="Task options"
              aria-label="Task options"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((o) => !o)}
            >
              <MoreIcon />
            </button>
            {moreOpen ? (
              <MoreMenu
                recurring={recurring}
                onStreak={() => openStreak("streak-more")}
                doneWith={detail.has_subtasks || task.done_with_subtasks ? task.done_with_subtasks : null}
                onDoneWith={() => {
                  setMoreOpen(false);
                  void settle(setDoneWithSubtasks(id, !task.done_with_subtasks)).then(onChanged);
                }}
                onNest={() => {
                  setMoreOpen(false);
                  setNesting(true);
                }}
                onDelete={() => {
                  setMoreOpen(false);
                  // The reload prunes the stack: this view and any above it close.
                  void settle(deleteWithUndo(task)).then(onChanged);
                }}
                close={() => setMoreOpen(false)}
                opener={moreButton}
              />
            ) : null}
            {nesting ? (
              <NestPicker
                anchor={moreButton}
                task={task}
                locations={{ projects: loaded.projects, sections: loaded.sections, all: loaded.all }}
                onPick={(parentId) => {
                  void settle(setParent(id, parentId)).then(onChanged);
                }}
                close={closeNester}
              />
            ) : null}
            {open === "streak-more" ? <StreakPopover task={task} onChanged={onChanged} /> : null}
          </div>
        </div>
      ) : (
        <div className="tv-head-space" />
      )}
      <div className="tv-body">
        <div className="tv-scroll">
          <div ref={titleLine} className={detail.done ? "tv-titleline done" : "tv-titleline"}>
            <button
              type="button"
              className={detail.done ? "check done" : CHECK_CLASS[task.priority]}
              {...checkLabels(task.content, detail.done)}
              onClick={completeHere}
            >
              <CheckIcon />
            </button>
            <GrowingText
              className="tv-title"
              value={title}
              placeholder="Task name"
              segments={view.segments}
              labels={labels}
              onUnhighlight={(caret) => {
                const next = unhighlightAt(draft, projects, sections, today, caret);
                if (next !== null) setPlain(next.plain);
              }}
              onCaret={suggestions.onCaret}
              onKey={suggestions.onKey}
              fieldRef={titleField}
              onInput={typeTitle}
              onCommit={() => saveDrafts()}
            />
            {suggestions.list}
          </div>
          {fields.includes("Description") ? (
            <div className="tv-desc-line">
              <Description
                value={desc}
                autoFocus={descOpen && baseRef.current.description.trim() === ""}
                onInput={(text) => {
                  setDesc(text);
                  // Emptied, it stays until it's left.
                  setDescOpen(true);
                }}
                onCommit={() => {
                  saveDrafts();
                  setDescOpen(false);
                }}
              />
            </div>
          ) : null}
          {rows.length > 0 || task.streak_enabled ? (
            <div ref={fieldsCard} className="tv-card tv-fields">
              {task.streak_enabled ? (
                <div className="tv-row">
                  <div className="chip-wrap">
                    <button
                      type="button"
                      className="tv-field-btn tv-streak"
                      onClick={() => openStreak("streak-row")}
                    >
                      <FireIcon />
                      {streakText(task)}
                      <span className="tv-streak-best">
                        <span className="tv-streak-stat" title="Best">
                          <TrophySmallIcon />
                          {task.streak_best}
                        </span>
                        {task.streak_goal === null ? null : (
                          <span className="tv-streak-stat" title="Goal">
                            <TargetSmallIcon />
                            {task.streak_goal}
                          </span>
                        )}
                      </span>
                    </button>
                    {open === "streak-row" ? <StreakPopover task={task} onChanged={onChanged} /> : null}
                  </div>
                </div>
              ) : null}
              {rows.flatMap((f) => {
                const row = (
                  <div key={f} className="tv-row">
                    <FieldControl field={f} missing={null} {...fieldProps} />
                  </div>
                );
                return f === "Date" && v.repeat !== "none"
                  ? [
                      row,
                      <div key="repeat" className="tv-row">
                        <FieldControl field="Repeat" missing={null} {...fieldProps} />
                      </div>,
                    ]
                  : [row];
              })}
            </div>
          ) : null}
          {missing.length > 0 ? (
            <div className={`tv-pills-wrap ${pillRow.fadeClass}`}>
              <div ref={pillRow.ref} className="tv-pills" onScroll={pillRow.onScroll}>
                {missing.map((m) => (
                  <span key={m.label} className="tv-pill-slot">
                    <FieldControl field={null} missing={m} {...fieldProps} />
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {pendingMove?.kind === "names" ? (
            <NewNamesPopup
              anchor={titleLine}
              names={pendingMove.names}
              onClose={cancelMove}
              onBack={() => {
                cancelMove();
                titleLine.current?.querySelector("textarea")?.focus();
              }}
              onSave={(unticked) => {
                setPendingMove(null);
                pendingMove.save(unticked);
              }}
            />
          ) : null}
          {pendingMove?.kind === "move" ? (
            <MovePrompt
              anchor={fieldsCard}
              streak={task.streak_current}
              onCancel={cancelMove}
              onMove={() => {
                setPendingMove(null);
                pendingMove.move();
              }}
            />
          ) : null}
          <SubtaskCard
            detail={detail}
            loaded={loaded}
            adding={adding}
            setAdding={setAdding}
            onOpen={(sub) => navigate({ push: sub })}
            onChanged={onChanged}
          />
        </div>
      </div>
    </div>
  );
}
