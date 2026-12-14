# Limit project pages' completed list to the last week (issue #47)

## What

"Show completed" on a project page (the Inbox too) listed every task ever
completed there. It now lists only what was completed in the last week,
newest first.

## Decisions (Noah)

- Project pages show what was completed in the last week.
- Today keeps its own rule from #44: what was completed today, whatever its
  due date (`views::completed_on`).

## Decisions (mine)

- The window is a `keel-core` rule, `views::in_completed_week`, on the
  person's calendar days (a completion's local day), with tests.
- Label pages keep their whole list for now; the issue is about project pages.
- No "Show older" control yet; if older entries are wanted, it comes later.
- The empty text on a project page says nothing was completed in the last week,
  so an empty list doesn't read as "never completed anything".

## Steps

1. `keel-core`: `in_completed_week(completed_day, today)`, with tests.
2. `keel-service`: `completed_in_project_at(project_id, today)` keeps only
   tasks inside the window; tests in `crates/service/tests/completed.rs`.
3. UI: the empty text on project pages.
4. `cargo test`, clippy, fmt, `pnpm check`.
