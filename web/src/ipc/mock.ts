// In-memory stand-in for the Tauri backend, for `pnpm dev` in a plain
// browser and for tests. Loaded only when `import.meta.env.DEV` (see
// invoke.ts). It does not port domain logic: dispatch sets fields directly,
// and the dated views return fixture ids (recurrence, filters and grouping
// stay in keel-core). Every handler returns a copy, and `resetMock()` (run
// before each test, src/test/setup.ts) starts over from the fixtures.

import { isArranged, samePlace } from "../arrange/place";
import type {
  Action,
  ApplyResult,
  CompletedList,
  Due,
  DueEdit,
  Filter,
  Label,
  OpenRequest,
  PlacedArrangement,
  Postponed,
  Project,
  Section,
  Task,
} from "../bindings";
import { localToday } from "../clock";
import type { CommandName, Handlers } from "./commands";
import * as fx from "./fixtures";

function fresh() {
  return {
    tasks: structuredClone(fx.tasks),
    projects: structuredClone(fx.projects),
    sections: structuredClone(fx.sections),
    labels: structuredClone(fx.labels),
    filters: structuredClone(fx.filters),
    arrangements: [] as PlacedArrangement[],
    reminders: structuredClone(fx.reminders),
    reminderSettings: structuredClone(fx.reminderSettings),
    diag: false,
    pageScrollHeld: false,
    haptics: [] as string[],
    openRequest: null as OpenRequest | null,
    appSettingsOpened: 0,
    linksOpened: [] as string[],
    nextId: 1,
  };
}

let state = fresh();

/** Back to the fixtures (tests call this before each case). */
export function resetMock(): void {
  state = fresh();
}

/** The links opened (`open_link`), for tests. */
export function mockLinksOpened(): string[] {
  return state.linksOpened;
}

/** Whether the page's scroll is held (`hold_page_scroll`), for tests. */
export function mockPageScrollHeld(): boolean {
  return state.pageScrollHeld;
}

let openRequests = 0;

/** What a widget asks Keel to open, for tests; it waits until `open_request_done`. */
export function mockOpenRequest(request: Omit<OpenRequest, "id">): void {
  openRequests += 1;
  state.openRequest = { id: openRequests, ...request };
}

/** The vibrations played (`haptic`), oldest first, for tests. */
export function mockHaptics(): string[] {
  return [...state.haptics];
}

const live = (t: Task) => !t.is_deleted;
const open = (t: Task) => !t.checked && !t.is_deleted;
const byId = (ids: readonly string[]): Task[] => ids.flatMap((id) => state.tasks.filter((t) => t.id === id));
const openById = (ids: readonly string[]): Task[] => byId(ids).filter(open);
const done = (): Task[] => state.tasks.filter((t) => t.checked && live(t));
const completedList = (tasks: Task[]): CompletedList => ({
  tasks,
  ranges: tasks.length > 0 ? ["Week", "All"] : ["Week"],
});

function find<T extends { id: string; is_deleted: boolean }>(rows: T[], id: string): T {
  const row = rows.find((r) => r.id === id && !r.is_deleted);
  if (!row) throw `not found: ${id}`;
  return row;
}

function dueFrom(edit: DueEdit): Due | null {
  if (edit.date == null) return null;
  return {
    date: edit.date,
    timezone: null,
    string: edit.date,
    lang: "en",
    is_recurring: edit.recurrence != null,
    recurrence: edit.recurrence ?? null,
    // A sketch of keel-core's rule: an end only goes with a repeat.
    until: edit.recurrence != null && edit.until ? edit.until : null,
  };
}

/** The task and everything under it. */
function subtree(id: string): Task[] {
  const out = state.tasks.filter((t) => t.id === id);
  for (let i = 0; i < out.length; i++) {
    const parent = out[i]?.id;
    out.push(...state.tasks.filter((t) => t.parent_id === parent));
  }
  return out;
}

function newId(prefix: string): string {
  return `mock-${prefix}-${state.nextId++}`;
}

