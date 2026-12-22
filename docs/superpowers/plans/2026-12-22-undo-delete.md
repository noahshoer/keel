# Undo for deleted tasks

From the design audit: deleting a task is instant and took its sub-tasks and streak with it, with no way back.

**Decision:** an Undo message rather than a confirmation question, so deleting stays one tap.

- [x] `keel-core`: `TaskDelete` reports what it removed in `ApplyResult.deleted` (task and reminder ids, without anything already deleted). New `Action::TaskRestore { task_ids, reminder_ids }` clears those rows' deleted flag. Deletes were already soft, so titles, dates, streaks and completion history come back untouched.
- [x] A task whose project, section or parent was deleted before Undo comes back in the Inbox, outside a section, or at the top level. A sub-task follows a parent that moved.
- [x] `keel-storage`: `get_reminder`, deleted or not.
- [x] UI: `deleteWithUndo` for every task delete (row, completed row, sub-task row, long-press menus, task view), and `UndoToast` in `App`: 8 s, waiting while pointed at or focused; a later delete replaces it.

Not covered: deleting a project, label, filter or section, which asks first.
