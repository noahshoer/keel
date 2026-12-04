# Step 19: What the phone checks found

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-12-04) |
| Branch | `design/hig`, from 884ffb5 (step 18 and the phone check results) |
| Depends on | steps 1–18 |
| Severity | 🟠 Significant (1, 2: content out of reach; Settings wrong about notifications) · 🟡 Moderate (the rest) |
| Decision for Noah | none expected: each item restores what its step already decided. If one turns out to need a choice, it gets an artifact then |
| Artifact | none (bug fixes; screenshots before / after in the Log) |
| Plan | this file (one task per item below) |

## Where to start in the code

- 1, 5: `web/src/sheets/Sheet.tsx`, `.sheet` / `.sheet-body` in `web/src/styles/app.css`, `web/src/arrange/FilterSheet.tsx`, the chip row.
- 2: `web/src/settings/Settings.tsx` (`notification_permission`), `crates/src-tauri/src/notifications.rs`, the notification plugin's permission state on iOS.
- 3, 4: `web/src/taskview/MoreMenu.tsx` and the task view's •••; `web/src/screens/ViewMenu.tsx` / `ViewOptions.tsx`, `shell/useAnchoredPopup.ts` (outside taps), `gestures/long-press.ts`, the touch `user-select` rules in `app.css`.
- 6: `web/src/screens/headScroll.ts` and the top bar; step 18's `.icon-btn > *` transition.
- 7: `keel_core::page` (`PageGroup.count`, `drawn`), `views::card_shapes`.
- 8: the task view's Project field for a sub-task (`web/src/taskview/`), `TaskMove` in `keel_core::commands`.

## The step

From Noah's phone checks on 2026-12-04 (the index's "Phone check results").

1. **Bad (step 10):** at the largest text size, a picker or sheet taller than the screen doesn't scroll, so its lower part is out of reach.
2. **Bad (step 7):** with Keel's notifications off in iOS Settings, Keel's Settings shows no footer about it and "Task reminders" stays on.
3. **Step 11:** a long press on the task view's ••• selects text instead of opening the menu.
4. **Step 11:** with a list page's ••• menu open, a tap outside acts on the list instead of only closing the menu.
5. **Step 12:** in the filter sheet the whole sheet scrolls, not only the chip row.
6. **Step 18:** with a list scrolled so the title has collapsed, letting go of a pressed header button flashes the title back to full size.
7. **Step 8:** a section heading's count ignores "Show sub-tasks in lists" (counts top-level only); Browse's count follows it.
8. **Step 17:** a sub-task can only be moved to another project once "Show sub-tasks in lists" is on (Move lives on list rows).

Each: reproduce first (simulator, browser preview or a unit test; say how), failing test, fix, commit.

## Log

**2026-12-04: set up** from the phone check results (index, commit 884ffb5). Out of scope: the 8 VoiceOver and hardware-keyboard checks Noah didn't run (still open); the theme control at the largest text size and rotation (Noah: fine as they are).

