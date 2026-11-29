# Step 13: Calendar and reminder details

**Goal:** Do what Noah picked on 2026-11-29. Past days in the calendar use Keel's gray and stay tappable. Settings gets "Start week on", Monday by default. A task with no time gets day-based reminder options at the all-day time, and a reminder left from a removed time shows as its own row. Artifact: https://claude.ai/artifact/TZkft7Mcmk6eMN8pVZ2FKh (v2; its "Apple's gray" pane was turned down).

**Global constraints:** see `hig-design/process.md`. Data rules live in keel-core with Rust tests and reach the UI through wasm or IPC. TypeScript never decides which day starts the week, whether a day is past, which reminder options a task gets, or when an untimed reminder fires. Screen rules go in plain `.ts` with Vitest. Reuse what's there: `CalendarMonths`, `Scheduler`, `ReminderPicker`, `PickerFrame` / Sheet, Settings' `Menu` with `SettingMenu`, and `MenuList` / `menu.ts`. Step 10's sheets and step 11's menus stay as they are. Sizes go in rem (px/17), and `px-baseline.json` is edited by hand. Touch targets are 44 pt, and new text colors pass contrast.test.ts. Respect Reduce Motion. **Desktop changes too:** the same calendar, Settings row and picker rows show in the 900 px layout.

**Review focus:** the month view when today is the 1st or the last day, and on the year's first and last day. The deadline's compact calendar. A selected past day (its fill wins over the gray). A task whose time is removed after it got "10 min before", and one whose time is added after it got "2 days before". The all-day time set to "No reminder". A region that starts the week on Saturday. A week-start change while the picker is open (it applies the next time it opens). VoiceOver names of the new rows.

## Tasks

1. **keel-core: week start** (Rust tests first, `calendar.rs`)
   - `WeekStart { Monday, Sunday, Saturday, Region }` parsed from the saved string (unknown or missing → Monday). `week_start(saved, region_first_day: u8) -> Weekday`: Region keeps only Saturday (6) and Sunday (7) from the device and turns anything else into Monday. That rule moves here from `locale.ts`. Tests: each choice, Region with 1 / 6 / 7 / 0 / 9, a missing or garbled saved value.
   - `week_start_menu(saved, region_first_day) -> SettingMenu`: Monday / Sunday / Saturday / "Region (Sunday)", and the button's text is the choice. Test: the text and selected for each choice, and the region name for 1, 6 and 7.
   - wasm: `weekStartDay(saved, regionFirstDay) -> number` (1–7, what `monthView` takes) and `weekStartMenu`. `web/src/core` re-exports them.
2. **keel-core: reminder options** (Rust tests first, `editor.rs` and `reminders.rs`)
   - `offset_text` learns whole weeks ("1 week before"). Test.
   - `reminder_choices(has_time: bool, all_day: Option<NaiveTime>, drafts) -> ReminderChoices { presets: Vec<ReminderChoice { minutes, label, hint, on }>, usable: bool, note: Option<String>, others: Vec<ReminderOther { index, label }> }`.
     - A timed task gets today's five options with no hints.
     - An untimed task gets "On the day", 1 day, 2 days and 1 week before, each hinted with the all-day time ("9 AM"), plus the note "No time set: on the day at 9 AM, the all-day reminder time in Settings."
     - With the all-day time off, the options aren't usable and the note says so.
     - `others` holds the drafts that aren't one of the shown options (absolute ones and leftover offsets) with their labels. An untimed leftover reads "10 min before · 8:50 AM".
     - Tests: timed, untimed, all-day off, a leftover 10 min on an untimed task, a leftover 2 days on a timed task, an absolute reminder, two drafts with the same offset.
   - The reminder text matches whether the task has a time: offset 0 on an untimed task reads "On the day", in `EditorView.reminder_labels` and in the task view. Test in `editor_view` tests.
   - wasm: `reminderChoices(hasTime, allDay, drafts)`. `reminderPresets` goes once nothing calls it.
3. **Calendar: past days** (`CalendarMonths.tsx`, `app.css`)
   - A cell with `past` gets `.past`. `.cal-day.past` uses `--cal-other` at weight 400. A selected or today cell keeps its own look. Vitest: a past cell has `.past`, and a selected past cell still shows `.selected`. contrast.test.ts lists `.cal-day.past` on `--bg` in both themes.
4. **Week start** (`locale.ts`, new `editor/weekStart.ts`, `Scheduler.tsx`, `Settings.tsx`)
   - `regionFirstDay()` in locale.ts only reports what Intl says (raw 1–7, 7 when it's unknown). `savedWeekStart()` / `saveWeekStart()` read and write localStorage `week-start`, per device and wrapped in try/catch, like `showSubtasks.ts`. Scheduler opens with `weekStartDay(savedWeekStart(), regionFirstDay())`. Vitest: save and read, and storage that throws.
   - Settings → Appearance → "Start week on", a `Menu` row from `weekStartMenu`. Vitest: it shows Monday, and picking Sunday saves it.
5. **Reminders picker** (`ReminderPicker.tsx`, `FieldControl.tsx`, `TaskEditor.tsx`)
   - It takes `hasTime` (from `EditorView`: `shown.time`) and fetches the all-day time with `get_reminder_settings` when it opens. Until that arrives it uses the default 9 AM through core. The rows come from `reminderChoices`: a hint on the right, the note under the options, `others` as rows with × (as now).
   - Step 11's open item: the option rows become `MenuList` toggle rows (one check style, arrow keys). Vitest: untimed rows and note; a leftover row with ×; arrow keys move between options; all-day off disables them.
6. **Scenario and verify**
   - `calendar-reminders.js` logs `.past` states, the Settings row, and the new rows. The seed adds an untimed task with a "2 days before" and a time added later.
   - Layout diff against `diag-logs/20261129-102636-layout-snapshot/` (rename old keys first). Run `calendar-reminders.js` light and dark, `sheets.js` and `calendar-scroll.js`.
   - Adversary (Sonnet) and design review (Sonnet). /simplify. fmt, clippy (also the iOS target), cargo test, pnpm check, check-bindings.
