# Step 8: Counts that match the page

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-20) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | What a page count counts |
| Artifact | [options A / B / C](https://claude.ai/artifact/XjywyZsyYvyPSxPzxJLpmF) |
| Plan | [2026-11-20-drawer-counts.md](../2026-11-20-drawer-counts.md) |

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

- 2026-11-20: started from cb5b48e. Layout baseline from a fresh simulator build of cb5b48e: `diag-logs/step8-before-layout.log` (iPhone 17 sim).
- 2026-11-20: the step's example (drawer Today 3, page 2 cards) comes from the mock: `viewIds.today` in `web/src/ipc/fixtures.ts` leaves out "Pack for the trip", which is due today. In `keel-core` the real mismatches are (checked with a throwaway test, deleted): a parent and its sub-task in different date groups (overdue / today, or two Upcoming days) are 1 in `sidebar_counts` but 2 cards on the page; a sub-task moved alone into another project heads a card there but counts 0; a page's saved filter (arrangement) is ignored.
- 2026-11-20: artifact with options A (count the cards the page draws, recommended), B (count every task due), C (keep the rule, fix the moved sub-task). Waiting on Noah.
- 2026-11-20: **Noah picked A, and the count follows the page's saved filter** (the per-page filter from #7, not the drawer's Filters). Plan: [2026-11-20-drawer-counts.md](../2026-11-20-drawer-counts.md). No Open item in the index touches this code.
- 2026-11-20: implemented in 8a33e9a. `views::sidebar_counts(all, &CountPages { names, arrangements }, today, days, show)` counts each page as drawn (`page_count`, `page_groups`, `drawn`); `core-wasm`'s `sidebarCounts` and `Sidebar.tsx` pass the projects, sections, labels and arrangements. 14 new Rust tests (`count_page_tests`) plus the service test `sidebar_counts_match_what_each_view_lists`, now comparing with the cards drawn from the service's own views in both modes. The mock's `viewIds.today` / `upcoming` got "Pack for the trip"; 8 Vitest expectations and the Today list-body snapshot moved with it (one more card, nothing else). Sidebar tests: every row's number equals the page's `.task-card` count; a saved Today filter changes it.
- Layout: `diag-logs/step8-after-layout.log` vs the baseline, **0 differences** (3159 boxes; the snapshot's screens don't include the drawer).
- Simulator (iPhone 17, test data): drawer vs page cards all match — Inbox 13, Today 16, Upcoming 16, E2E 4, Results 1 (`diag-logs/20261120-112924-drawer-counts/`). Browser preview (mock): Today 3, Upcoming 4, Inbox 2, Home 2, Trip 1, all matching.
- Desktop (900 px and up): same numbers in the sidebar; no layout change.
- Adversary (Sonnet): no mismatch found. Line-by-line against MainPane / SectionBlock / ArrangedList / viewMode / the service views, plus a differential fuzz of 4000 random worlds (cycles, missing parents, foreign sections, repeating-done, arrangements with filters `p1` / `@label` / `#project` / invalid / matching nothing and random headings), sub-tasks hidden and shown. Cost: ~18–23 ms native for 1000 tasks over 30 projects with filters and headings (more in wasm); a 400-deep parent chain ~115 ms (quadratic `root` / `progress`). By design: while a filter is being typed or saving, the drawer reads only the saved arrangement until the reload lands. Probes deleted.
- /simplify (Haiku reuse + efficiency, Sonnet simplification + altitude), applied: `cards` now wraps a private generic `card_shapes`, so counting reuses the exact grouping without working out each row's progress; one `arrange` per headed page, and an unheaded filter goes straight through `arrange::apply_filter` (now `pub(crate)`) instead of a full `arrange` and an id set; `due_before(limit)` instead of a `&dyn Fn` closure, cloning only kept tasks; one pass groups open tasks by project; `section_groups` / `day_groups` instead of an early return inside `page_groups`; `#[derive(Default)]` on `CountPages` and `ArrangeNames` replaces the shared `plain()` helper; the new test helper is `navRow` (older tests have local `row`s). Two more parity tests: a Home page headed by label, and Today filtered with sub-tasks shown. Skipped: single-sourcing the card mode / page grouping for TS (follow-up, above); dropping `CountedPage` for `ViewPlace` (keeps the match exhaustive); a map in `root` / `cards` for deep trees (touches shared code for pathological data); folding the older count test modules into the new one (they still check the window edges and the context-head case); reusing core's `drawn` in the service test (its copy restates the rule on purpose, commented); `ArrangeNames::new`. Gates after: fmt, clippy, cargo test, `pnpm check` (1644 tests) all exit 0.
- Design review (Sonnet): matches option A (placement, active-row green, wording); a filtered page explains its number through the ArrangeBar chip; hiding 0 matches iOS; desktop unchanged apart from the numbers. Skipped: `tabular-nums` on `.nav-item .count` (the artifact had it), since the step adds no styles; left under Found elsewhere. Its question about an unreadable filter is covered by `a_filter_that_does_not_read_counts_the_whole_page`.
- 2026-11-20: Noah approved; squashed onto `design/hig`.

### Phone check

- With Noah's real data, tap each drawer row and compare its number with the cards on the page (simulator test data and the mock matched everywhere). Nothing keyboard-related changed.
- Speed: since 4413a4e every list page and the drawer's numbers run `pageCards` / `sidebarCounts` in wasm on each change (~20 ms natively for 1000 tasks, per the adversary). Check that opening the drawer, switching pages and ticking a task feel no slower with real data.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- ~~The page's grouping and card-mode rule now exist twice: TypeScript (`viewMode` in `web/src/app/view.ts`, `listMode` / date groups / sections / `shape` in `MainPane.tsx`, `SectionBlock`'s mode) and keel-core (`page_count`, `day_groups`, `section_groups`). Tests keep them in step (Sidebar parity tests, the service test). A follow-up should give keel-core one `page_cards(place, …)` that both MainPane and `sidebar_counts` use (card mode is a data rule).~~ Done 2026-11-25: `keel_core::page` (`page_cards`), merged into `design/hig` in 4413a4e ([plan](../2026-11-20-page-pipeline.md)).
- With "Show sub-tasks in lists" on, a section header's count (`SectionBlock`, `cards(...).length`) counts cards while the drawer counts listed tasks; both predate or sit outside this step.
- ~~`.nav-item .count` has proportional digits; `tabular-nums` (as `.task-count` has) would keep the drawer's numbers aligned. A style nit for step 9 (sidebar).~~ Done in step 9 (2026-11-25).
