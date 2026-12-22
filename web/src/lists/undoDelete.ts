// Deleting a task is instant, so what was deleted is kept for a while and the
// message at the bottom (UndoToast.tsx) offers it back. One delete at a time:
// the next one replaces it.
import type { ApplyResult, Deleted, Task } from "../bindings";
import { deleteTask, restoreTasks } from "../ipc/actions";

/** How long the message stays, in ms (it waits while pointed at or focused). */
export const UNDO_MS = 8000;

export type Undoable = {
  /** The deleted task's title. */
  title: string;
  deleted: Deleted;
  /** The last try at bringing it back failed. */
  failed: boolean;
};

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
    set({ title: task.content, deleted: result.deleted, failed: false });
  }
  return result;
}

/** Brings the last deleted task back; when that fails, the message says so and stays to try again. */
export async function undoDelete(): Promise<void> {
  const item = current;
  if (item === null) return;
  set(null);
  try {
    await restoreTasks(item.deleted);
  } catch {
    // A task deleted meanwhile has the message now.
    if (current === null) set({ ...item, failed: true });
  }
}
