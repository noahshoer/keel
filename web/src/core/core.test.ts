import { beforeAll, describe, expect, it } from "vitest";
import type { PageCards, PageKind, Task } from "../bindings";
import { makeTask } from "../ipc/fixtures";
import { loadCoreForTests } from "../test/wasm";
import {
  allDone,
  arrangementSummary,
  cards,
  chain,
  daySubtitle,
  deadlineUrgent,
  dueBucket,
  dueDateOf,
  dueLabel,
  dueTime,
  fieldLayout,
  importLine,
  labelChoices,
  labelChosen,
  labelGroups,
  pageCards,
  pickSetting,
  progress,
  progressLong,
  reminderLabels,
  reminderMenus,
  sortChoices,
  taskDetail,
  timeLabel,
  upcomingTasks,
  upcomingWhen,
  valuesFromTask,
} from ".";

beforeAll(() => {
  loadCoreForTests();
});

const page = (kind: PageKind, tasks: Task[], today: string) =>
  pageCards(
    { kind, tasks, filter_groups: [], arrangement: null, show_subtasks: false },
    tasks,
    [],
    [],
    [],
    today,
  );
const dayHeadings = (drawn: PageCards) =>
  drawn.groups.map((g) => (g.heading.kind === "day" ? [g.heading.title, g.heading.muted] : null));

