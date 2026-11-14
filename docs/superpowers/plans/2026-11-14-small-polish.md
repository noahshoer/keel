# Small Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eight small iPhone fixes from HIG step 4: Settings has one dismiss control and shows its header with a spinner while it loads; pressed icons dim instead of growing; project pages leave room under the title and don't repeat their own name on rows; the room kept for the floating + ends the page (under Completed, not above it); Search's placeholder fits.

**Architecture:** Screen rules only, no Rust. Settings picks Back or × from `useWideLayout()` (the dialog starts at 900 px, the same width). The loading spinner waits 300 ms (`useDelayed`, a small hook with a test). Which rows name their project is one function in `rowLayout.ts` built on the existing `showsProject(view)`. The rest is `app.css` and moving one element in `MainPane.tsx`.

**Tech Stack:** React + TypeScript, Vitest + Testing Library, `app.css`.

**Spec:** `docs/superpowers/plans/hig-design/04-small-polish.md` (step file; decisions in its Log) and the artifact https://claude.ai/artifact/SZJSj2irEmunsP56sHgi8R. Noah picked option A (spinner) on 2026-11-14.

## Global Constraints

- Branch `design/hig`; the step starts from `a5d2706`. Commit per task; squash into one commit on Noah's approval. No merge, no push.
- New sizes in `rem` as today's px over 17; `fontSizes.test.ts`, `contrast.test.ts` pass; touch targets stay 44 pt.
- Desktop at 900 px and up changes only where the artifact says: a pressed icon dims instead of growing, and the Completed list follows Add section directly (the + room moves under it).
- Layout at the default text size: `scripts/sim-checks/layout-snapshot.js` before (`diag-logs/20261114-082046-layout-snapshot/`) and after, compared with `scripts/layout-diff.sh`. Expected movers: Settings' head (× gone), and nothing else on the four snapshot screens (Today, task view, add card, Settings). Project-page movers are checked by screenshot (`head-collapse.js`).

## Review Focus

1. **The wrong rows lose their project.** Today, Upcoming, labels, filters and Search must keep it; a project page that's arranged into headings (no section headers) keeps the section. Pinned by `rowLayout.test.ts` and `MainPane.test.tsx` (Task 3).
2. **Settings with no way out, or two.** Pinned by `settings.test.tsx` at narrow and wide widths, loaded and loading (Task 1).
3. **A pressed state that grows.** Pinned by the `:active` style check (Task 2).

---

### Task 1: Settings: one dismiss, header and spinner while loading

**Files:** `web/src/settings/Settings.tsx`, new `web/src/settings/useDelayed.ts` (+ test), `web/src/styles/app.css` (spinner, drop `.modal .back-btn { display: none }`), `web/src/settings/settings.test.tsx`.

- [ ] Failing tests: narrow window → loaded Settings has `button "Back"` and no `Close`; wide (`matchMedia` 900 px matches) → `Close` and no `Back`; while `get_reminder_settings` hasn't answered: the title "Settings" and the dismiss control show, no "Loading…" text, and `role="status"` "Loading settings" appears only after 300 ms (fake timers); `useDelayed(300)` is false, then true after 300 ms. Update "the scrim and the × close it" to run wide.
- [ ] Implement; commit.

### Task 2: Pressed icons dim

**Files:** `web/src/styles/app.css` (`.icon-btn:active, .view-toggle:active, .tv-round:active` → `opacity` on the icon, no transform; the Reduce Motion override goes), new `web/src/styles/pressed.test.ts`.

- [ ] Failing test: no declaration on an `:active` selector has a `scale(` above 1 (`transform` or `scale`).
- [ ] Implement; commit.

### Task 3: Rows on a project page

**Files:** `web/src/lists/rowLayout.ts` (`rowLocation`), `rowLayout.test.ts`, `TaskRow.tsx` (`location: RowLocation | null`, no project part when null), `CardList.tsx`, `ArrangedList.tsx` if it builds rows, `MainPane.tsx` (passes the rule).

- [ ] Failing tests: `rowLocation(l, { names: true, headed: false })` is `l`; `{ names: false, headed: false }` is `null`; `{ names: false, headed: true }` keeps only the section (`null` when the task has none); a Home page render has no `.task-project` on its rows; Today still shows "Home / Chores".
- [ ] Implement; commit.

### Task 4: Page spacing and the + room

**Files:** `web/src/screens/MainPane.tsx` (`.fab-spacer` after the Completed list), `MainPane.test.tsx`, `web/src/styles/app.css` (phone header block: 12 pt between the title and a first card when no sub line sits there).

- [ ] Failing test: with Show completed on, the spacer follows the last completed row and the "Completed" title (extend the existing spacer test).
- [ ] Implement; check in the browser preview at 375 that Home's first card is 12 pt under the title and Today's date line hasn't moved; commit.

### Task 5: Search placeholder

**Files:** `web/src/screens/SearchPane.tsx`, its test.

- [ ] Failing test: the field's placeholder is "Search tasks".
- [ ] Implement; commit.

### Task 6: Verify

- [ ] `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cd web && pnpm check`.
- [ ] Simulator build; `layout-snapshot.js` + `layout-diff.sh`; `head-collapse.js` and `settings.js` screenshots.
- [ ] Browser preview at 375 (light and dark) and at 1200.
