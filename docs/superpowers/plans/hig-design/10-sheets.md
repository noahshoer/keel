# Step 10: One sheet anatomy

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none (do before 12 and 15) |
| Severity | 🟡 Moderate |
| Decision for Noah | Done trailing, or × leading like the task view |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/arrange/FilterSheet.tsx`, `SortSheet.tsx`, `ArrangePanel.tsx`
- `web/src/taskview/TaskSheet.tsx` (the sheet to match)
- `web/src/gestures/sheet-rules.ts`, `sheet.ts`, `pan.ts` (drag rules, `--kb`, `--vv-h`)
- `web/src/editor/popover.ts`, `pop.ts` (`placePopover`, picker placement); `ReminderPicker.tsx`, `Scheduler.tsx`
- `.arrange-sheet` in `app.css`; `scripts/sim-checks/arrange-today.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the filter and sort sheets have no grabber, no Done and no scrim, while the task view's sheet has a grabber, scrim and swipe-down; pickers run to the bottom edge and only close on a tap outside; the Reminders picker covers the sheet's title.
- **Artifact:** one sheet anatomy (grabber, title row with Done or ×, scrim, detents) applied to the filter sheet, the sort panel and a picker, in two variants: Done on the trailing side, or × leading like the task view.
- **Plan outline:** a shared `Sheet` component and its rules module (reusing `sheet-rules.ts` for the drag), adopted by `FilterSheet` and `SortSheet`; pickers keep inside `env(safe-area-inset-bottom)`; Escape closes the open picker or sheet on desktop.
- **Tests:** Vitest for the sheet's close paths (Done, scrim, Escape, swipe past the threshold via the existing `panCommits` rules); `arrange-today.js` closes the sheet by swiping.
- **Adversary focus:** the keyboard up under the filter sheet (`--kb`, `--vv-h`); a sheet opened while the drawer is closing; Reduce Motion; the desktop popover form of the sort panel, which must stay a popover.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
