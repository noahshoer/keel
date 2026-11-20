# Drawer Counts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The numbers beside Inbox, Today, Upcoming and each project in the drawer are the number of cards that page draws: one per card per date group, section or heading group while sub-tasks are hidden, one per listed task while they're shown, after the page's saved filter (option A with filters, approved by Noah 2026-11-20).

**Architecture:** Data rule, all in `keel-core`. `views::sidebar_counts` gains the names and saved arrangements it needs (`CountPages { names: ArrangeNames, arrangements: &[PlacedArrangement] }`) and counts each page by running the page's own pipeline: the page's tasks (open tasks due by today; also the upcoming window; a project's open tasks), the page's arrangement through `arrange::arrange`, its groups (`date_groups` for Today / Upcoming, unsectioned plus each section for a project, the arrangement's headings when it has any), then `cards` per group in the page's `CardMode` (`Grouped` with sub-tasks shown; otherwise `TopLevel` on a project page, `Heads` when that page is filtered, and `Heads` on Today / Upcoming). `core-wasm`'s `sidebarCounts` takes the projects, sections, labels and arrangements; `Sidebar.tsx` passes them from `loaded` and still only shows the numbers. The mock's hand-written Today and Upcoming lists get the task they were missing ("Pack for the trip"), which was the step's original example.

**Tech Stack:** Rust (`keel-core`, `keel-core-wasm`), React + TypeScript (one call site), Vitest.

**Spec:** `docs/superpowers/plans/hig-design/08-counts.md` and the artifact https://claude.ai/artifact/XjywyZsyYvyPSxPzxJLpmF (option A; the count follows the page's saved filter).

## Global Constraints

- Branch `design/hig`; the step starts from `cb5b48e`. Commit per task; squash on Noah's approval. No merge, no push.
- TypeScript never computes or adjusts a count: it passes `loaded` fields to `sidebarCounts` and shows what comes back.
- No new styles. If `.count` text changes width because a number changes, that's an intended move.
- Desktop (900 px and up): the sidebar shows the same numbers, so they change there too; nothing else moves.
- Layout: baseline `diag-logs/step8-before-layout.log`. Expected movers: only `.nav-item .count` boxes whose number changed. Everything else must not move.

## Review Focus

1. "Show sub-tasks in lists" on and off, per page kind (Today, Upcoming, Inbox, a project with sections).
2. A parent and sub-task in different date groups (overdue / today; today / tomorrow); a sub-task due today under a parent due tomorrow; a sub-task moved alone to another project.
3. Repeating sub-tasks done until their next date; plain sub-tasks under a repeating parent; completed today.
4. Saved arrangements: filter only, headings only (label headings put a task in two groups), filter + headings, an invalid filter (the page shows everything), a filter matching nothing (0).

---

### Task 1: The count rule in keel-core

**Files:** `crates/core/src/views.rs` (`sidebar_counts`, `CountPages`, the existing count tests updated to the new signature), `crates/core-wasm/src/lib.rs` (`sidebarCounts` args), regenerated `web/src/bindings` if a type changes.

- [ ] Failing Rust tests, sub-tasks hidden and shown for each: parent and sub-task both due today (1 / 2); parent overdue, sub-task today (2 / 2); parent tomorrow, sub-task today in Upcoming (2 / 2); sub-task moved alone to project b (b counts 1 / 1); a project with a section splitting a parent from its sub-task (hidden 1; shown: the sub-task's section draws it under its parent, 2); a repeating sub-task done until its next date (not counted); Today filtered to `p1`; Upcoming headed by label with a two-label task (2 cards); an invalid filter counts the whole page; a filter matching nothing counts 0; a project filtered so only a sub-task matches (Heads: its parent's card, 1).
- [ ] Implement; `cargo test -p keel-core`; commit.

### Task 2: Wiring and the mock

**Files:** `crates/core-wasm/src/lib.rs`, `web/src/shell/Sidebar.tsx`, `web/src/ipc/fixtures.ts` (`viewIds.today`, `viewIds.upcoming`), the Sidebar / MainPane test that covers counts.

- [ ] Failing Vitest: with the mock backend, the drawer's Today number equals the Today page's `.task-card` count, and the same for Upcoming and a project, with sub-tasks hidden and shown; a saved Today filter changes the drawer's number.
- [ ] Implement; `pnpm check`; commit.

### Task 3: Layout diff

- [ ] Fresh simulator build, `layout-snapshot.js`, `scripts/layout-diff.sh diag-logs/step8-before-layout.log <after>`; list every mover in the step's Log.