**2026-12-04: built (subagents for 1/5, 3/4 and 7, each reviewed; one commit per item):**
- 7 fixed (89a17de, binding 3f…): a section heading's count used `cards.len()` while Browse used `drawn(cards, mode)`; both use `drawn` now (Rust test fails first: 1 vs 3).
- 3 fixed (3422bfe): `.tv-sheet` was missing from the touch no-select rule (the view isn't a `.sheet`); added, with its own fields still selectable (`noSelect.test.ts`). A long press now selects nothing; whether it then opens the menu is a phone check.
- 4 fixed (3422bfe): `useAnchoredPopup` closed on an outside tap but let it through. Menus (`AnchoredMenu`, `ActionPopup`) now take that tap (the click, or on touch the one click after the touchstart; not after a scroll), only the topmost popup; plain anchored popups (Move to…, the filter popover, the name and move prompts) still pass it on. Tests in `useAnchoredPopup.test.tsx`, `AnchoredPopup.test.tsx`.
- 5 fixed (2d89de7, 9b331e8): the chip row scrolled inside a vertically scrolling body and a diagonal drag moved both, or the sheet's swipe took it: the row pans only sideways (`touch-action: pan-x`) and the swipe skips a drag starting in a row that scrolls sideways (`sheetClose.test.ts`).
- 1 not reproduced: in the browser preview (375×667, 53 px root) and on the iPhone 17 simulator at AX5 (`diag-logs/20261204-104859-sheet-probe/`), every picker sheet and Sort either fits or scrolls its body (Reminders needs 3 px). Hardened anyway (2d89de7): the sheet's box is `overflow: clip; overscroll-behavior: contain` and its grabber / title row `touch-action: none`, so a drag there can't move the page under it (`sheetScroll.test.ts`). Asked Noah which pop-up didn't scroll.
- 2 not reproducible here: the simulator can't be put in the "denied" state without the system prompt. Settings swallowed a failed `notification_permission` silently; now Rust logs the state it read (or the error) and Settings logs any failed read to the diagnostics log (76c53b9). Needs Noah to reproduce with Diagnostics logging on; then `scripts/diag.sh` (read-only) pulls the log.
- 6 not reproduced: on the simulator with a 24-task project scrolled until the title collapsed, a press and release on View options and the page ••• left the header's `--head-collapse` / `--title-move` at 1 for 600 ms after (`diag-logs/20261204-105146…`, seed removed after). Asked Noah for exact steps.
- 8: a sub-task already moves from its own view (open it from the parent; its Project field moves it). The gap is that sub-task rows inside a task view have no long-press menu (with Move to…) as list rows do. Asked Noah whether to add it.
- 8 built (Noah: "add it", 06d6e2b): a sub-task row in the task view opens the list rows' own menu (`TaskMenu`: Add sub-task, Streak, Move to…, Delete) on a long press or right click, through the same `long-press.ts` (`.tv-sub` added to its rows) and `MovePicker`; the card provides `LocationsContext` so Move to… lists projects; a `ROW_PRESS` ends the sheet's drag and swipe back; the row is highlighted while its menu is open (`.tv-card` clips the list rows' page dim). Four tests in `taskview.test.tsx` (right click → Move to… Home dispatches `task_move`; long press opens, Escape closes; a tap still opens the sub-task; Delete removes the row). `pnpm check` 1900. Browser preview at 1100 px: the menu opens under the row.
- Gate (`diag-logs/step19-verify.txt`): fmt, clippy (and iOS), `cargo test` (keel-core 443), `pnpm check` (1896), bindings after regenerating `PageGroup.ts`: all exit 0.

**Item 2 on the phone (2026-12-04):** Noah turned Diagnostics on, turned Keel's notifications off in iOS Settings and opened Keel's Settings; `scripts/diag.sh` (read-only) pulled `diag-logs/20261204-114247-phone-diag.log`: `[notifications] permission state: granted`, then `denied` on the next open, no failed read. So the read works and the blocked footer shows; Noah: "it's not obvious it's a problem". A visual decision, so an artifact: [options](https://claude.ai/artifact/JmXXSvWWVuV8iSgpYWFqLd) A **a red-tinted warning inside the card with "Open iOS Settings", the switch shown off and the reminder rows dimmed, the saved choice kept (recommended)** / B the same warning, switch and rows left as they are / C the switch row reads "Blocked ›" (opens iOS Settings), footer kept, rows dimmed. **Decision (Noah, 2026-12-04): A** (asked "A and B"; the two differ only on the switch, and Noah picked A's: shown off, rows dimmed). Built next: the warning inside the card with "Open iOS Settings" (iPhone only), the switch off and not turnable on while blocked, the reminder rows dimmed, the saved choice untouched.

**Item 2 built (Noah's A):** the warning in the Notifications card (`.setting-warning`) with "Open iOS Settings" on the iPhone (new `open_app_settings` command → keel-ios `openAppSettings`, `UIApplication.openSettingsURLString`); the switch reads off and is disabled, the rows dim and go inert, the saved setting is never written; the gray blocked footer is gone (`settings/rules.ts` `remindersShown`, `blockedWarning`; tests in `rules.test.ts`, `settings.test.tsx`, `platform.test.ts`). `pnpm check` 1906, cargo test, both clippy, bindings: exit 0. The Swift call is compiled (iOS clippy), not yet run on the phone.

**Item 1 found (Noah, 2026-12-04):** the pop-up was the page's ••• menu at the largest text size, not a sheet. Cause: `useAnchoredPopup` closes on any scroll, listening in the capture phase, so the menu's own scroll (it's capped at 360 px, `.menu`) counted too. Fixed: a scroll inside the popup is ignored (test in `useAnchoredPopup.test.tsx`).

**Item 6 (Noah, 2026-12-04):** the flash is on Back from a list only. On the simulator, sampled every frame across Back on a 24-task project with the title collapsed: the outgoing page's still copy (`.view-ghost.pop`, opaque `--page`) keeps the collapsed header (collapse 1, 24 pt title) for its whole slide, and Browse's header is right from its first frame. Not reproduced; a fast screenshot loop (~0.47 s a frame) is too slow for the 0.36 s slide, and ffmpeg isn't installed. Asked Noah for a screen recording.

**Phone (Noah, 2026-12-04):** the blocked-notifications warning (item 2) and the page ••• menu scrolling at the largest text size (item 1) are good on the iPhone. Item 6 (the title flash on Back) waits for a screen recording.

**Item 6 found from Noah's screen recording (2026-12-04):** frames pulled with AVFoundation (no ffmpeg; a Swift script in the scratchpad) at 1/60 s across Back: for three frames before the slide, the outgoing page's copy had no back button, the title sat unshifted at the left and the list showed through the header. Cause: App took the copy (`ghost`) in a `useEffect` after `view` changed, so React had already redrawn the header for the new view (back button gone, `.view-head:has(.back-btn)` shift gone, the list reset) with only the held title left. Fix (65a6e1a): `setView` takes the copy before it sets the view (`requested` kept in step by an effect for the wide layout's own correction, which uses the raw setter during render). Test in `App.test.tsx` (fails first): Back's copy has Home's back button and title. `pnpm check` exit 0.

**Item 6, second recording (Noah, "sort of"):** the back button and title now held, but for four frames before the slide the list showed through the copy's header. Cause: the header and its fade paint with `--page-bg`, set on `.main`; the copy hangs on `.app`, outside `.main`, so its header was transparent. Fix: `ghost()` copies `.main`'s computed `--page-bg` onto the copy (test in `ghost.test.ts`, fails first). Browser preview at 375: the copy's header is `rgb(26, 26, 26)`, as the live one.

**Phone (Noah, 2026-12-04):** the Back flash is gone. Still to confirm on the phone: a tap outside a menu only closes it (4), no text selection on a long press in the task view and whether that press opens the ••• menu (3), the sub-task row menu with Move to… (8).

**2026-12-04: approved** by Noah; squashed into one commit on design/hig.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