describe("keel-core over wasm", () => {
  it("due label matches Rust", () => {
    // Same cases as `due_label` in crates/core/src/views.rs.
    expect(dueLabel("2026-10-30", "2026-10-29")).toBe("Tomorrow");
    expect(dueLabel("2026-10-29", "2026-10-29")).toBe("Today");
    expect(dueLabel("2027-03-04", "2026-10-19")).toBe("4 Mar 2027");
  });

  it("due label rejects a malformed date", () => {
    expect(() => dueLabel("30/10/2026", "2026-10-29")).toThrow(/invalid date "30\/10\/2026"/);
    // Strict: a datetime goes through dueDateOf first.
    expect(() => dueLabel("2026-10-30T17:00:00", "2026-10-29")).toThrow(/invalid date/);
  });

  it("due date and time of a task match Rust", () => {
    // Same cases as due_date_of_reads_date_and_datetime / reads_time_from_due in views.rs.
    const due = (date: string): Task["due"] => ({
      date,
      timezone: null,
      string: "",
      lang: "en",
      is_recurring: false,
    });
    const none = makeTask({ id: "t", project_id: "p", content: "x" });
    expect(dueDateOf(none)).toBeNull();
    expect(dueTime(none)).toBeNull();
    const dateOnly = makeTask({ id: "t", project_id: "p", content: "x", due: due("2026-10-19") });
    expect(dueDateOf(dateOnly)).toBe("2026-10-19");
    expect(dueTime(dateOnly)).toBeNull();
    const timed = makeTask({ id: "t", project_id: "p", content: "x", due: due("2026-10-19T17:30:00") });
    expect(dueDateOf(timed)).toBe("2026-10-19");
    expect(dueTime(timed)).toBe("17:30:00");
    expect(timeLabel("17:30:00")).toBe("5:30 PM");
  });

  it("time label matches Rust", () => {
    expect(timeLabel("17:00")).toBe("5 PM");
    expect(timeLabel("09:05")).toBe("9:05 AM");
    expect(timeLabel("17:30:00")).toBe("5:30 PM");
  });

  it("cards hide sub-tasks under their parent", () => {
    const parent = makeTask({ id: "t-parent", project_id: "p-home", content: "Pack" });
    const child = makeTask({ id: "t-child", project_id: "p-home", content: "Socks", parent_id: "t-parent" });
    const all = [parent, child];
    const out = cards(all, all, "TopLevel", "2026-11-03");
    expect(out).toHaveLength(1);
    expect(out[0]?.head.task.id).toBe("t-parent");
    expect(out[0]?.head.progress).toEqual({ done: 0, total: 1 });
    expect(out[0]?.rows).toEqual([]);
    // Round-trips the task unchanged (wire shape equals the binding).
    expect(out[0]?.head.task).toEqual(parent);
  });

  it("progress counts direct sub-tasks", () => {
    const parent = makeTask({ id: "a", project_id: "p", content: "A" });
    const done = makeTask({ id: "b", project_id: "p", content: "B", parent_id: "a", checked: true });
    const open = makeTask({ id: "c", project_id: "p", content: "C", parent_id: "a" });
    expect(progress("a", [parent, done, open], "2026-11-03")).toEqual({ done: 1, total: 2 });
    expect(progress("b", [parent, done, open], "2026-11-03")).toBeNull();
  });

  // The cases below are the Rust tests' (views.rs date_group_tests,
  // reminders.rs label_tests), with 2026-10-30 (a Friday) as today.
  const dated = (id: string, date: string): Task =>
    makeTask({
      id,
      project_id: "p",
      content: id,
      due: { date, timezone: null, string: "", lang: "en", is_recurring: false },
    });

  it("due bucket matches Rust", () => {
    expect(dueBucket("2026-10-29", "2026-10-30")).toBe("Overdue");
    expect(dueBucket("2026-10-30", "2026-10-30")).toBe("Today");
    expect(dueBucket("2026-10-31", "2026-10-30")).toBe("Tomorrow");
    expect(dueBucket("2026-11-02", "2026-10-30")).toBe("ThisWeek");
    expect(dueBucket("2026-11-20", "2026-10-30")).toBe("Later");
  });

  it("all done needs at least one sub-task, all checked", () => {
    expect(allDone({ done: 2, total: 2 })).toBe(true);
    expect(allDone({ done: 1, total: 2 })).toBe(false);
    expect(allDone({ done: 0, total: 0 })).toBe(false);
  });

  it("today splits overdue only when there is some (pageCards' day groups)", () => {
    const days = (tasks: Task[]) => dayHeadings(page({ kind: "today" }, tasks, "2026-10-30"));
    expect(days([dated("Laundry", "2026-10-30")])).toEqual([[null, ""]]);
    expect(days([dated("Laundry", "2026-10-30"), dated("Taxes", "2026-10-28")])).toEqual([
      ["Overdue", ""],
      ["Today", "30 Oct · Friday"],
    ]);
  });

  it("upcoming labels today and tomorrow", () => {
    const tasks = [dated("A", "2026-10-30"), dated("B", "2026-10-31"), dated("C", "2026-11-01")];
    expect(dayHeadings(page({ kind: "upcoming" }, tasks, "2026-10-30"))).toEqual([
      ["30 Oct", "Today · Friday"],
      ["31 Oct", "Tomorrow · Saturday"],
      ["1 Nov", "Sunday"],
    ]);
  });

  it("upcoming tasks put overdue first and drop today's from the Today query", () => {
    const now = dated("Now", "2026-10-30");
    const out = upcomingTasks(
      [now, dated("Late", "2026-10-29")],
      [now, dated("Soon", "2026-11-02")],
      "2026-10-30",
    );
    expect(out.map((t) => t.id)).toEqual(["Late", "Now", "Soon"]);
  });

  it("a deadline is urgent on the day and after", () => {
    expect(deadlineUrgent("2026-10-30", "2026-10-30")).toBe(true);
    expect(deadlineUrgent("2026-10-29", "2026-10-30")).toBe(true);
    expect(deadlineUrgent("2026-10-31", "2026-10-30")).toBe(false);
  });

  it("reminder labels match Rust, and read the task's time", () => {
    const base = { id: "r", task_id: "t", is_deleted: false };
    const day = (date: string) => ({ date, timezone: null, string: date, lang: "en", is_recurring: false });
    const timed = makeTask({ id: "t", project_id: "p", content: "Timed", due: day("2026-10-30T17:00:00") });
    const untimed = makeTask({ id: "t", project_id: "p", content: "Untimed", due: day("2026-10-30") });
    const rel = (m: number) => ({ ...base, kind: "Relative" as const, due: null, minute_offset: m });
    expect(reminderLabels([rel(30), rel(0)], timed, "2026-10-30")).toEqual([
      "30 min before",
      "At time of task",
    ]);
    expect(reminderLabels([rel(0)], untimed, "2026-10-30")).toEqual(["On the day"]);
    const at = "2026-11-03T09:00:00";
    expect(
      reminderLabels([{ ...base, kind: "Absolute", due: day(at), minute_offset: null }], timed, "2026-10-30"),
    ).toEqual(["Tuesday 9 AM"]);
  });

  it("the day subtitle comes from Rust", () => {
    expect(daySubtitle("2026-10-30")).toBe("Friday 30 Oct");
    expect(daySubtitle("2026-11-01")).toBe("Sunday 1 Nov");
  });

  it("field layout splits set fields from pills", () => {
    const t = makeTask({
      id: "t",
      project_id: "p-inbox",
      content: "A",
      description: "Notes",
      priority: "P2",
      labels: ["errand"],
      due: {
        date: "2026-10-30",
        string: "today",
        is_recurring: false,
        recurrence: null,
        lang: "en",
        timezone: null,
      },
    });
    const out = fieldLayout(valuesFromTask(t), false, "p-inbox");
    expect(out.fields).toEqual(["Description", "Date", "Priority", "Labels"]);
    expect(out.missing.map((m) => m.label)).toEqual(["+ Repeat", "+ Reminders", "+ Deadline", "+ Project"]);
  });

  it("task detail hides checked sub-tasks unless asked", () => {
    const parent = makeTask({ id: "p", project_id: "p-home", content: "Pack" });
    const a = makeTask({ id: "a", project_id: "p-home", content: "A", parent_id: "p" });
    const b = makeTask({
      id: "b",
      project_id: "p-home",
      content: "B",
      parent_id: "p",
      checked: true,
      child_order: 1,
    });
    const all = [parent, a, b];
    const hidden = taskDetail("a", all, false, "2026-11-03");
    expect(hidden?.parent?.id).toBe("p");
    expect(taskDetail("p", all, false, "2026-11-03")?.visible).toHaveLength(1);
    expect(taskDetail("p", all, true, "2026-11-03")?.visible).toHaveLength(2);
    expect(taskDetail("nope", all, false, "2026-11-03")).toBeNull();
  });

  it("chain runs from the top parent down", () => {
    const p = makeTask({ id: "P", project_id: "x", content: "P" });
    const c = makeTask({ id: "C", project_id: "x", content: "C", parent_id: "P" });
    const g = makeTask({ id: "G", project_id: "x", content: "G", parent_id: "C" });
    expect(chain("G", [p, c, g])).toEqual(["P", "C", "G"]);
  });

  it("progress long reads 2 of 5", () => {
    expect(progressLong({ done: 2, total: 5 })).toBe("2 of 5");
  });
});

