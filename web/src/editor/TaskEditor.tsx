// The Todoist-style task editor card, shared by "+ Add task", "Add sub-task"
// and editing (crates/ui/src/editor.rs `TaskEditor`). When adding, the title
// is parsed as quick add with live highlighting, and what it says fills the pills. Every
// decision about the values is keel-core's (`editorView`, `applyPick`, …).
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { holdPage } from "../app/pageHold";
import { holdTouches } from "../app/touchHold";
import type {
  EditorPick,
  EditorValues,
  EditorView,
  Label,
  NewNames,
  Project,
  Section,
  SpanKind,
} from "../bindings";
import { localToday } from "../clock";
import {
  applyPick,
  editorView,
  keepAsText,
  locationPick,
  newNames,
  readRepeat,
  toggleLabel,
  unhighlightAt,
  withTitle,
} from "../core";
import { PickerHost } from "../sheets/pickerHost";
import { isTouch, prefersReducedMotion } from "../shell/device";
import { type ClosedBy, closedBy } from "../shell/focus";
import { ArrowUpIcon, FlagFilledIcon, RepeatSmallIcon } from "../shell/icons";
import { useLayer } from "../shell/layers";
import { useTabLayout } from "../shell/platform";
import { useAllDayTime } from "./allDayTime";
import { DatePicker } from "./DatePicker";
import { DeadlinePicker } from "./DeadlinePicker";
import { HighlightedTitle } from "./HighlightedTitle";
import { flagClass, locationChosen, locationFace, locationItems, priorityItems } from "./items";
import { CARD_GAP, lowerKeyboardNow, useHeldKeyboard, useKeyboard } from "./keyboardAnchor";
import { LabelPicker } from "./LabelPicker";
import { Menu, type MenuItem } from "./Menu";
import { NewNamesPrompt } from "./NewNamesPrompt";
import { type TypedPills, usePillFade, useRevealFilled } from "./pillFade";
import { fillHint, fillOrder, holdOrder, rowOrder, usePillSlide } from "./pillOrder";
import { cx, DEADLINE_TITLE, type Pop } from "./pop";
import { ReminderPicker } from "./ReminderPicker";
import { StreakPicker } from "./StreakPicker";
import { mirrorEnd } from "./titleMarks";
import { useSuggestions } from "./useSuggestions";

/** Stops a press taking focus from the title, except in a field of its own. */
function keepFocus(e: MouseEvent<HTMLElement>): void {
  const target = e.target as HTMLElement;
  if (!target.closest("input, textarea, select")) e.preventDefault();
}

function streakPillText(view: EditorView): string {
  if (!view.shown.streak) return "+ Streak";
  return view.shown.streak_goal === null ? "Streak" : `Streak ${view.shown.streak_goal}`;
}

/**
 * Which pills show a value, by their `title`, in the row's order: what orders
 * them on touch and what colors the Priority, Project and Repeat pills.
 */
function pillsFilled(view: EditorView, values: EditorValues): Record<string, boolean> {
  return {
    Date: view.date_chip[1] !== null,
    [DEADLINE_TITLE]: view.shown.deadline !== "",
    Priority: ["1", "2", "3"].includes(view.shown.priority),
    "Project / section": view.new_project !== null || locationChosen(view.locations, view.location),
    Labels: view.shown.labels.length > 0 || view.new_labels.length > 0,
    Reminders: values.reminders.length > 0,
    Repeat: view.repeat_rule !== null,
    Streak: view.streak_offered && view.shown.streak,
  };
}

