# Repeat calendar preview (issue #49)

## Why

While choosing a repeat, Noah wants to see when it will land. It's a visual check
at the moment of picking ("every 3 tuesdays", does that hit the days I think?).
It is **not** a history: no completions, no misses, no streak marks.

## What

Revised 2026-12-07 after trying the first build on the phone: a calendar under
the choices sat below the fold, since with the keyboard up the menu gets about
340pt. Noah picked layout D with C's step from the comparison canvas
(https://claude.ai/artifact/6Ads1drH2tMj7B3DAnQba7).

The Repeat menu (the Repeat pill in the add card and the task view, and the date
card's Repeat step, which shows the same list) has, right under the "Type a
repeat" field and above the choices:

- **The next days**: a strip of the next four days the repeat lands on ("Tue 8
  Dec"), scrolling sideways when they don't fit, or "No days left" once it has
  ended. A day far off in another year adds its year.
- **A calendar button** that swaps the field and the choices for the month: a
  "‹ Every 3 weeks on Tue" row (Back) over the same scrolling calendar as the date
  and deadline pickers (`CalendarMonths`), only drawn, the repeat's days filled,
  opened on its first coming month. Back brings the field and choices back with
  the typed text kept. In the date card the step hides "Back to date".

Both show the typed repeat while the field reads as one, else the task's own.
Before there's either, both still show (Noah, 2026-12-07): the strip says "No
repeat yet" and the calendar is the plain month, its Back reading the same.

## Approaches

- A. Compact month under the Repeat menu (first build). Below the fold on the phone.
- **D + C. Next days under the field, the month one tap away (picked).** Always in
  view, one line tall; the month is a step like the date card's Repeat step.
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
