# Quick Add Pills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the add card on touch, filled pills move to the front of the row in the order they were filled, the row keeps the date pill whole while it shows the newest one, and the tomorrow date turns teal so it no longer matches P2.

**Architecture:** Screen rules only, no Rust. The order is two pure functions in a new `web/src/editor/pillOrder.ts` (`fillOrder`, `rowOrder`); the reveal rule grows a "keep this pill whole" bound in `pillFade.ts` (`revealKeeping`); a small hook slides moved pills (`usePillSlide`, same module as the order). `TaskEditor.tsx` works out which pills are filled from the values it already colors them by, keeps the fill order in a ref, and renders the pills as keyed children in that order, only on touch (where the row scrolls). The color is one token in `app.css`, three theme blocks.

**Tech Stack:** React + TypeScript, Vitest + Testing Library, `app.css`.

**Spec:** `docs/superpowers/plans/hig-design/05-quick-add.md` (step file; decision in its Log) and the artifact https://claude.ai/artifact/Wkr6D9hm8FyziaSXPvXZZ8. Noah picked A (filled pills first) and color 1 (tomorrow teal) on 2026-11-14, adding: the filled pills keep the order they were filled in, a pill filled by hand counts the same as one a phrase filled, and a test covers a pill filled before the date.

## Rules

