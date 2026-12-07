# Repeat Calendar Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Repeat menu shows a read-only scrolling calendar with the days the current or typed repeat lands on (issue #49).

**Architecture:** keel-core gains `calendar::Repeats` (rule + first day + optional end) and decides which days are marked; `EditorView` and `RepeatReading` carry a ready-made `Repeats`. The web reuses `CalendarMonths` (made read-only when it has no `onDay`) inside a new `RepeatCalendar`, shown under the Repeat menu's choices.

**Tech Stack:** Rust (`keel-core`, `keel-core-wasm`, ts-rs bindings), React + TypeScript, Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-12-07-repeat-calendar-design.md`

## Global Constraints

- Which days are marked is decided in `keel-core`; TypeScript never compares dates or calls `contains`.
- The preview is the same scrolling calendar as the date / deadline pickers (`CalendarMonths`), compact size, no ‹ / › arrows. Days are not tappable.
- No history: no completions, misses or streak marks.
- New serialized fields are additive (`#[serde(default)]` where deserialized); don't change existing `Action` shapes.
- `cargo clippy --all-targets -- -D warnings`, `cargo fmt --all --check`, `cd web && pnpm check` must pass; regenerate bindings with `scripts/check-bindings.sh`.
- Branch `issue-49-repeat-calendar`; one commit per task; no merge or push without Noah's approval.

## Review Focus

1. A repeat with an end ("every day until dec 31"): no marks after Dec 31 — test in Task 1.
2. A task dated in the future ("every monday starting jan 5"): no marks between today and Jan 5 — test in Task 1.
3. Typed text that isn't a repeat ("every blorp"): the grid falls back to the task's current repeat, or hides with none — test in Task 3.
4. Clearing the typed field after a good reading: the grid goes back to the current repeat — test in Task 3.
5. The date card's own calendar: its rings now start at the selected date and stop at the end; it still lets a day be picked — test in Task 2.

---

### Task 1: `Repeats` in keel-core decides the marked days

**Files:**
- Modify: `crates/core/src/calendar.rs` (`day_cell`, `month_view`, `week_rows`, tests)
- Modify: `crates/core/src/editor.rs` (`RepeatReading`, `EditorView`, `read_repeat`, the view builder near `repeat_rule`)
- Modify: `crates/core-wasm/src/lib.rs` (`monthView`, `weekRows` take `repeats` instead of `rule`)
- Modify: every Rust caller of `month_view` / `week_rows`

