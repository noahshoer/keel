# Step 8: Counts that match the page

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | What a page count counts |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `keel_core::views` (`cards`, `CardMode`, `is_done`) and wherever the sidebar counts come from (`AppService` views / the `Sidebar` data)
- `web/src/shell/Sidebar.tsx` (shows the counts; must not compute them)
- `web/src/lists/showSubtasks.ts` (the per-device setting)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** the drawer says Today 3, the page shows 2 cards (a sub-task folded into its parent's count).
- **Decision:** count cards shown on the page, or count every task due (and show sub-tasks in the page's count too).
- **No artifact.** Data rule: the count moves to or is fixed in `keel-core` (`views`), with Rust tests for a parent and a sub-task both due today, under both `CardMode`s (sub-tasks shown or hidden).
- **Adversary focus:** "Show sub-tasks in lists" on and off; a sub-task due today under a parent due tomorrow; repeating sub-tasks done until their next date.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
