# Step 15: Top bar

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | steps 11 and 14 |
| Severity | 🟡 Moderate |
| Decision for Noah | One View options pull-down, or merge into ••• |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/screens/MainPane.tsx` (the header, `.view-head`)
- `web/src/arrange/ArrangeBar.tsx` (Filter, Sort icons, the sub-heading chip)
- `web/src/screens/ViewMenu.tsx` (page •••)
- `scripts/sim-checks/arrange-today.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** a project page's top bar has six controls. HIG: Toolbars and navigation bars, keep items few and distinct.
- **Artifact:** the header with one "View options" pull-down (Filter, Sort, Show completed) next to •••, and the option of merging both into •••. The active filter or sort stays as the sub-heading.
- **Tests:** `ArrangeBar` / `ViewMenu` Vitest for the menu's items and that each opens the same sheet as today; `arrange-today.js` updated to go through the menu.
- **Adversary focus:** pages without ••• (Today, Inbox); an active filter on a page and how that shows once the icon is gone; VoiceOver names.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
