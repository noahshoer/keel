# Load older entries in a page's completed list (issue #53)

## What

#47 limited a project page's "Show completed" list to the last week. A menu
on the Completed heading now picks how far back it reaches: past week, past
month, past 3 months or all time.

## Decisions (Noah)

- Of four mocked-up options (a "Show older" button, week groups, loading as
  you scroll, a range menu), the range menu.

## Decisions (mine)

- The ranges are `keel-core`'s `views::CompletedRange` (`Week`, `Month`,
  `ThreeMonths`, `All`) with `contains(completed_day, today)`. Week is
  `in_completed_week`; a month reaches back to the day after the same date
  a month ago (19 Dec → 20 Nov), with chrono's month arithmetic for short
  months.
- The menu offers only ranges that show more than the one before
  (`views::completed_ranges`); with nothing older than a week it offers just
  the week and the page shows no menu, so the control is hidden when there's
  nothing older.
- Label pages get the same window and menu (they listed everything before).
  Today keeps its own rule (what was completed today) and has no menu.
- `completed_in_project` and `completed_with_label` take a `range` (the week
  when left out) and return a `CompletedList { tasks, ranges }`.
- The choice isn't saved: each page opens on the past week, so a long history
  stays out of the way by default. Moving to another page resets it.

## Steps

1. `keel-core`: `CompletedRange`, `completed_ranges`, `CompletedList`, tests.
2. `keel-service`: the two calls take a range; tests in
   `crates/service/tests/completed.rs`.
3. Commands and bindings.
4. UI: `web/src/lists/CompletedRangeMenu.tsx` on the Completed heading,
   copy in `completedRange.ts`, range state in `App`.
5. `cargo test`, clippy, fmt, `pnpm check`, bindings.
