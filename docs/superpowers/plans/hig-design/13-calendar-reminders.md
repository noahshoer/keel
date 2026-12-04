# Step 13: Calendar and reminder details

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Week start; what relative reminders mean without a time |
| Artifact | [TZkft7Mcmk6eMN8pVZ2FKh](https://claude.ai/artifact/TZkft7Mcmk6eMN8pVZ2FKh) |
| Plan | [2026-11-29-calendar-reminders.md](../2026-11-29-calendar-reminders.md) |

## Where to start in the code

- `web/src/editor/Scheduler.tsx` (calendar, `.cal-day`, `.scheduler-compact`)
- `keel_core::calendar` (month grid, first weekday)
- `web/src/editor/ReminderPicker.tsx`; `keel_core::reminders`, `keel_core::editor`
- `scripts/sim-checks/calendar-scroll.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the calendar shows past days at full strength and starts weeks on Sunday while dates read day-month; relative reminders ("10 min before") are offered on a task with no time.
- **Decisions:** week start from the locale or a setting; what a relative reminder means on an untimed task (the default reminder time, or hide those options).
- **Artifact:** the calendar with past days dimmed and Monday first; the reminders picker for an untimed task under each option.
- **Data rules (Rust tests):** first weekday (`keel_core::calendar`); which reminder options apply to a task (`keel_core::reminders` or `editor`).
- **Adversary focus:** the month view when today is the 1st or the last day; the deadline's compact calendar (`.scheduler-compact`); a task whose time is removed after it got a relative reminder.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-29: baseline (c41bf8e, simulator build rebuilt at that commit, iPhone 17, en-US).**
- New scenario `scripts/sim-checks/calendar-reminders.js` with `calendar-reminders-seed.js` (Inbox tasks "Zz13 timed" at 5 PM today and "Zz13 untimed" today with a leftover 10 min relative reminder; the scenario deletes both). It logs the weekday order, every on-screen day's state (other / past / today / chosen / repeat) with color, weight, background and opacity, one line per state, and each Reminders option with on / disabled. Each screen holds 5 s. Run: `cal@11 deadline@19 rem-timed@29 rem-untimed@39 end@50`.
- Light, `diag-logs/20261129-102324-calendar-reminders/`; dark, `diag-logs/20261129-102435-calendar-reminders-dark/` (the scenario with `data-theme = 'dark'` first). Weekdays `S M T W T F S`. The `plain` state covers the past days too: rgb(32,32,32) 600 light, rgb(232,232,232) 600 dark, the same as days ahead. Other-month days are `--cal-other` 400 (118 / 140). The deadline grid is `.scheduler-compact`, with 36 px cells against 40. Both tasks get the same five options, "At time of task, 10 / 30 min, 1 hour, 1 day before", and the untimed one shows "10 min before" on with nothing about 9 AM.
- Today is the 29th, so the month view with today on the 1st or the last day can't be reached in the simulator today. Tomorrow (Nov 30) is the last day; otherwise `keel-core` tests cover it.
- `sheets.js` (`diag-logs/20261129-102526-sheets/`): every close passes. Its last two lines (`end`, arrangements unchanged) fall after the `end@48` shot that copies the log, as on earlier runs. `calendar-scroll.js` (`…-102615-calendar-scroll/`): November 2026, top 3840, 32 weeks, steady. `layout-snapshot.js`: `diag-logs/20261129-102636-layout-snapshot/` (the layout baseline for the diff).
- The scenario's lines are awaited one at a time: un-awaited `check` calls on the reminders list came out of order and one was lost.

**Artifact (2026-11-29):** past days dimmed to `--cal-other` at 400 (4.54:1 light, 4.79:1 dark, not a decision); week start A region / **B a setting, Monday by default (recommended)** / C Monday fixed; untimed reminders A count from the all-day time and show it / **B day options at the all-day time, with a leftover row (recommended)** / C hide until there's a time.

**Decision (Noah, 2026-11-29):** week start B (a setting, Monday by default); untimed reminders B (day options at the all-day time, leftover row). Past days: Keel's gray (`--cal-other`, weight 400, 4.54:1 light / 4.79:1 dark), still tappable so back-dating works; Apple's unavailable gray (1.74:1 / 2.49:1) was shown and turned down. Then a conflict turned up: cd7e677 (2026-11-02) removed a past-day gray so that a past month scrolled into view still lights up. Noah's call: past days in the shown month take the darker `--secondary` gray (6.9:1 light) and stay bold; other months' days keep `--cal-other` at 400.

**Open items, in scope or not:**
- Step 11, the editor's hand-drawn check rows with no arrow keys: in scope for `ReminderPicker` only, since this step rebuilds its rows. `Scheduler`'s quick list and `editor/Menu.tsx` are out.
- Step 10, single-choice picker sheets closing without the slide: out (Reminders is multi-choice; nothing here adds a single-choice sheet).
- Step 12, Escape handled three ways: out unless the week-start setting adds a layer (option B uses Settings' existing menus, so it shouldn't).

**Built (2026-11-29), commits after the plan:** week start in keel-core (`calendar::week_start`, `weekday_from_number`, `settings::week_start_menu`); reminder choices (`editor::reminder_choices`, `DAY_REMINDER_PRESETS`, `leftover_label`, `reminders::offset_text_for`, weeks in `offset_text`); past days `.past` in `--secondary`, still bold; Settings → Appearance → "Start week on" (`web/src/editor/weekStart.ts`, localStorage `week-start` through `shell/devicePref.ts`); the Reminders picker on `reminderChoices` with step 11's `KIND.toggle` rows and `menuKey` arrow keys (not `MenuList` itself, which pulls focus off the custom field and closes on Tab). Open item from step 11: done for `ReminderPicker`.
- Learn-by-doing: Noah passed on `leftover_label`; written here.
- **Desktop changes too:** the same calendar, Settings row and picker rows at 900 px and up. The weeks now start on Monday by default everywhere, so `calendar-scroll.js`'s top moves from 3840 to 3800.

**Adversary (Sonnet, by reading):** (1) a chosen past day lost its on-fill text to the past rule's specificity, fixed (the rule now comes before `.other` and `.selected`); (2) a checked day choice couldn't be taken off with the all-day time off, fixed (only unchecked ones are disabled); (3) an unreadable all-day time read as "off", fixed (keel-core's default, `defaultAllDayTime`); (4) leftovers over a day but not whole days named the wrong day, fixed and tested; (5) a misplaced doc comment, fixed. Each has a test.

**Design review (Sonnet):** the leftover row was 36 pt, now 44 pt at 16 pt text (the × already had a 44 pt hit area on touch); the note under the choices is 13 pt and lines up with the rows. Not changed: the note's wording (as approved in the artifact) and a footer for "Start week on" (footers are per card; the Appearance card's footer belongs to sub-tasks).

**/simplify (reuse, efficiency on Haiku; simplification, altitude on Sonnet):** fixed: the unread `EditorView.reminder_labels`, the duplicated weekday mapping in core-wasm, shared "Start week on" values, `parse_time` reused, `leftover_label` on a date and time, the past-day rule ordered rather than excluded, one wasm call per task row (`reminderLabels`), memoized choices, a shared device-preference helper (`shell/devicePref.ts`; the three older copies in `showSubtasks.ts`, `completion.ts`, `theme.ts` are left as they are). Skipped: the picker reading the all-day time itself instead of the editor view carrying it (it would thread reminder settings through the app; a loading tick on first open is the cost); `has_time` vs a `needs_all_day` flag; `timed: bool` vs `&Task` in `reminder_label`; scoping the note's style to `.reminder-pop` (unscoped would change the label picker); the DatePicker tests pinning `week-start` instead of a prop.

**Verified (2026-11-29, final build 6e9999e):**
- `cargo fmt --all --check`, `cargo clippy --all-targets -D warnings`, the iOS clippy (`--profile clippy-ios --target aarch64-apple-ios`), `cargo test` (596), `pnpm check` (1777 tests), `scripts/check-bindings.sh`: all exit 0.
- Simulator, iPhone 17: `calendar-reminders-seed.js` + `calendar-reminders.js`, light `diag-logs/20261129-111457-calendar-reminders/` and dark `diag-logs/20261129-111612-calendar-reminders-dark/`: weekdays `M T W T F S S`; past days rgb(90,90,90) 600 light / rgb(168,168,168) 600 dark; other months 118 / 140 at 400; a past deadline picked keeps white (light) / #111 (dark) on its fill; the untimed task shows On the day / 1 day / 2 days / 1 week before with 9 AM, the leftover "10 min before · 8:50 AM" (44 pt) and the note; the 6 PM task shows the five offsets and "2 days before" as its own row; seeds removed. `sheets.js` (`diag-logs/20261129-111812-sheets/`, `end@52`): every close passes, arrangements unchanged. `calendar-scroll.js`: steady at 3800.
- Layout diff against the baseline: only Settings changes (one 44 pt row in Appearance, everything below 44 pt lower); Today, the task view and the add card are unchanged to the half pixel.
- Today on the 1st or the last day: not reachable in the simulator today (the 29th); keel-core's `past` is `date < today` and the Rust tests cover the month and year edges through `week_rows`. Tomorrow (Nov 30) is the last day if a run is wanted.

**Approved (Noah, 2026-11-29)** and squashed into one commit.

**Phone check (only the phone can show):** the Reminders sheet's arrow keys with a hardware keyboard and VoiceOver reading "Reminder choices" and each checkbox; "Start week on" and its Region name at the largest text size on 320 pt; the darker past days in sunlight against future days (the review noted the light theme's past gray is only weakly recessed, 6.9:1 vs 15:1, as chosen); the picker's first open of an untimed task (a tick with only the custom field).

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- A document-level Escape doesn't close the add card's pickers or the card. Only a key event inside `form.editor` does (`TaskEditor.tsx`). This is another case for step 12's Escape-stack item.
- `sheets.js`'s documented `end@48` copies the log before its last two check lines. Use `end@52`.
