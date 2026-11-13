# Step 13: Calendar and reminder details

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Week start; what relative reminders mean without a time |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/editor/Scheduler.tsx` (calendar, `.cal-day`, `.scheduler-compact`)
- `keel_core::calendar` (month grid, first weekday)
- `web/src/editor/ReminderPicker.tsx`; `keel_core::reminders`, `keel_core::editor`
- `scripts/sim-checks/calendar-scroll.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the calendar shows past days at full strength and starts weeks on Sunday while dates read day-month; relative reminders ("10 min before") are offered on a task with no time.
- **Decisions:** week start from the locale or a setting; what a relative reminder means on an untimed task (the default reminder time, or hide those options).
- **Artifact:** the calendar with past days dimmed and Monday first; the reminders picker for an untimed task under each option.
- **Data rules (Rust tests):** first weekday (`keel_core::calendar`); which reminder options apply to a task (`keel_core::reminders` or `editor`).
- **Adversary focus:** the month view when today is the 1st or the last day; the deadline's compact calendar (`.scheduler-compact`); a task whose time is removed after it got a relative reminder.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