**Interfaces:**
- Produces:
  - `calendar::Repeats { rule: Recurrence, from: Option<NaiveDate>, until: Option<NaiveDate> }`, `Serialize + Deserialize + Clone + Debug + PartialEq`, camelCase, ts-rs exported.
  - `Repeats::marks(&self, date: NaiveDate, today: NaiveDate) -> bool`.
  - `month_view(.., repeats: Option<&Repeats>)` and `week_rows(.., repeats: Option<&Repeats>)` replace their `rule` parameter.
  - `RepeatReading.days: Repeats` (from = the reading's `date`, until = its `until`).
  - `EditorView.repeat_days: Option<Repeats>` (Some when `repeat_rule` is; from = shown date, until = shown until).
  - wasm `monthView(year, month, weekStart, today, selected, repeats: Repeats | null)`, `weekRows(..., selected, repeats: Repeats | null)`.

- [ ] **Step 1: Write the failing tests** in `calendar.rs`:
  - `repeats_mark_only_between_first_day_and_end`: `Repeats { rule: Daily, from: Some(2026-10-25), until: Some(2026-10-28) }`, today 2026-10-23 → `marks` false on 24, true on 25 and 28, false on 29.
  - `repeats_never_mark_the_past`: from 2026-10-01, today 2026-10-23 → `marks(2026-10-22)` false, `marks(2026-10-23)` true.
  - `repeats_follow_the_rule`: `Weekly(vec![0])` (Mon), from None → `marks(2026-10-26)` true, `marks(2026-10-27)` false.
  - Update `a_month_view_flags_each_day` to pass `Some(&Repeats { rule: mon_fri, from: None, until: None })`; its asserts stay.
  - In `editor.rs`: `read_repeat("every day until dec 31", ..)` has `days.until == Some(2026-12-31)`; an `EditorView` with a weekly repeat has `repeat_days.rule == repeat_rule` and `from` the shown date.

- [ ] **Step 2: Run** `cargo test -p keel-core calendar editor` — expect compile failure (`Repeats` undefined).

- [ ] **Step 3: Implement.** `Repeats::marks` is the rule (written by Noah, see TODO(human) at execution time); `day_cell` sets `repeat: repeats.is_some_and(|r| r.marks(date, today))`. Fill `days` / `repeat_days` where `RepeatReading` / `EditorView` are built; parse `until` with the existing `Due::until_date` logic or `parse_ymd`.

- [ ] **Step 4: Run** `cargo test -p keel-core` and `cargo clippy --all-targets -- -D warnings` — all pass.

- [ ] **Step 5: Wasm + bindings.** Change `monthView` / `weekRows` in `crates/core-wasm/src/lib.rs` to take `repeats` (`unchecked_param_type = "import('../../bindings').Repeats | null"`); run `scripts/check-bindings.sh` so `web/src/bindings` gains `Repeats` and the new fields.

- [ ] **Step 6: Commit** `Decide a repeat's calendar days in keel-core (#49)`.

### Task 2: Calendars pass `Repeats`; `CalendarMonths` can be read-only

**Files:**
- Modify: `web/src/core/index.ts` (`weekRows` takes `repeats: Repeats | null`)
- Modify: `web/src/editor/CalendarMonths.tsx` (`rule` → `repeats`; `onDay` optional)
- Modify: `web/src/editor/Scheduler.tsx`, `DatePicker.tsx`, `DeadlinePicker.tsx`, `TaskEditor.tsx`, `web/src/taskview/FieldControl.tsx` (pass `view.repeat_days` where they passed `view.repeat_rule` for rings; `rule` stays where it means "a repeat exists", e.g. Scheduler's "No date" row)
- Test: `web/src/editor/editor.test.tsx` (or `pickers.test.tsx`)

**Interfaces:**
- Consumes: `Repeats`, `EditorView.repeat_days`, wasm `weekRows(.., repeats)`.
- Produces: `CalendarMonths` props `repeats: Repeats | null` and `onDay?: (date: string) => void`; without `onDay` each day is a `<span className="cal-day …">` (same classes), not a button.

- [ ] **Step 1: Failing tests:** `CalendarMonths` without `onDay` renders no `button.cal-day`; with a `Repeats` whose `until` is a week from today, no `.repeat-day` after that date; the date card still selects a day on click (existing test keeps passing).
- [ ] **Step 2: Run** `cd web && pnpm vitest run src/editor` — fails.
- [ ] **Step 3: Implement** the prop changes above; update `editor.test.ts`'s `monthView` call.
- [ ] **Step 4: Run** `cd web && pnpm check` — passes.
- [ ] **Step 5: Commit** `Pass a repeat's span to the calendars (#49)`.

### Task 3: The Repeat menu shows the preview

**Files:**
- Create: `web/src/editor/RepeatCalendar.tsx`
- Create: `web/src/editor/repeatPreview.ts` + `repeatPreview.test.ts`
- Modify: `web/src/editor/RepeatField.tsx` (controlled: `text`, `onText`), `Menu.tsx` (`MenuList` renders the calendar after the items), `Scheduler.tsx` (repeat step, same), `TaskEditor.tsx` + `FieldControl.tsx` (fill `TypedRepeat`)
- Modify: `web/src/styles/app.css` (`.repeat-preview`)
- Test: `web/src/editor/RepeatField.test.tsx`, `pickers.test.tsx`

**Interfaces:**
- Consumes: `CalendarMonths` (read-only), `RepeatReading.days`, `EditorView.repeat_days`.
- Produces:
  - `TypedRepeat = { read: (text: string) => RepeatReading | null; onSubmit: (text: string) => void; current: Repeats | null; today: string }` (the field's label uses `reading.text`).
  - `previewRepeats(text: string, read: TypedRepeat["read"], current: Repeats | null): Repeats | null` in `repeatPreview.ts`: the typed reading's `days` when the trimmed text reads as a repeat, else `current`.
  - `RepeatCalendar({ repeats, today }: { repeats: Repeats; today: string })`: month title (from `monthView(..).title`, following `onShown`) over `CalendarMonths` with `compact`, `bucketFill={false}`, `selected={null}`, no `onDay`, opened on `repeats.from ?? today`'s month, years from `yearChoices`, week start from `calendarWeekStart()`. Wrapped in `<div className="repeat-preview">`; remounted (`key`) when `repeats.from` changes so it reopens on the new first month.

- [ ] **Step 1: Failing tests** in `repeatPreview.test.ts`: empty text → `current`; text reading as a repeat → its `days`; unreadable text → `current`; unreadable with `current` null → null. In `pickers.test.tsx`: opening the Repeat pill on a task that repeats shows `.repeat-preview`; a task with no repeat shows none until "every monday" is typed.
- [ ] **Step 2: Run** `cd web && pnpm vitest run src/editor` — fails.
- [ ] **Step 3: Implement** the interfaces above. CSS: `.repeat-preview .cal-day.repeat-day` is a filled `--accent` circle with white text (no dashed outline); `.repeat-preview` uses the compact day size (`--cal-row` 36px, as `.scheduler-compact`) and a top border separating it from the list. Check `contrast.test.ts` still passes (add the pair if it lists fills).
- [ ] **Step 4: Run** `cd web && pnpm check` — passes.
- [ ] **Step 5: Verify in the browser** (`cd web && pnpm dev`, mock backend): Repeat pill on a repeating task, typed "every 3 tuesdays until dec 31", 375px width, dark mode. Screenshot.
- [ ] **Step 6: Commit** `Show a repeat's days under the Repeat menu (#49)`.

### Task 4: Notes

- [ ] Add one line to CLAUDE.md's React frontend notes (Repeat menu preview: `RepeatCalendar`, `calendar::Repeats`); note "not yet checked on the phone: the preview's height with the keyboard up". Commit `Note the repeat calendar in CLAUDE.md (#49)`.
