# Step 9: Sidebar forms and confirmations

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | Theme button: move to Settings → Appearance, or label it |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/shell/Sidebar.tsx` (add forms for project, label, filter; the theme button)
- `web/src/shell/clickOutside.ts`, `drawerKeyboard.ts`, `focus.ts`
- `web/src/shell/RowMenu.tsx`, `ActionPopup.tsx`, `listActions.ts` (rename, delete confirm)
- `scripts/sim-checks/sidebar-form.js`, `sidebar-rename-save.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the new-project field has no Add or Cancel and says "then Enter"; the new-filter form has both; rename drops the row's icon; the delete question doesn't say how many tasks go or that it can't be undone; the drawer's theme button is an unlabeled monitor icon.
- **Artifact:** before / after for the project, label and filter forms, rename, and the delete question.
- **Tests:** Vitest that the three add forms render the same buttons and keyboard behavior (Return saves, Escape and a tap outside discard, as `clickOutside.ts` does now); the delete text's task count comes from data the sidebar already has (if it needs a count it doesn't have, that goes in `keel-core`); `sidebar-form.js` and `sidebar-rename-save.js` updated.
- **Adversary focus:** the keyboard over the form in the drawer (`drawerKeyboard.ts`); a duplicate name; an empty name; deleting a project with sub-projects or sections.
- **Decision folded in:** the theme button moves to Settings → Appearance or gains a label; the artifact shows both.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
