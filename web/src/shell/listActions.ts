// What editing and deleting a project, label or filter does, from its sidebar
// row or its page: the change itself, and keeping the open view in step with it.
import type { View } from "../app/view";
import type { DeleteQuestion, DeleteTarget, Filter, Id, Label, Project, Section, Task } from "../bindings";
import { deleteQuestion, existingLabel, labelNameProblem } from "../core";
import {
  deleteFilter,
  deleteLabel,
  deleteProject,
  renameLabel,
  renameProject,
  updateFilter,
} from "../ipc/actions";

export type ListContext = {
  view: View;
  setView: (v: View) => void;
  /** The open view under its new name: the same page, so it doesn't fade in again. */
  renameView: (v: View) => void;
  /** Shows a new name everywhere until the reload brings it, or `change` fails. */
  holdName: (id: Id, name: string, change: Promise<unknown>) => void;
  /** Reloads once the change lands, whether or not it worked. */
  settle: (p: Promise<unknown>) => Promise<unknown>;
  /** Every task and section, for what Delete says goes with it. */
  all: Task[];
  sections: Section[];
  /** Every label: a rename onto another's name becomes that label. */
  labels: Label[];
};

/** What Delete asks, built only once it's asked (a wasm call over every task). */
export type Ask = () => DeleteQuestion;

const ask =
  (target: DeleteTarget, { all, sections }: Pick<ListContext, "all" | "sections">): Ask =>
  () =>
    deleteQuestion(target, all, sections);

/** What deleting a section asks: its tasks go with it. */
export const sectionQuestion = (s: Section, context: Pick<ListContext, "all" | "sections">): Ask =>
  ask({ kind: "section", id: s.id, name: s.name }, context);

type NameActions = { warning: Ask; rename: (name: string) => void; remove: () => void };
type FilterActions = {
  warning: Ask;
  save: (name: string, query: string) => void;
  remove: () => void;
};

export function projectActions(p: Project, context: ListContext): NameActions {
  const { view, setView, renameView, holdName, settle } = context;
  const open = view.kind === "project" && view.id === p.id;
  return {
    warning: ask({ kind: "project", id: p.id, name: p.name }, context),
    rename: (name) => {
      const change = renameProject(p.id, name);
      holdName(p.id, name, change);
      void settle(change);
      // Keep the open view's title in sync with the new name.
      if (open) renameView({ kind: "project", id: p.id, name });
    },
    remove: () => {
      void settle(deleteProject(p.id));
      if (open) setView({ kind: "inbox" });
    },
  };
}

export function labelActions(l: Label, context: ListContext): NameActions {
  const { view, setView, renameView, holdName, settle } = context;
  const open = view.kind === "label" && view.name.toLowerCase() === l.name.toLowerCase();
  return {
    warning: ask({ kind: "label", name: l.name }, context),
    rename: (typed) => {
      // LabelUpdate merges into a label that has the name already, keeping its spelling.
      const name = existingLabel(context.labels, typed, l.id) ?? typed;
      const change = renameLabel(l.id, name);
      holdName(l.id, name, change);
      void settle(change);
      if (open) renameView({ kind: "label", name });
    },
    remove: () => {
      void settle(deleteLabel(l.id));
      if (open) setView({ kind: "inbox" });
    },
  };
}

export function filterActions(f: Filter, context: ListContext): FilterActions {
  const { view, setView, renameView, holdName, settle } = context;
  const open = view.kind === "filter" && view.id === f.id;
  return {
    warning: ask({ kind: "filter", name: f.name }, context),
    save: (name, query) => {
      const change = updateFilter(f.id, name, query);
      holdName(f.id, name, change);
      void settle(change);
      // Keep the open view in sync with the edited filter.
      if (open) renameView({ kind: "filter", id: f.id, name, query });
    },
    remove: () => {
      void settle(deleteFilter(f.id));
      if (open) setView({ kind: "inbox" });
    },
  };
}

export type PageEditing =
  | {
      kind: "name";
      name: string;
      rename: (name: string) => void;
      /** Why a typed name can't be saved. */
      problem?: (name: string) => string | null;
    }
  | { kind: "filter"; filter: Filter; save: (name: string, query: string) => void };

type PageActions = {
  warning: Ask;
  remove: () => void;
  editing: PageEditing;
  /** What VoiceOver calls the page's •••: "Project options" and so on. */
  menuName: string;
};

/** What a view's page offers: only a project, label or filter has actions. */
export function pageActions(
  lists: { projects: Project[]; labels: Label[]; filters: Filter[] },
  context: ListContext,
): PageActions | null {
  const { view } = context;
  if (view.kind === "project") {
    const project = lists.projects.find((p) => p.id === view.id);
    if (!project) return null;
    const { warning, rename, remove } = projectActions(project, context);
    return {
      warning,
      remove,
      editing: { kind: "name", name: project.name, rename },
      menuName: "Project options",
    };
  }
  if (view.kind === "label") {
    const label = lists.labels.find((l) => l.name.toLowerCase() === view.name.toLowerCase());
    if (!label) return null;
    const { warning, rename, remove } = labelActions(label, context);
    return {
      warning,
      remove,
      editing: {
        kind: "name",
        name: label.name,
        rename,
        // A name another label has merges into it, spaces or not.
        problem: (n) => (existingLabel(lists.labels, n, label.id) === null ? labelNameProblem(n) : null),
      },
      menuName: "Label options",
    };
  }
  if (view.kind === "filter") {
    const filter = lists.filters.find((f) => f.id === view.id);
    if (!filter) return null;
    const { warning, save, remove } = filterActions(filter, context);
    return { warning, remove, editing: { kind: "filter", filter, save }, menuName: "Filter options" };
  }
  return null;
}