/** What a new due changed, to undo it with. */
const newDue = (before: Task, after: Task): Postponed => ({
  task_id: before.id,
  to: after.due?.date ?? "",
  due: before.due,
  streak_current: before.streak_current,
  streak_last_period: before.streak_last_period,
  last_completion: before.last_completion ?? null,
});

/** Applies one action; returns the new row's id for creates, and puts in `result` what a delete or a new date changed. */
function apply(a: Action, result: Pick<ApplyResult, "deleted" | "postponed">): string | null {
  const now = new Date().toISOString();
  const { deleted } = result;
  switch (a.type) {
    case "task_add": {
      const id = newId("t");
      state.tasks.push(
        fx.makeTask({
          id,
          content: a.content,
          project_id: a.project_id,
          description: a.description ?? "",
          priority: a.priority ?? "None",
          due: a.due ?? null,
          labels: a.labels ?? [],
          parent_id: a.parent_id ?? null,
          section_id: a.section_id ?? null,
          deadline: a.deadline ?? null,
          added_at: now,
        }),
      );
      return id;
    }
    case "task_update": {
      const t = find(state.tasks, a.id);
      if (a.content != null) t.content = a.content;
      if (a.description != null) t.description = a.description;
      if (a.priority != null) t.priority = a.priority;
      if (a.project_id != null) t.project_id = a.project_id;
      if (a.labels != null) t.labels = a.labels;
      if (a.due != null) {
        const before = structuredClone(t);
        t.due = dueFrom(a.due);
        if (before.due?.is_recurring && t.due?.date !== before.due.date) t.streak_current = 0;
        result.postponed = newDue(before, t);
      }
      if (a.is_collapsed != null) t.is_collapsed = a.is_collapsed;
      if (a.deadline != null) t.deadline = a.deadline === "" ? null : a.deadline;
      return null;
    }
    case "task_move": {
      const t = find(state.tasks, a.id);
      t.project_id = a.project_id;
      t.section_id = a.section_id ?? null;
      return null;
    }
    case "task_set_parent": {
      const t = find(state.tasks, a.id);
      t.parent_id = a.parent_id ?? null;
      if (a.parent_id != null) {
        const parent = find(state.tasks, a.parent_id);
        for (const moved of subtree(t.id)) {
          moved.project_id = parent.project_id;
          moved.section_id = parent.section_id;
        }
      }
      return null;
    }
    case "task_complete": {
      for (const t of subtree(find(state.tasks, a.id).id)) {
        t.checked = true;
        t.completed_at = now;
      }
      return null;
    }
    case "task_uncomplete": {
      const t = find(state.tasks, a.id);
      t.checked = false;
      t.completed_at = null;
      return null;
    }
    case "task_delete": {
      for (const t of subtree(find(state.tasks, a.id).id)) {
        if (t.is_deleted) continue;
        t.is_deleted = true;
        deleted.task_ids.push(t.id);
      }
      for (const r of alive(state.reminders)) {
        if (!deleted.task_ids.includes(r.task_id)) continue;
        r.is_deleted = true;
        deleted.reminder_ids.push(r.id);
      }
      return null;
    }
    case "task_restore": {
      for (const t of state.tasks) if (a.task_ids.includes(t.id)) t.is_deleted = false;
      for (const r of state.reminders) if (a.reminder_ids.includes(r.id)) r.is_deleted = false;
      return null;
    }
    case "task_postpone": {
      const t = find(state.tasks, a.id);
      const before = structuredClone(t);
      // A sketch of keel-core's rule: always tomorrow, at the same time.
      const to = localToday(new Date(Date.now() + 86_400_000)) + (t.due?.date.slice(10) ?? "");
      t.due = t.due === null ? dueFrom({ date: to }) : { ...t.due, date: to };
      if (t.due?.is_recurring) t.streak_current = 0;
      result.postponed = newDue(before, t);
      return null;
    }
    case "task_undo_postpone": {
      const t = find(state.tasks, a.postponed.task_id);
      t.due = a.postponed.due;
      t.streak_current = a.postponed.streak_current;
      return null;
    }
    case "task_set_done_with_subtasks": {
      find(state.tasks, a.id).done_with_subtasks = a.enabled;
      return null;
    }
    case "task_set_streak": {
      const t = find(state.tasks, a.id);
      t.streak_enabled = a.enabled;
      t.streak_goal = a.goal ?? null;
      return null;
    }
    case "project_add": {
      const id = newId("p");
      const base = state.projects[0];
      if (!base) throw "no projects";
      state.projects.push({ ...structuredClone(base), id, name: a.name, is_inbox: false });
      return id;
    }
    case "project_update":
      find(state.projects, a.id).name = a.name;
      return null;
    case "project_delete":
      find(state.projects, a.id).is_deleted = true;
      for (const t of state.tasks) if (t.project_id === a.id) t.is_deleted = true;
      return null;
    case "section_add": {
      const id = newId("s");
      const base = fx.sections[0];
      if (!base) throw "no sections";
      state.sections.push({ ...structuredClone(base), id, project_id: a.project_id, name: a.name });
      return id;
    }
    case "section_update":
      find(state.sections, a.id).name = a.name;
      return null;
    case "section_delete":
      find(state.sections, a.id).is_deleted = true;
      for (const t of state.tasks) if (t.section_id === a.id) t.is_deleted = true;
      return null;
    case "label_add": {
      const id = newId("l");
      state.labels.push({
        id,
        name: a.name,
        color: "grey",
        item_order: 0,
        is_favorite: false,
        is_deleted: false,
      });
      return id;
    }
    case "label_update": {
      const label = find(state.labels, a.id);
      for (const t of state.tasks) t.labels = t.labels.map((n) => (n === label.name ? a.name : n));
      label.name = a.name;
      return null;
    }
    case "view_arrange": {
      state.arrangements = state.arrangements.filter((p) => !samePlace(p.place, a.place));
      if (isArranged(a.arrangement)) {
        state.arrangements.push(structuredClone({ place: a.place, arrangement: a.arrangement }));
      }
      return null;
    }
    case "label_set_color": {
      find(state.labels, a.id).color = a.color;
      return null;
    }
    case "label_delete": {
      const label = find(state.labels, a.id);
      label.is_deleted = true;
      for (const t of state.tasks) t.labels = t.labels.filter((n) => n !== label.name);
      return null;
    }
    case "filter_add": {
      const id = newId("f");
      state.filters.push({
        id,
        name: a.name,
        query: a.query,
        color: "grey",
        item_order: 0,
        is_favorite: false,
        is_deleted: false,
      });
      return id;
    }
    case "filter_update": {
      const f = find(state.filters, a.id);
      if (a.name != null) f.name = a.name;
      if (a.query != null) f.query = a.query;
      return null;
    }
    case "filter_delete":
      find(state.filters, a.id).is_deleted = true;
      return null;
    case "reminder_add": {
      const id = newId("r");
      state.reminders.push({
        id,
        task_id: a.task_id,
        kind: a.minute_offset != null ? "Relative" : "Absolute",
        due: a.at != null ? dueFrom({ date: a.at }) : null,
        minute_offset: a.minute_offset ?? null,
        is_deleted: false,
      });
      return id;
    }
    case "reminder_delete":
      find(state.reminders, a.id).is_deleted = true;
      return null;
  }
}

