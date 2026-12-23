// Deleting or postponing a task is instant, so what it changed is kept for a
// while and the message at the bottom (UndoToast.tsx) offers it back. One at a
// time: the next one replaces it.
import type { ApplyResult, Deleted, Postponed, Task } from "../bindings";
import { deleteTask, postponeTask, restoreTasks, undoPostpone } from "../ipc/actions";

/** How long the message stays, in ms (it waits while pointed at or focused). */
export const UNDO_MS = 8000;

export type Undoable = {
  /** The task's title. */
  title: string;
  /** The last try at undoing it failed. */
  failed: boolean;
} & ({ kind: "deleted"; deleted: Deleted } | { kind: "postponed"; postponed: Postponed });

let current: Undoable | null = null;
const listeners = new Set<() => void>();

function set(next: Undoable | null): void {
  current = next;
  for (const l of listeners) l();
}

export const undoable = (): Undoable | null => current;

export function onUndoable(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const dismissUndo = (): void => set(null);

/** Deletes a task and its sub-tasks, and offers to undo it. */
export async function deleteWithUndo(task: Pick<Task, "id" | "content">): Promise<ApplyResult> {
  const result = await deleteTask(task.id);
  if (result.deleted.task_ids.length > 0) {
    set({ kind: "deleted", title: task.content, deleted: result.deleted, failed: false });
  }
  return result;
}

/** Moves a task's date on a day, and offers to undo it. */
export async function postponeWithUndo(task: Pick<Task, "id" | "content">): Promise<ApplyResult> {
  const result = await postponeTask(task.id);
  if (result.postponed !== null) {
    set({ kind: "postponed", title: task.content, postponed: result.postponed, failed: false });
  }
  return result;
}

/** Undoes the last delete or postpone; when that fails, the message says so and stays to try again. */
export async function undoLast(): Promise<void> {
  const item = current;
  if (item === null) return;
  set(null);
  try {
    if (item.kind === "deleted") await restoreTasks(item.deleted);
    else await undoPostpone(item.postponed);
  } catch {
    // A task deleted or postponed meanwhile has the message now.
    if (current === null) set({ ...item, failed: true });
  }
}
