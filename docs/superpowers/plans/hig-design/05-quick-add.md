# Step 5: Quick add: date pill and colors

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | Scroll rule, and date / priority colors |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/editor/TaskEditor.tsx` (`useRevealFilled`), `pillFade.ts`
- `web/src/editor/labelColors.ts` and the `--due-*`, `--p*` tokens in `app.css`
- `keel_core::editor` (`editorView`, `EditorView.shown`) for which pills show
- `scripts/sim-checks/quick-add.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** after typing, the pill row scrolls to the last filled pill and the date pill leaves view; `tomorrow`, `5pm` and `p2` share one amber. Highlights share their pill's color on purpose (issue #13), so the fix is in the palette and the scroll, not in that rule.
- **Artifact:** the add card after `Call mom tomorrow 5pm p2 #Home`, with 2–3 options: filled pills first; scroll only to a pill that is off-screen and keep the date in view; and palette options where the date's tomorrow color and P2 differ.
- **Tests:** `useRevealFilled` unit tests for the chosen scroll rule; `contrast.test.ts` for any new color; `quick-add.js` scenario screenshots.
- **Adversary focus:** every pill filled at once; a long project name; changing the date after a priority; the description field focused.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