const alive = <T extends { is_deleted: boolean }>(rows: T[]): T[] => rows.filter((r) => !r.is_deleted);

function checkQuery(query: string): void {
  const problem = fx.badQueries[query];
  if (problem !== undefined) throw problem;
}

const handlers: Handlers = {
  list_projects: async (): Promise<Project[]> => alive(state.projects),
  // Plain id lookup: every open task in the project.
  list_tasks: async ({ project_id }) => state.tasks.filter((t) => t.project_id === project_id && open(t)),
  today_view: async () => openById(fx.viewIds.today),
  all_tasks: async () => state.tasks.filter(live),
  upcoming_view: async () => openById(fx.viewIds.upcoming),
  project_view: async ({ project_id }) => state.tasks.filter((t) => t.project_id === project_id && open(t)),
  list_labels: async (): Promise<Label[]> => alive(state.labels),
  label_view: async ({ name }) => openById(fx.viewIds.label[name] ?? []),
  completed_today: async () => done(),
  // The mock keeps no dates to cut by: every range lists them all, and the menu offers the week and all time.
  completed_in_project: async ({ project_id }) =>
    completedList(done().filter((t) => t.project_id === project_id)),
  completed_with_label: async ({ name }) => completedList(done().filter((t) => t.labels.includes(name))),
  list_sections: async ({ project_id }): Promise<Section[]> =>
    alive(state.sections).filter((s) => s.project_id === project_id),
  list_arrangements: async (): Promise<PlacedArrangement[]> => structuredClone(state.arrangements),
  list_filters: async (): Promise<Filter[]> => alive(state.filters),
  check_filter: async ({ query }) => {
    checkQuery(query);
    return null;
  },
  filter_view: async ({ query }) => {
    checkQuery(query);
    return query.split(",").map((q) => ({ query: q.trim(), tasks: openById(fx.viewIds.filter) }));
  },
  dispatch: async ({ cmd }) => {
    const result: Pick<ApplyResult, "deleted" | "postponed"> = {
      deleted: { task_ids: [], reminder_ids: [] },
      postponed: null,
    };
    const id = apply(cmd.action, result);
    const id_mapping: Record<string, string> = {};
    if (id !== null && cmd.temp_id != null) id_mapping[cmd.temp_id] = id;
    return { id_mapping, auto_completed: [], ...result };
  },
  search: async ({ query, scope }) => {
    const ids = fx.searchResults[query.trim()] ?? {
      open: fx.viewIds.searchOpen,
      completed: fx.viewIds.searchCompleted,
    };
    // Canned results, narrowed to the scope so the preview shows the chip working.
    const inScope = (t: Task) =>
      scope == null ||
      (scope.kind === "project"
        ? t.project_id === scope.id
        : t.labels.some((l) => l.toLowerCase() === scope.name.toLowerCase()));
    return {
      open: openById(ids.open).filter(inScope),
      completed: byId(ids.completed).filter(live).filter(inScope),
    };
  },
  list_reminders: async () => alive(state.reminders),
  import_todoist_csv: async ({ project_name }) => ({
    project_id: "p-import",
    project_name,
    tasks: 0,
    sections: 0,
    labels_created: 0,
    comments: 0,
    kept_as_text: 0,
  }),
  get_reminder_settings: async () => state.reminderSettings,
  set_reminder_settings: async ({ settings }) => {
    state.reminderSettings = settings;
    return null;
  },
  upcoming_reminders: async () => [],
  notification_permission: async () => "granted",
  request_notification_permission: async () => "granted",
  reminders_when_closed: async () => false,
  test_notification: async () => null,
  diag_enabled: async () => state.diag,
  set_diag_enabled: async ({ on }) => {
    state.diag = on;
    return null;
  },
  diag_log: async () => null,
  hold_page_scroll: async ({ on }) => {
    state.pageScrollHeld = on;
    return null;
  },
  open_app_settings: async () => {
    state.appSettingsOpened += 1;
    return null;
  },
  open_link: async ({ url }) => {
    state.linksOpened.push(url);
    return null;
  },
  set_completion_mark: async () => null,
  open_request: async () => state.openRequest,
  open_request_done: async ({ id }) => {
    if (state.openRequest?.id === id) state.openRequest = null;
    return null;
  },
  haptic: async ({ kind }) => {
    state.haptics.push(kind);
    return null;
  },
};

/** Each handler, returning a copy so callers can't change the mock's state. */
function copying(h: Handlers): Handlers {
  const out: Partial<Record<CommandName, unknown>> = {};
  for (const name of Object.keys(h) as CommandName[]) {
    const run = h[name] as (args: unknown) => Promise<unknown>;
    out[name] = async (args: unknown) => structuredClone(await run(args));
  }
  return out as Handlers;
}

export const mockHandlers: Handlers = copying(handlers);
