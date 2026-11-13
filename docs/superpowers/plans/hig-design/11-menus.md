# Step 11: One menu style

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none (do before 15) |
| Severity | 🟡 Moderate |
| Decision for Noah | Dimmed backdrop everywhere, or only for long-press |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/shell/ActionPopup.tsx`, `RowMenu.tsx`, `placeRowMenu.ts` (sidebar long-press menu)
- `web/src/screens/ViewMenu.tsx` (page •••)
- `web/src/taskview/MoreMenu.tsx` (task •••, "Done with sub-tasks")
- `web/src/lists/TaskMenu.tsx` (task long-press menu)
- `web/src/editor/Scheduler.tsx` (date menu with colored labels)
- `scripts/sim-checks/sidebar-long-press.js`, `delete-confirm-targets.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** three menu styles (sidebar long-press, page •••, task •••) plus a date menu with colored labels; "Done with sub-tasks" shows no state.
- **Artifact:** the four menus redrawn in one style, with the toggle's checkmark and the destructive item last, in two variants: dimmed backdrop everywhere, or only for long-press.
- **Plan outline:** one menu component (likely `ActionPopup` grown to cover the others) with item kinds: action, toggle (checkmark), destructive; color only on icons.
- **Tests:** Vitest for item kinds and order (destructive last), the toggle's `aria-checked` (`menuitemcheckbox`), and focus moving into the menu; `sidebar-long-press.js` and `delete-confirm-targets.js` still pass.
- **Adversary focus:** a menu near the bottom edge (opens above, `placeRowMenu.ts`); menus inside the task view sheet; desktop right-click; keyboard arrows on desktop.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
