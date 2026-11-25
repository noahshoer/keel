# One Page Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** How a list page groups its tasks into cards is decided once, in `keel-core`, and both the page (`MainPane`) and the drawer's numbers (`sidebar_counts`) use it. Today the rule exists twice: TypeScript (`viewMode`, `listMode`, date groups, the section split, `shape`, `ArrangedList`, `SectionBlock`'s mode and counts) and Rust (`page_count`, `day_groups`, `section_groups`, from HIG step 8). Nothing on screen changes.

**Architecture:** A new module `keel_core::page`:
- `PageKind` (`Today`, `Upcoming`, `Project { id }`, `Label`, `Filter`); `page_mode(kind, filtered, show_subtasks) -> CardMode` (replaces `viewMode` + `listMode`).
- `PageInput { kind, tasks, filter_groups, arrangement, show_subtasks }` and `page_cards(input, all, names, today) -> PageCards { mode, groups, filter_problem, nothing_matches, shown, total }`.
- `PageGroup { key, heading, cards, count }`, `PageHeading` = `Plain` (a project's unsectioned tasks, a label page), `Day { title, muted }`, `Section { id, total }`, `Query { query, titled }`, `Arranged { title, starts_title, sub }`. `count` is the number its heading shows (a section's or title line's cards, a comma group's tasks).
- The rules move as they are: a page with headings shows the arrangement's groups; one with an arrangement but no headings keeps its own groups, holding what the filter kept in the arrangement's order, and drops a date or comma group left empty; sections and the unsectioned list always show.
- Internally generic over the row (`card_shapes`), so `sidebar_counts` sums `drawn` over `page_groups` without each row's progress.
- `core-wasm` exports `pageCards`. `MainPane` calls it once per page (memoized) and renders the groups; `SectionBlock` and `ArrangedList` take the cards and counts they're given. TS keeps presentation: drop zones, add rows, menus, the held / preview arrangement, `headed` for where Add section goes.

**Tech Stack:** Rust (`keel-core`, `keel-core-wasm`, ts-rs bindings), React + TypeScript, Vitest.

## Global Constraints

- Branch `refactor/page-pipeline`, cut from `design/hig` at `5bab13a`. Commit per task. No merge, no push without Noah's approval. `design/hig` steps 9–15 also touch `MainPane.tsx`; rebase or merge order to be decided with Noah.
- No visual change: the simulator layout diff against a baseline from `5bab13a` must show 0 differences; `MainPane.test.tsx`'s list-body snapshots stay as they are.
- Bindings regenerated with `scripts/check-bindings.sh`.

## Review Focus

1. Every MainPane branch keeps its output: Today (with and without overdue), Upcoming, Inbox, a project with sections (empty sections too), a label page, a filter page with one and several comma groups; each with no arrangement, sort only, filter only, filter + sort, headings, an invalid filter, a filter matching nothing.
2. Counts on screen: section headers, title lines, comma group titles, the filter sheet's "x of y", a section's delete warning.
3. The drawer still equals the page (step 8's parity tests).

---

### Task 1: `keel_core::page`

**Files:** new `crates/core/src/page.rs`, `crates/core/src/lib.rs`, `crates/core/src/views.rs` (`sidebar_counts` calls it; `page_count` / `day_groups` / `section_groups` move), `crates/core/tests/ts_bindings.rs`.

- [ ] Failing Rust tests: `page_mode` table; `page_cards` for each heading kind, the empty-group rule, the arrangement's order inside a day, `shown` / `total` / `nothing_matches`, a section's `total`, a title line's `count`, comma groups' `titled`.
- [ ] Implement; `cargo test -p keel-core`; commit.

### Task 2: wasm and bindings

**Files:** `crates/core-wasm/src/lib.rs`, `web/src/core/index.ts`, `web/src/bindings/*` (generated).

- [ ] `pageCards(input, all, projects, sections, labels, today)`; regenerate bindings; commit.

### Task 3: The page uses it

**Files:** `web/src/screens/MainPane.tsx`, `SectionBlock.tsx`, `web/src/arrange/ArrangedList.tsx`, `web/src/app/view.ts` (`viewMode` goes), their tests.

- [ ] Existing `MainPane.test.tsx` / `Sidebar.test.tsx` / arrange tests and snapshots pass unchanged (they are the proof); add one test that MainPane, SectionBlock and ArrangedList no longer call `cards` / `dateGroups` / `arrange`.
- [ ] Implement; `pnpm check`; commit.

### Task 4: Verify

- [ ] Layout baseline from `5bab13a` and after; `scripts/layout-diff.sh` shows 0. Drawer probe in the simulator. fmt, clippy, cargo test, pnpm check.

## Results (2026-11-25)

- `8374f7d`: `keel_core::page` (`page_cards`, `page_mode`, `PageInput` / `PageCards` / `PageGroup` / `PageHeading`, bindings, wasm `pageCards`); `sidebar_counts` now reads `page::draw`, and step 8's `page_count` / `day_groups` / `section_groups` are gone. 9 new Rust tests; step 8's 29 count tests and the service parity test pass through the new path.
- `76cd8c2`: `MainPane`, `SectionBlock` and `ArrangedList` render `pageCards`; `viewMode`, `listMode`, `shape`, `whole`, `shownCards` / `totalCards` and the TS section counts are gone, and so are the now-unused `arrange` / `dateGroups` wasm exports (their boundary tests moved to `pageCards`; `cards` stays, as list tests build fixtures with it). Every existing web test and both list-body snapshots pass unchanged; a new test checks no list page calls `cards` and every one calls `pageCards`.
- Verified: `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cd web && pnpm check` (1645 tests), `scripts/check-bindings.sh`, all exit 0. Simulator layout diff against step 8's snapshot: 0 differences (3159 boxes). Drawer vs page on the simulator's data: Inbox 13, Today 16, Upcoming 16, E2E 4, Results 1, all matching; browser preview (mock): Today 3, Upcoming 4, Inbox 2, Home 2, Trip 1, all matching, no console errors.
- TDD note: Task 1's tests were written with the module rather than strictly before it; step 8's count tests were the failing-first guard for the move.
- Not done: label and filter pages run through `pageCards` too (they fell out naturally); the filter pages' comma groups still come from the service (`filter_view`).
