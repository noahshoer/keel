# Step 3: VoiceOver names

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | None |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/lists/TaskRow.tsx`, `CompletedRow.tsx` (the `.check` button, `title="Complete task"`)
- `web/src/taskview/SubtaskRow.tsx`, `TaskView.tsx` (sub-task checks, the task view's ••• `MoreMenu.tsx`)
- `web/src/screens/MainPane.tsx`, `ViewMenu.tsx` (the page's •••)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** every check circle is named "Complete task" / "Complete sub-task" through `title` only; the page's ••• and the task view's ••• are both "More".
- **No artifact** (nothing visible changes).
- **Tests:** Vitest with Testing Library queries by role and name (`getByRole("button", { name: "Complete Pack the bag" })`, "Reopen …" when done, "Project options" / "Label options" / "Filter options" / "Task options"); a unit test that no `button` in the rendered app lacks an accessible name.
- **Adversary focus:** very long titles (the label should still be the full title), titles with quotes or emoji, completed rows, sub-task rows in the task view, the add-task row.
- **Phone check:** VoiceOver on, swipe through Today and a task view.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