/** What each pill with a phrase in the title says, by the pill's `title`. */
function typedPills(view: EditorView): TypedPills {
  // Keywords are filters' alone: no pill.
  const pills: Record<Exclude<SpanKind, "Keyword">, [string, string]> = {
    Date: ["Date", view.date_chip[0]],
    Time: ["Date", view.date_chip[0]],
    Deadline: [DEADLINE_TITLE, view.deadline_text],
    Priority: ["Priority", view.priority_text],
    Project: ["Project / section", view.location_text],
    Section: ["Project / section", view.location_text],
    Label: ["Labels", view.labels_text],
    Repeat: ["Repeat", view.repeat_chip_text],
    Streak: ["Streak", streakPillText(view)],
  };
  const typed: TypedPills = {};
  for (const { kind } of view.segments) {
    if (kind !== null && kind !== "Keyword") {
      const [title, text] = pills[kind];
      typed[title] = text;
    }
  }
  // It appears with a repeat, beyond the end of the row: bring it into view.
  if (view.streak_offered) typed["Streak"] = streakPillText(view);
  return typed;
}

export function TaskEditor({
  initial,
  projects,
  sections,
  labels,
  submitText,
  onSubmit,
  onCancel,
  onChanged,
  titleRef,
}: {
  initial: EditorValues;
  projects: Project[];
  sections: Section[];
  labels: Label[];
  submitText: string;
  onSubmit: (v: EditorValues) => void;
  /** Closing without saving, from a key (Escape) or a pointer (Cancel, a tap outside). */
  onCancel: (by: ClosedBy) => void;
  /** After a label was created from the labels menu. */
  onChanged: () => void;
  /** The title field, for a caller that focuses it inside a tap. */
  titleRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [values, setValues] = useState(initial);
  const [open, setOpen] = useState<Pop>(null);
  const [touch] = useState(isTouch);
  const phone = useTabLayout() && touch;
  const keyboard = useHeldKeyboard(useKeyboard(touch, true), open === "streak-goal");
  useEffect(() => (touch ? holdPage() : undefined), [touch]);
  useEffect(() => (touch ? holdTouches() : undefined), [touch]);
  const title = titleRef;
  // The date's calendar needs more room than the keyboard leaves, so it lowers
  // the keyboard; whatever replaces it brings the keyboard back, inside the tap.
  // The deadline's is the grid alone, which fits above the keyboard.
  const madeRoom = useRef(false);
  const beforeCalendar = useRef(initial);
  const roomFrom = useRef<HTMLElement | null>(null);
  const makeRoom = () => {
    // What the calendar's X goes back to.
    beforeCalendar.current = latest.current;
    if (!touch) return;
    madeRoom.current = true;
    // The field the keyboard is up for, unless it's inside the picker being replaced.
    const focused = document.activeElement as HTMLElement | null;
    roomFrom.current =
      focused?.closest(".on-keyboard") && !focused.closest(".popover") ? focused : title.current;
    // The card sets off with the keyboard, not when Swift reports it, and the
    // keyboard a frame after: iOS moves it at once, the card's ride reaches the
    // screen a frame or two after the page starts it.
    if (focused?.closest("input, textarea") && lowerKeyboardNow())
      requestAnimationFrame(() => focused.blur());
    else focused?.blur();
  };
  const setPop = (p: Pop) => {
    setOpen(p);
    if (madeRoom.current) {
      madeRoom.current = false;
      (roomFrom.current ?? title.current)?.focus();
    } else if (touch && document.activeElement?.closest(".popover")) {
      // The picker's own field is going away; the keyboard stays for the title.
      title.current?.focus();
    }
    if (p === "deadline") beforeCalendar.current = latest.current;
  };
  /** Going to the title or description closes the picker; that field keeps the keyboard. */
  const closeForField = () => {
    if (open === null) return;
    madeRoom.current = false;
    setPop(null);
  };
  // Pointer up, since iOS sends no click for a tap in the field that has the cursor.
  const tapField = (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest(".title-input, .desc")) closeForField();
  };
  const pillRow = usePillFade(values);
  // Submitting resets the form to blank (an empty title can't be submitted, so
  // a second Enter is a no-op). A ref, so two Enters handled before a re-render
  // still see the first one's effect.
  const latest = useRef(values);
  latest.current = values;
  // The filled pills in the order they were filled (`pillOrder.ts`); a new task starts over.
  const fill = useRef<string[]>([]);
  const today = localToday();
  const allDay = useAllDayTime();
  const allDayRead = allDay !== undefined;
  const view = editorView(values, true, null, null, projects, sections, labels, today, allDay ?? null);
  const pick = (p: EditorPick) => setValues((v) => applyPick(v, p, true, projects, sections, today));
  const typedRepeat = {
    read: (text: string) => readRepeat(text, view.shown.date, today),
    onSubmit: (text: string) => pick({ type: "repeatText", text }),
    current: view.repeat_days,
    today,
  };

  // The save prompt: the new names and the values they were read from.
  const [asking, setAsking] = useState<{ names: NewNames; values: EditorValues } | null>(null);
  const submit = () => {
    const v = latest.current;
    if (
      asking !== null ||
      !editorView(v, true, null, null, projects, sections, labels, today, allDay ?? null).can_submit
    )
      return;
    // Saving a title that names projects or labels that don't exist yet asks
    // first which to create (the prompt takes the card's place).
    const names = newNames(v, projects, sections, labels, today);
    if (names.projects.length > 0 || names.labels.length > 0) {
      setPop(null);
      setAsking({ names, values: v });
      return;
    }
    finish(v);
  };
  // The title comes back inside the tap, so iOS raises the keyboard again.
  const leavePrompt = () => {
    flushSync(() => setAsking(null));
    title.current?.focus();
  };
  // Escape, from anywhere on the page: the save prompt goes back to the card, else the open picker
  // closes, else the card does. (An open placed picker is a layer above this one and takes it first.)
  // A key in a field outside the card (the sidebar's search) stays that field's.
  const cardEl = useRef<HTMLFormElement>(null);
  useLayer(
    true,
    () => {
      if (asking !== null) leavePrompt();
      else if (open !== null) setPop(null);
      else onCancel("key");
    },
    cardEl,
  );
  const saveFromPrompt = (unticked: NewNames) => {
    const v = asking === null ? latest.current : asking.values;
    leavePrompt();
    finish(keepAsText(v, unticked, projects, sections, today));
  };
  const finish = (v: EditorValues) => {
    latest.current = initial;
    setValues(initial);
    setPop(null);
    // The next task's pills start over, emptied ones included.
    fill.current = [];
    // The next task starts with its title, wherever this one ended.
    title.current?.focus();
    onSubmit(v);
  };

  // On touch the row scrolls, so the filled pills come first, in the order they
  // were filled. The row holds still while a picker is open (`holdOrder`).
  const filled = pillsFilled(view, values);
  const typed = typedPills(view);
  fill.current = fillOrder(
    fill.current,
    Object.keys(filled).filter((p) => filled[p]),
    fillHint(Object.keys(typed)),
  );
  useRevealFilled(pillRow.ref, typed, fill.current, filled["Date"] ? "Date" : null, open !== null);

  const repeatItems: MenuItem[] = view.repeat_options.map(([value, label]) => ({ value, label }));

  const calendarActions = {
    onDone: () => setPop(null),
    onCancel: () => {
      latest.current = beforeCalendar.current;
      setValues(beforeCalendar.current);
      setPop(null);
    },
  };

  const pillEntries: Array<[string, ReactNode]> = [
    [
      "Date",
      <DatePicker
        key="date"
        date={view.shown.date}
        time={view.shown.time}
        text={view.date_chip[0]}
        bucket={view.date_chip[1]}
        repeats={view.repeat_days}
        repeat={{
          items: repeatItems,
          selected: view.repeat_selected,
          text: repeatItems.find((i) => i.value === view.repeat_selected)?.label ?? view.repeat_chip_text,
          onSelect: (value) => pick({ type: "repeat", value }),
          typed: typedRepeat,
        }}
        today={today}
        open={open}
        setOpen={setPop}
        onChange={(date, time) => pick({ type: "date", date, time })}
        onCalendar={makeRoom}
        actions={calendarActions}
      />,
    ],
    [
      DEADLINE_TITLE,
      <DeadlinePicker
        key="deadline"
        deadline={view.shown.deadline}
        text={view.deadline_text}
        urgent={view.deadline_urgent}
        today={today}
        open={open}
        setOpen={setPop}
        onChange={(date) => pick({ type: "deadline", date })}
        actions={calendarActions}
      />,
    ],
    [
      "Priority",
      <Menu
        key="priority"
        id="priority"
        title="Priority"
        icon={<FlagFilledIcon />}
        iconClass={flagClass(view.shown.priority)}
        text={view.priority_text}
        items={priorityItems()}
        selected={view.shown.priority}
        open={open}
        setOpen={setPop}
        chipClass={filled["Priority"] ? `pill-p${view.shown.priority} pill-tinted pill-set` : ""}
        onSelect={(value) => pick({ type: "priority", value })}
      />,
    ],
    [
      "Project / section",
      <Menu
        key="location"
        id="location"
        title="Project / section"
        icon={locationFace(view.locations, view.location).icon}
        iconClass={locationFace(view.locations, view.location).iconClass}
        text={view.new_project ?? view.location_text}
        items={locationItems(view.locations)}
        selected={view.location}
        open={open}
        setOpen={setPop}
        chipClass={
          view.new_project !== null ? "pill-new" : filled["Project / section"] ? "pill-set pill-project" : ""
        }
        onSelect={(value) => pick(locationPick(value))}
      />,
    ],
    [
      "Labels",
      <LabelPicker
        key="labels"
        labels={labels}
        selected={view.shown.labels}
        text={view.labels_text}
        hasNew={view.new_labels.length > 0}
        open={open}
        setOpen={setPop}
        onToggle={(name) => setValues((v) => toggleLabel(v, name, true, projects, sections, today))}
        onChanged={onChanged}
      />,
    ],
    [
      "Reminders",
      <ReminderPicker
        key="reminders"
        reminders={values.reminders}
        text={view.reminders_text}
        hasDue={view.has_due}
        hasTime={view.has_time}
        allDay={allDayRead ? view.all_day_time : undefined}
        today={today}
        open={open}
        setOpen={setPop}
        onChange={(drafts) => pick({ type: "reminders", drafts })}
      />,
    ],
    [
      "Repeat",
      <Menu
        key="repeat"
        id="repeat"
        title="Repeat"
        icon={<RepeatSmallIcon />}
        text={view.repeat_chip_text}
        items={repeatItems}
        selected={view.repeat_selected}
        open={open}
        setOpen={setPop}
        chipClass={filled["Repeat"] ? "pill-set pill-repeat" : ""}
        onSelect={(value) => pick({ type: "repeat", value })}
        typed={typedRepeat}
      />,
    ],
  ];
  if (view.streak_offered)
    pillEntries.push([
      "Streak",
      <StreakPicker
        key="streak"
        text={streakPillText(view)}
        on={view.shown.streak}
        goal={view.shown.streak_goal}
        open={open}
        setOpen={setPop}
        onPick={(on, goal) => pick({ type: "streak", on, goal })}
        onEnter={() => {
          setPop(null);
          title.current?.focus();
        }}
      />,
    ]);
  const pillTitles = pillEntries.map(([t]) => t);
  // Desktop's pills wrap, so they keep the row's own order.
  const shown = useRef(pillTitles);
  shown.current = touch
    ? holdOrder(
        shown.current,
        rowOrder(pillTitles, fill.current, view.streak_offered ? "Streak" : null),
        open !== null,
      )
    : pillTitles;
  const pillNodes = new Map(pillEntries);
  usePillSlide(pillRow.ref, touch ? shown.current.join("|") : "", prefersReducedMotion);
  const pills: ReactNode = (
    <div ref={pillRow.ref} className="chips" onScroll={pillRow.onScroll}>
      {shown.current.map((t) => pillNodes.get(t))}
    </div>
  );

  const clickAway = (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the popover (the card's layer); this is the click-away.
    // biome-ignore lint/a11y/noStaticElementInteractions: a click-away layer, as in the Dioxus editor.
    <div className="pop-backdrop" onClick={() => setPop(null)} onWheel={() => setPop(null)} />
  );

  const suggestions = useSuggestions({
    values,
    projects,
    sections,
    labels,
    today,
    field: title,
    closed: open !== null || asking !== null,
    onPick: (text) => setValues((v) => withTitle(v, text)),
  });

  // The card itself, which the save prompt stands in for.
  const fields = (
    <>
      <div className="editor-text">
        <HighlightedTitle
          segments={view.segments}
          labels={labels}
          value={values.content}
          // On a phone the long hint would not fit the card's one line.
          placeholder={
            phone
              ? "Try “Call mom 5pm p1 #Home @phone”"
              : "Task name — try “Call mom tomorrow 5pm p1 #Home @phone”"
          }
          onInput={(text) => {
            closeForField();
            setValues((v) => withTitle(v, text));
          }}
          onEnter={submit}
          onUnhighlight={(caret) => {
            closeForField();
            setValues((v) => unhighlightAt(v, projects, sections, today, caret) ?? v);
          }}
          onCaret={suggestions.onCaret}
          onKey={suggestions.onKey}
          inputRef={title}
        />
        {suggestions.list}
        <div className="desc-wrap">
          <div className="desc-mirror" aria-hidden="true">
            {values.description + mirrorEnd(values.description)}
          </div>
          <textarea
            className="desc"
            rows={1}
            placeholder="Description"
            value={values.description}
            onChange={(e) => {
              const description = e.target.value;
              closeForField();
              setValues((v) => ({ ...v, description }));
            }}
            onKeyDown={(e) => {
              // Enter is a new line here; the modifier is the keyboard's way to save.
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
          />
        </div>
      </div>
      {touch ? (
        <div className={cx("editor-actions", pillRow.fadeClass)}>
          {pills}
          <button type="submit" className="btn-save" aria-label={submitText} disabled={!view.can_submit}>
            <ArrowUpIcon />
          </button>
        </div>
      ) : (
        pills
      )}
      {touch ? null : (
        <div className="editor-footer">
          <button type="button" className="btn btn-cancel" onClick={(e) => onCancel(closedBy(e))}>
            Cancel
          </button>
          <button type="submit" className="btn btn-add" disabled={!view.can_submit}>
            {submitText}
          </button>
        </div>
      )}
    </>
  );

  // Its pickers stay above the keyboard, also inside the task view (the sub-task editor).
  const form = (
    <PickerHost.Provider value={false}>
      <form
        ref={cardEl}
        className={cx(
          "editor",
          touch && "on-keyboard",
          touch && !keyboard.up && "keyboard-down",
          touch && (open !== null || suggestions.list !== null) && "picking",
        )}
        style={
          touch
            ? ({
                bottom: keyboard.inset + CARD_GAP,
                "--card-room": `${keyboard.room}px`,
              } as CSSProperties)
            : undefined
        }
        // Pressing anything but a text field keeps the title focused, so the keyboard stays up.
        onMouseDown={touch ? keepFocus : undefined}
        onPointerUp={tapField}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!touch && open !== null ? clickAway : null}
        {asking !== null ? (
          <NewNamesPrompt names={asking.names} onBack={leavePrompt} onSave={saveFromPrompt} />
        ) : (
          fields
        )}
      </form>
    </PickerHost.Provider>
  );
  // On touch it leaves the page: a moving sheet or pane above it would carry a fixed card along.
  if (!touch) return form;
  // The dim layer sits beside the card: inside it, it would dim the card's own
  // color. One element throughout, so a picker closing doesn't restart its fade.
  return createPortal(
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape acts through the card's layer; this is the tap outside. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a dimmed tap-away layer behind the card. */}
      <div
        className={open !== null ? "editor-scrim pop-backdrop" : "editor-scrim"}
        // While the save prompt is up, a tap outside goes back to the card, as Escape does.
        onClick={
          open !== null ? () => setPop(null) : asking !== null ? leavePrompt : () => onCancel("pointer")
        }
        onWheel={open !== null ? () => setPop(null) : undefined}
        onMouseDown={keepFocus}
      />
      {form}
    </>,
    document.body,
  );
}
