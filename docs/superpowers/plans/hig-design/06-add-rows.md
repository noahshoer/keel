# Step 6: "Add …" rows

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Which unified style |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/lists/CardList.tsx` / `MainPane.tsx` ("Add task" row, `.add-task-row`)
- `web/src/screens/SectionBlock.tsx` ("Add section", `.add-section-row`)
- `web/src/taskview/SubtaskCard.tsx` ("Add sub-task", `.tv-add-sub`)
- `web/src/styles/app.css` (`.add-task-row`, `.add-section-row`, `.tv-add-sub`)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** "Add task" is grey with a dotted circle, "Add section" green with a dotted circle, "Add sub-task" green with a plain +.
- **Artifact:** the three rows in 2–3 unified styles, in a list, in a project and in the task view.
- **Tests:** a Vitest that the three rows render the same component and classes; `sidebar-align.js`-style scenario screenshot of each.
- **Adversary focus:** keyboard focus order; the rows inside an arranged (filtered) page; dark mode contrast.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
