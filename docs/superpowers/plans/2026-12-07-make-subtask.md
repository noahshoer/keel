# Make an existing task a sub-task (issue #40)

## What

A task, with everything under it, can go under another task, move from one
parent to another, or go back to the top level.

## Decisions (Noah)

- Its own menu item, **Make sub-task of…**, in the long-press / right-click
  menu and the task view's ••• menu. It opens a searchable list of tasks.
- A sub-task's list starts with **No parent**, which returns it to the top level.

## Decisions (mine)

- New action `task_set_parent { id, parent_id }`. `TaskMove` keeps its shape.
- Under a new parent, the task and its sub-tree take the parent's project and
  section, as a project move does. Going to the top level keeps both.
- The command refuses a missing or deleted task or parent, and a parent that
  is the task itself or below it. Nesting depth stays unlimited.
- Every field stays: a sub-task supports all of them, so only project and
  section change. Each row of the list says where that task is.
- Moving the last open sub-task away doesn't complete the old parent: only
  `TaskComplete` does that, as with deleting a sub-task.

## Steps

1. `keel-core`: the action, with tests in `crates/storage/tests/reparent.rs`.
2. `keel-core`: `task_view::parent_choices` (who is offered, and matching), with
   tests; export it as `parentChoices` through `core-wasm`.
3. `web`: the picker, both menus, the mock backend, bindings.
4. `pnpm check`, `cargo test`, clippy, fmt, and the browser preview.