describe("settings", () => {
  const settings = { enabled: true, offset_minutes: 0, all_day_time: "09:00:00", daily_summary: null };

  it("reminder menus select a stored time with seconds", () => {
    const m = reminderMenus(settings);
    expect(m.all_day.selected).toBe("09:00");
    expect(m.all_day.text).toBe("9 AM");
    expect(m.summary.selected).toBe("off");
    expect(m.offset.items.map((i) => i.label)[1]).toBe("5 minutes before");
  });

  it("a pick changes one setting", () => {
    const next = pickSetting(settings, "Summary", "07:30");
    expect(next.daily_summary).toBe("07:30:00");
    expect(next.all_day_time).toBe("09:00:00");
    expect(pickSetting(settings, "Offset", "15").offset_minutes).toBe(15);
  });

  it("upcoming times read from today", () => {
    expect(upcomingWhen("2026-10-30T17:00:00", "2026-10-30")).toBe("Today 5 PM");
    expect(upcomingWhen("2026-10-31T09:30:00", "2026-10-30")).toBe("Tomorrow 9:30 AM");
  });

  it("an import line counts what was created", () => {
    const line = importLine({
      project_id: "p",
      project_name: "Travel",
      tasks: 2,
      sections: 1,
      labels_created: 0,
      comments: 0,
      kept_as_text: 0,
    });
    expect(line).toBe("Travel: 2 tasks, 1 section");
  });
});

describe("labelChoices", () => {
  it("finds labels and marks the chosen ones", () => {
    const label = {
      id: "l",
      name: "Home",
      color: "red",
      item_order: 0,
      is_favorite: false,
      is_deleted: false,
    };
    const other = { ...label, id: "m", name: "Work" };
    expect(labelChoices([label, other], ["home"], "o").map((c) => [c.label.name, c.on])).toEqual([
      ["Home", true],
      ["Work", false],
    ]);
    expect(labelChoices([label, other], ["home"], "wo").map((c) => c.label.name)).toEqual(["Work"]);
    expect(labelChosen(["home"], "HOME")).toBe(true);
  });
});

describe("labelGroups", () => {
  it("groups a task's labels by color, unknown names as the default", () => {
    const label = { id: "l", name: "a", color: "red", item_order: 0, is_favorite: false, is_deleted: false };
    expect(labelGroups(["zzz", "A"], [label])).toEqual([
      { color: "charcoal", names: ["zzz"] },
      { color: "red", names: ["A"] },
    ]);
  });
});

describe("arrange", () => {
  it("a page headed by priority orders its cards under the headings", () => {
    const task = (id: string, priority: Task["priority"]) =>
      makeTask({ id, project_id: "p", content: id, priority });
    const drawn = pageCards(
      {
        kind: { kind: "label" },
        tasks: [task("low", "P3"), task("high", "P1"), task("mid", "P2")],
        filter_groups: [],
        arrangement: { filter: "", groups: ["priority"], order: [] },
        show_subtasks: false,
      },
      [],
      [],
      [],
      [],
      "2026-10-29",
    );
    expect(drawn.groups.flatMap((g) => g.cards.map((c) => c.head.task.content))).toEqual([
      "high",
      "mid",
      "low",
    ]);
    expect(drawn.shown).toBe(3);
  });

  it("summarises an arrangement and lists the six sort fields", () => {
    expect(arrangementSummary({ filter: "", groups: [], order: [] })).toBe("");
    expect(arrangementSummary({ filter: "", groups: ["priority"], order: [] })).toContain("Priority");
    expect(sortChoices()).toHaveLength(6);
  });
});
