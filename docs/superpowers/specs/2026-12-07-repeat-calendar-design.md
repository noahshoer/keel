# Repeat calendar preview (issue #49)

## Why

While choosing a repeat, Noah wants to see when it will land. It's a visual check
at the moment of picking ("every 3 tuesdays", does that hit the days I think?).
It is **not** a history: no completions, no misses, no streak marks.

## What

The Repeat menu (the Repeat pill in the add card and the task view, and the date
card's Repeat step, which shows the same list) gets a small month grid under its
choices. Days the repeat lands on are filled; today is marked as elsewhere.

- It previews the rule being picked: while the "Type a repeat" field reads as a
  repeat, the grid shows that typed rule; otherwise it shows the task's current
  repeat. With neither (no repeat yet, nothing typed), the grid is hidden.
- It is the same scrolling calendar as the date and deadline pickers
  (`CalendarMonths`, months stacked in one scroller), opened on the month of the
  first occurrence. No ‹ / › arrows (Noah, 2026-12-07). Days are not tappable.
- It sizes like the deadline's compact calendar (`.scheduler-compact` days), so it
  fits on the phone with the keyboard up.

## Approaches

- **A. Compact month under the Repeat menu (picked).** Shows the dates right where
  the repeat is chosen, typed ones included. Costs menu height.
- B. Only strengthen the date card's existing dashed rings. Smallest, but you still
  pick a repeat without seeing dates.
- C. A "Preview" row opening a full calendar step. Out of the way, but an extra tap.

## Data rules (keel-core)

Which days are marked comes from `keel-core`, never TypeScript. Today
`calendar::month_view` marks every day `>= today` the rule `contains`, ignoring the
repeat's first date and its end. The preview marks a day only when it is on or after
the first occurrence (the task's date, or the typed reading's `date`), on or before
the end (`until`, when there is one), not before today, and `rule.contains(day)`.
The builder may add `from` / `until` to `month_view` (updating the date card's
callers, so its rings become accurate too) or add a sibling `repeat_month`; either is
fine as long as the date card keeps working. Exposed through `crates/core-wasm`.

## Non-goals

Completion or miss history, streak marks, tapping a day to set the date, changing
how a repeat is stored.

## Left to the builder

Exact styling of a marked day (filled accent circle, in the `--accent` family, with
4.5:1 text contrast in both themes per `contrast.test.ts`), and where the grid sits relative to the typed field (under the list).