- **Filled** means the pill shows a value: Date (a date or time), Deadline, Priority 1–3, Project / section (anything but the Inbox, or a new project), Labels (any, or a new one), Reminders (any), Repeat, Streak (on).
- **Fill order:** a pill joins the end when it becomes filled; it keeps its place while it stays filled (changing its value doesn't move it); it leaves when it's emptied, and joins the end again if it's filled again. Several filled in one change (a pasted title) join in the order their phrases sit in the title, then in the row's order. Values the card opens with (editing) are in the row's order.
- **Row order (touch only):** the filled pills in fill order, then the empty ones in the row's usual order (Date, Deadline, Priority, Project, Labels, Reminders, Repeat, Streak), except that the Streak offer (dashed "+ Streak") leads the empty ones, beside the Repeat it belongs to. Desktop (no `on-keyboard`, pills wrap) keeps the usual order.
- **While a picker is open** the row's order holds still; it catches up when the picker closes, so a pill never moves out from under its popover.
- **Reveal:** when a phrase fills or changes a pill, or a pill joins the filled group, the row scrolls to the newest such pill, no further than it has to, and never so far that a filled Date pill leaves view: the date wins.
- **Slide:** a pill that changes place slides from where it was (200 ms, `--ease`); with Reduce Motion it fades in at its new place instead.
- **Color:** `--due-tomorrow` becomes `#0b6c7a` (light) and `#4ec3d4` (both dark blocks), the teal labels already use. Everything drawn with the token follows (list rows, Upcoming, date picker rows, the add card's pill and highlights, the task view), desktop included.

## Global Constraints

- Branch `design/hig`; the step starts from `e989202`. Commit per task; squash into one commit on Noah's approval. No merge, no push.
- Any size in `rem` (today's px over 17); `fontSizes.test.ts`, `contrast.test.ts` pass; touch targets stay 44 pt.
- Desktop at 900 px and up: only the tomorrow color changes.
- Layout at the default text size: `layout-snapshot.js` before (`diag-logs/20261114-094547-layout-snapshot/`) and after, compared with `scripts/layout-diff.sh`. Expected movers: the add card's pills only (its title `… today 5pm p2 @errand` fills Date, Priority, Labels, so Labels moves to third and Deadline, Project follow). Nothing on Today, the task view or Settings moves.

## Review Focus

1. **Order that forgets or jumps.** A pill filled before the date stays ahead of it; a value change doesn't move a pill; an emptied pill rejoins at the end; a hand pick counts. Pinned by `pillOrder.test.ts` and `editor.test.tsx` (Tasks 1, 3).
2. **The date leaving view.** Pinned by `pillFade.test.ts` (`revealKeeping`) and `editor.test.tsx` (Task 2, 3).
3. **Motion under an open picker.** Pinned by `editor.test.tsx` (Task 3).
4. **Teal that fails contrast or still matches P2.** Pinned by `contrast.test.ts` (Task 4).

---

### Task 1: Fill order and row order

**Files:** new `web/src/editor/pillOrder.ts`, new `web/src/editor/pillOrder.test.ts`.

- [ ] Failing tests for `fillOrder(before, filled, hint)`: a new pill joins the end; a pill filled before the date stays ahead of it (`["Priority"]` then Date fills → `["Priority", "Date"]`); a pill that stays filled keeps its place; an emptied pill leaves and rejoins at the end; several at once follow `hint` (title order), then the row's order. `rowOrder(all, fill, lead)`: filled first in fill order, empties in row order, `lead` (the Streak offer) first among the empties; unknown names in `fill` are ignored.
- [ ] Implement; commit.

### Task 2: Reveal keeps the date

**Files:** `web/src/editor/pillFade.ts`, `web/src/editor/pillFade.test.ts`.

- [ ] Failing tests for `revealKeeping(scrollLeft, from, to, pill, keep)`: with no `keep` it equals `revealLeft`; it stops short where the kept pill would leave past the start; it scrolls back far enough to bring the kept pill in when it's off the start; when the newest pill can't fit beside it, the kept pill wins.
- [ ] `useRevealFilled(row, typed, joined, keep)`: reveals the newest pill a phrase filled or changed, else the newest that joined the filled group; keeps `keep` (the Date pill's title, when filled) whole.
- [ ] Implement; commit.

### Task 3: The card orders its pills

**Files:** `web/src/editor/TaskEditor.tsx`, `web/src/editor/pillOrder.ts` (`usePillSlide`), `web/src/styles/app.css` (none expected), `web/src/editor/editor.test.tsx`.

- [ ] Failing tests on touch: `Call mom tomorrow 5pm p2 #Home` → pills `Date, Priority, Project / section, Deadline, Labels, Reminders, Repeat`; `Call mom p2 tomorrow` → `Priority, Date, …`; Priority picked by hand, then `tomorrow` typed → `Priority, Date, …`; `tomorrow` then P2 by hand → `Date, Priority, …`; changing the date after the priority (`tomorrow p2` → `friday p2`) keeps `Date, Priority`; removing the date phrase and typing it again → `Priority, Date`; with the labels menu open, toggling a label leaves the order alone until the menu closes; `every day` → Repeat then `+ Streak` lead; the row scrolls to Home but stops with the Date pill whole; desktop keeps the usual order. Update "shows on every pill a phrase fills" to the new order and "leaves the row alone for a pick on the pills" to the reveal on close.
- [ ] `usePillSlide(row, order, reduced)` test (in `pillOrder.test.ts` with a probe): a moved child gets an `animate` call from its old offset; with Reduce Motion an opacity fade; no call for one that didn't move.
- [ ] Implement; commit.

### Task 4: Tomorrow turns teal

**Files:** `web/src/styles/app.css` (three blocks), `web/src/styles/contrast.test.ts`.

- [ ] Failing test: in every theme `--due-tomorrow` differs from `--p2-text` (and from `--due-today`), and is the teal named in the step (`#0b6c7a` light, `#4ec3d4` dark). The existing contrast checks (text on every surface, as a fill under `--on-fill`) then cover the new values.
- [ ] Implement; commit.

### Task 5: Scenario and layout

**Files:** `scripts/sim-checks/quick-add.js`.

- [ ] Type `Call mom tomorrow 5pm p2 #Home` before the existing title; `[check]` the pill order, the Date pill's left edge inside the row, and the tomorrow pill's color; screenshot.
- [ ] `layout-snapshot.js` after; `layout-diff.sh` against the baseline; list the movers in the step Log.
