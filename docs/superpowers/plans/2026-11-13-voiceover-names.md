# VoiceOver Names Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** VoiceOver names every check circle by its task ("Complete Pack the bag" / "Reopen Pack the bag") and every ••• by whose options it opens ("Project options", "Label options", "Filter options", "Task options"). Nothing on screen moves.

**Architecture:** One small screen module, `web/src/lists/checkName.ts`, turns a title and a done flag into the circle's name. Every circle (list row, completed row, task view title, sub-task row) puts it in `aria-label` and the same words in `title`, so VoiceOver doesn't read a different tooltip as a hint. The page's ••• takes its name from `pageActions` (which already knows the page kind); the task view's ••• is "Task options". `ViewMenu` loses its "More" default, so every caller names its button.

**Tech Stack:** React + TypeScript, Vitest + Testing Library (`web/src`).

**Spec:** `docs/superpowers/plans/hig-design/03-voiceover-names.md` (step file; approval in its Log) and the artifact https://claude.ai/artifact/JKVL1i8h1sQWUFML6XbJ44.

## Global Constraints

- Branch `design/hig`; the step starts from `2bfb713`. Commit per task; squash into one commit on Noah's approval. No merge, no push.
- The wording is a screen string built from data core already gives (the title and `done` / `detail.done`); TypeScript decides nothing about the task. The done flag always comes from what the component already uses to draw the circle (`row.done`, `detail.done`, the completed row), never recomputed.
- The title goes in as stored: full length, no added quotes, emoji kept. A title that is empty or only whitespace reads "Complete task" / "Reopen task".
- No CSS changes. The default text size keeps its layout exactly (`scripts/sim-checks/layout-snapshot.js` + `scripts/layout-diff.sh`, before vs after).
- Section ••• stays "Section actions". The hover-only row actions (Add sub-task, Streak, Delete task) keep their names.
- No Rust changes.

## Review Focus

1. **A circle whose name disagrees with what it does** (done task saying "Complete …"). Pinned by the `Reopen …` tests in each component (Tasks 2–3).
2. **A button with no name anywhere in the app.** Pinned by `App.test.tsx › every button has a name` (Task 4) on Today, a project page with the page menu open, and the task view with its ••• open.
3. **Long, quoted, emoji and empty titles.** Pinned by `checkName.test.ts` (Task 1).

---

### Task 1: `checkName`

**Files:** Create `web/src/lists/checkName.ts`, `web/src/lists/checkName.test.ts`.

- [ ] Failing tests: `checkName("Pack the bag", false) === "Complete Pack the bag"`; `checkName("Pack the bag", true) === "Reopen Pack the bag"`; a 300-character title comes back whole; `Read “Deep Work” ch. 3` and `Water the 🌿 plants` come back unchanged after the verb; `""` and `"   "` give "Complete task" / "Reopen task".
- [ ] Implement; run `pnpm vitest run src/lists/checkName.test.ts`; commit.

### Task 2: List circles

**Files:** `web/src/lists/TaskRow.tsx`, `CompletedRow.tsx`; tests in `web/src/lists/lists.test.tsx`; snapshot `web/src/screens/__snapshots__/MainPane.test.tsx.snap` (regenerated: the only change is the circle's `title` and new `aria-label`).

- [ ] Failing tests: Today renders `getByRole("button", { name: "Complete Do laundry" })`; a completed row renders `getByRole("button", { name: "Reopen <title>" })` and clicking it reopens (replaces `getByTitle("Mark as not done")`).
- [ ] Implement with `aria-label` + `title` from `checkName`; update the snapshot (`pnpm vitest run -u src/screens/MainPane.test.tsx`) and check its diff only touches the circles; commit.

### Task 3: Task view circles and •••

**Files:** `web/src/taskview/TaskView.tsx`, `SubtaskRow.tsx`; tests `taskview.test.tsx`, `SubtaskRow.test.tsx`.

- [ ] Failing tests: the title circle is "Complete <title>" and "Reopen <title>" when done; sub-task circles "Complete Push ups" / "Reopen Push ups"; the head's ••• is `getByRole("button", { name: "Task options" })`.
- [ ] Implement; commit.

### Task 4: Page ••• and the whole-app check

**Files:** `web/src/shell/listActions.ts` (`PageActions.menuName`), `web/src/screens/ViewMenu.tsx` (`label` required), `MainPane.tsx`, `SectionBlock.tsx` (unchanged label, now explicit); tests `MainPane.test.tsx` (replace `getByLabelText("More")`), `web/src/shell/listActions.test.ts` if present, `web/src/app/App.test.tsx`.

- [ ] Failing tests: a project page's ••• is "Project options", a label page's "Label options", a filter page's "Filter options"; `App.test.tsx › every button has a name`: on Today, a project page with its ••• menu open, and the task view with its ••• open, `queryAllByRole("button", { name: "", hidden: true })` is empty.
- [ ] Implement; commit.

### Task 5: Verify

- [ ] `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cd web && pnpm check`.
- [ ] Layout: `layout-snapshot.js` on the simulator before (`2bfb713`) and after; `layout-diff.sh` reports nothing.
- [ ] Browser preview at 375 px, light and dark: the accessibility tree (`read_page`) shows the new names on Today, a project page and the task view.
