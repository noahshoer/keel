# Sheet Anatomy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The filter sheet, the sort panel and the task view's field pickers get the task view's sheet anatomy on the phone: a grabber, a 44 pt title row with the secondary action leading and **Done trailing** (option A, Noah 2026-11-27), the 20% scrim, and a swipe down that closes. Pickers in the task view become a sheet over it on the phone, so they no longer cover its title. Escape closes the open picker or sheet everywhere.

**Architecture:**
- **One drag, two axes.** `gestures/pan.ts` learns `axis: "y"` (default `"x"`, so the drawer and Search pans are unchanged) and an opt-in `holdPending` that cancels the browser's scroll on a pending move that leans along the pan's direction (WebKit otherwise starts a scroll it won't give back). The rule is a new pure `panHolds(along, across, dir)` in `sheet-rules.ts`; `panIntent` / `panProgress` / `panCommits` are reused as they are, with the axes swapped for `y`. `installPan`'s `begin` also gets the `TouchEvent`, so a pan can ask where the touch started.
- **One sheet shell.** `web/src/sheets/Sheet.tsx` (portal to `body`): `.sheet-scrim` + `.sheet` (`role="dialog"`, `aria-modal`, labelled by its title) holding `.sheet-grabber`, `.sheet-head` (leading button · centred `h2` · Done) and `.sheet-body`. Its screen rules are a plain module `web/src/sheets/sheetClose.ts` (`installSheetSwipe` on the sheet element via `installPan` with `axis: "y"`, `dir: 1`, `range` = the sheet's height; `slideOff` that slides the sheet and fades the scrim, then calls `onClose`, instantly under Reduce Motion). Done, the scrim, Escape and a swipe past halfway (or a flick) all go through the one `onClose`. It sits on the keyboard as `.arrange-sheet` does (`--kb`, `--vv-h`). No swipe at 900 px and up.
- **Filter and sort.** `ArrangePanel`'s phone branch becomes `Sheet`. The title row is option A in both forms: leading Clear (filter) / Reset (sort, `aria-label="Reset to default"`), title, Done. The desktop popover keeps its place, size and Escape (`useAnchoredPopup`) and gets the same row, without a grabber. Done on the filter keeps a draft that reads, the same as every other way out.
- **Pickers.** A context `PickerHost` (`web/src/sheets/pickerHost.ts`) says "draw pickers as sheets, closed by this". The task view provides it on the phone layout (below 900 px); `TaskEditor` resets it to null, so the sub-task editor's and the add card's pickers stay on the keyboard as now. One `PickerFrame` component replaces each picker root's `<div ref className="popover …">` + `usePlacedPopover`: with a host it renders a `Sheet` titled for the picker; without one, the placed popover as today. Converted: `Menu` (Priority, Repeat, Project / section), `LabelPicker`, `ReminderPicker`, `Scheduler` (Date, Deadline). Not converted (menus and notes, step 11): `MoreMenu`, `StreakPopover`, `StreakPicker`, `InfoTip`, row menus.
- **Escape.** The task view closes its open picker (or ••• menu) on Escape, before anything else hears it. The add card (form `onKeyDown`) and Settings already do; the arrange popover does through `useAnchoredPopup`.
- **Placed popovers keep clear of the home indicator:** `placePopover` gets the bottom safe-area inset (`--safe-bottom`, new on `:root` beside `--safe-top`).
- **Touch routing.** `swipe.ts`'s `SHEET` adds `.sheet, .sheet-scrim`, so a sideways swipe on a sheet doesn't open the drawer or Search.

**Tech Stack:** React + TypeScript, Vitest, app.css. No Rust changes: nothing here is about the data.

**Spec:** `docs/superpowers/plans/hig-design/10-sheets.md` and the artifact https://claude.ai/artifact/PRFqxydweKYwgKYcKAJhBr.

## Global Constraints

- Branch `design/hig`; the step starts from `bc7731c`. Commit per task; squash on Noah's approval (`git reset --soft bc7731c`). No merge, no push. `git status --short` before each commit; stage by name.
- The task view's sheet (`TaskSheet.tsx`, `gestures/sheet.ts`) keeps its behavior: its tests pass unchanged.
- Sizes in `rem` (px / 17); new or renamed font-size rules go in `web/src/styles/px-baseline.json` by hand, in CSS order. No new text colors (Done and the leading action use `--accent-text`, the title `--text`). Every button 44 pt on touch.
- Desktop (900 px and up): the sort and filter popovers stay popovers with the new title row; Escape closes the open picker or panel. Nothing else changes; the task view's pickers stay popovers there.
- Reduce Motion: no slide in or out; a swipe still follows the finger but settles at once.
- Layout baseline `diag-logs/step10-before-layout.log` (Today, task view, description, add card, Settings) and `diag-logs/step10-before-sheets/` (the sheets). Expected movers: none in the layout snapshot except where it opens a picker (it doesn't); in the sheets scenario every sheet's head (grabber, row) and the pickers' place.

## Review Focus

1. The keyboard up under the filter sheet and under a picker sheet with a field (Reminders' custom time, Labels' new label, Repeat's typed rule): the field and Done stay above it.
2. Close paths: each runs `onClose` once (Done then scrim, swipe while Done is sliding, Escape twice). The filter's draft is saved once.
3. A sheet opened while the drawer is closing; a sideways swipe on a sheet (no drawer, no Search).
4. A swipe down inside scrolled sheet content scrolls it; only at the top does it move the sheet. A swipe up does nothing.
5. The sub-task editor inside the task view keeps its keyboard pickers; Settings' menus stay popovers.
6. Desktop at 900 px and up: sort / filter popovers in place, task view pickers as popovers.
7. Reduce Motion, 320 pt, the largest text size (title row: a long "Filter <project name>" title must not push Done off), dark and light, VoiceOver names (dialog label, "Reset to default", "Done").

---

### Task 1: A vertical pan

**Files:** `web/src/gestures/sheet-rules.ts` + `sheet-rules.test.ts`, `web/src/gestures/pan.ts` + `pan.test.ts`.

- [ ] Failing tests: `panHolds(along, across, dir)` true for a move along `dir` that leans along the axis, false against it, sideways-leaning, or zero; `installPan` with `axis: "y"` starts on a downward move past the slop, ignores an upward one and a sideways one, reports progress `dy / range`, commits past halfway or on a downward flick; `holdPending` cancels a pending downward move and leaves an upward one; `begin` receives the event; the x-axis tests pass unchanged.
- [ ] Implement; `pnpm check`; commit.

### Task 2: The sheet shell

**Files:** `web/src/sheets/Sheet.tsx`, `sheetClose.ts` + `sheetClose.test.ts`, `Sheet.test.tsx`, `web/src/gestures/swipe.ts` (+ test), `web/src/styles/app.css`, `px-baseline.json`.

- [ ] Failing tests: the sheet renders a grabber, the title as its dialog name, the leading action and Done; Done, a scrim tap, Escape and a swipe past halfway each call `onClose` once (after the slide; at once under Reduce Motion); a short swipe springs back; a swipe starting in scrolled content doesn't move it; nothing installs at 900 px and up; a touch on `.sheet` counts as `inSheet`.
- [ ] Implement (CSS: `.sheet-scrim` 20%, `.sheet` as `.arrange-sheet` today plus the grabber and head; reduced-motion rule); commit.

### Task 3: Filter and sort on the shell

**Files:** `web/src/arrange/ArrangePanel.tsx` (+ test), `FilterSheet.tsx` (+ test), `web/src/screens/MainPane.tsx`, `app.css`, `scripts/sim-checks/sheets.js`.

- [ ] Failing tests: on the phone the filter panel is a `Sheet` with Clear leading and Done trailing; Done keeps a draft that reads and closes; Clear clears; the sort panel's leading button reads Reset with the name "Reset to default"; at 900 px the popover has the same row and no grabber, and Escape closes it; the old `.arrange-scrim` / `.arrange-sheet` are gone.
- [ ] Implement; commit.

### Task 4: Pickers as sheets in the task view; Escape

**Files:** `web/src/sheets/pickerHost.ts`, `web/src/editor/PickerFrame.tsx`, `Menu.tsx`, `LabelPicker.tsx`, `ReminderPicker.tsx`, `Scheduler.tsx`, `DatePicker.tsx`, `DeadlinePicker.tsx`, `TaskEditor.tsx`, `web/src/taskview/TaskView.tsx`, `web/src/editor/popover.ts` (+ test), `app.css`, tests in `taskview.test.tsx` / `pickers.test.tsx`.

- [ ] Failing tests: in the task view at 390 px, opening Reminders, Date, Deadline, Priority, Repeat, Labels or Project draws a `Sheet` titled for it with Done; Done, the scrim and Escape close it; picking in a single-choice menu still closes it; at 1000 px they stay popovers and Escape closes them; the sub-task editor's pickers stay on the keyboard; `placePopover` keeps the bottom inset clear.
- [ ] Implement; commit.

### Task 5: Reviews and verification

- [ ] Adversary (Sonnet) with this plan, the diff and the Review Focus; each failure becomes a failing test, then a fix.
- [ ] Design review (Sonnet): browser preview at 375 pt light and dark, and the simulator screenshots, against the artifact.
- [ ] Layout diff against the baseline (rename old keys first); `sheets.js` on a fresh build, including the swipe close; phone-only checks into the Log and the index's Open items.
- [ ] `/simplify`; `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `pnpm check`, each exit code checked.
- [ ] Log and status; stop and ask to squash.
