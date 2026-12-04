# Step 17: Leftovers from steps 10–13, and the grey parent card

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig`, from 281faf3 (step 16) |
| Depends on | steps 10–16 |
| Severity | 🟡 Moderate (A, a card that doesn't say where it's from) · 🟢 Minor (B–D, behavior and code health) |
| Decision for Noah | A only: B, the head left out on project pages (2026-11-29) |
| Artifact | A only: [options](https://claude.ai/artifact/MMY4jJjLjVnPY1qhLYFAkr). B, C and D change no look: no artifact; the simulator layout diff stands in for one |
| Plan | [2026-11-29-leftovers.md](../2026-11-29-leftovers.md) (B–D; A once picked) |

## Where to start in the code

- A: `keel_core::views::{cards, card_shapes, root_where}` (`CardMode::Heads` / `Grouped` walk across projects; `TopLevel` stops at the project), `keel_core::page::{page_mode, page_cards}`; drawn by `CardHead` in `web/src/lists/CardList.tsx`.
- B: `web/src/shell/focus.ts` (`useEscape`), `shell/useAnchoredPopup.ts`, `sheets/Sheet.tsx`, `arrange/SortSheet.tsx` (`DirectionMenu`), `arrange/FilterSheet.tsx`, `editor/TaskEditor.tsx`, `editor/Scheduler.tsx`, `taskview/TaskView.tsx`, `settings/Settings.tsx`, `screens/PageEdit.tsx`, `shell/NameForm.tsx`.
- C: `sheets/Sheet.tsx`, `sheets/sheetClose.ts`, `editor/PickerFrame.tsx`, the single-choice pickers (Priority, Repeat, the Date sheet's quick dates, Project); `useDialogFocus` in `shell/focus.ts`.
- D: `keel_core::editor` (`EditorView`, `editor_view`), `editor/ReminderPicker.tsx`; `lists/showSubtasks.ts`, `lists/completion.ts`, `shell/theme.ts` onto `shell/devicePref.ts`.

## The step

- **A. The grey parent card from another project** (index, "Bugs found along the way"). A sub-task moved on its own to another project keeps its parent. On that project's page, when the page has a filter (`CardMode::Heads`) or "Show sub-tasks in lists" is on (`Grouped`), the card is headed by the parent, a grey context head that says nothing about which project the parent is in. Without a filter the same page (`TopLevel`) already lets the sub-task head its own card. Decision for Noah (artifact: 2–3 options at 375 pt, light and dark, over the step 14 tab bar).
- **B. One Escape order for every layer** (step 12's proposal, step 13's add-card case). One topmost-layer stack: each layer registers as it opens, and Escape closes only the top one. Every handler below moves onto it. No visual decision.
- **C. Step 10 leftovers.** A pick in a single-choice picker sheet closes with the same slide as Done (`sheetClose.ts`), and Reduce Motion skips it as Done does. Sheets keep Tab and Shift+Tab inside them on a narrow desktop window. No visual decision.
- **D. Step 13 leftovers.** The editor view carries the all-day time and the Reminders picker reads it from there. `showSubtasks.ts`, `completion.ts` and `theme.ts` use `shell/devicePref.ts`, keys and defaults unchanged. No visual decision.

### Escape handlers today (B)

From `grep -rn Escape web/src` at 281faf3, excluding tests.

Layers (something that's open over the page):

| Where | How | What it closes |
|---|---|---|
| `shell/useAnchoredPopup.ts` | document `keydown` | the popup: ActionPopup, TaskMenu, ViewOptions, SortSheet's DirectionMenu, MovePicker, MovePrompt, NewNamesPopup, ArrangePanel's desktop popover |
| `shell/focus.ts` `useEscape` | document `keydown` | used by `sheets/Sheet.tsx` (filter, sort, the task view's picker sheets) and `taskview/TaskView.tsx` (its placed popover or ••• menu, while `popoverOpen`) |
| `arrange/SortSheet.tsx` `DirectionMenu` | `onKeyDown` + `stopPropagation` | the direction menu, so the sheet's document listener never sees the key |
| `editor/Scheduler.tsx` | `onKeyDown` on its `PickerFrame` + `stopPropagation` | the Date / Deadline picker, not the editor |
| `editor/TaskEditor.tsx` | `onKeyDown` on `form.editor` | the new-names prompt, else the open picker, else the card; only a key inside the form reaches it |
| `settings/Settings.tsx` | `onKeyDown` on the scrim | an open menu or InfoTip, else the screen |
| `arrange/FilterSheet.tsx` | the filter field's `onEscape` (`leave`); the name field's `onKeyDown` + `stopPropagation` | the sheet; the "Save as filter" name field only |
| `shell/NameForm.tsx` | `onKeyDown` on the form | the sidebar / Browse add or rename form |
| `screens/PageEdit.tsx` | the name field's `onKeyDown`; the filter field's `onEscape` | the header's in-place edit |
| `shell/MenuList.tsx` | `menuKey`: Tab is "close" | the menu (Tab, not Escape; listed because it closes a layer) |

Field-only (clear or cancel what's typed, no layer): `shell/Sidebar.tsx` (search field clears), `screens/SearchPane.tsx` (query clears), `screens/SectionBlock.tsx` (section rename and add, twice), `editor/HighlightedTitle.tsx` (`onEscape` prop, used by `FilterField`).

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-29: set up.** Started from 281faf3 on `design/hig`. Open items:
- Bugs: the grey parent card (A). In scope.
- Step 13 found: the add card's document Escape (B), the picker's all-day time and the three localStorage wrappers (D). In scope.
- Step 10: the single-choice pick's slide and the Tab trap (C). In scope.
- Step 12 / 13: the add card's Escape cases are B itself. In scope.
- Step 11's phone check, VoiceOver "landing back on the •••" after a menu closes: in scope only as far as B changes where the focus goes back to (it shouldn't); stays a phone check.
- Steps 8 and 9's phone checks name the drawer, which Browse replaced in step 14: reworded in the index.
- Step 15's "Found" line about the shared popup ("Taken up as step 16"): struck.

**A reproduced (2026-11-29).** Baseline build at 281faf3 on the iPhone 17 simulator. `leftovers-seed.js` adds projects "Zz17 Home" and "Zz17 Errands", "Zz17 Plan the party" in Home with the sub-task "Zz17 Buy balloons" moved on its own to Errands (`task_move`; it keeps its parent), "Zz17 Return library books" in Errands, and the filter `Zz17` on the Errands page. Errands then draws a grey head "Zz17 Plan the party · 0 of 1" (box 16,198 370×34) and "Buy balloons" itself doesn't show (`diag-logs/20261129-200006-repro-a/errands.png`). Cause: on a project page with a filter (`page_mode` → `Heads`) or "Show sub-tasks" (`Grouped`), `card_shapes` walks to the root across projects; `TopLevel` (no filter) stops at the project. The head is a `div` titled "Open task" with no role; VoiceOver reads its text.

**A artifact (2026-11-29):** [options](https://claude.ai/artifact/MMY4jJjLjVnPY1qhLYFAkr): A the parent's project named on the head; **B the head left out on project pages (recommended)**, the walk stopping at the project as `TopLevel` already does; C the head named and the sub-task listed under it. Waiting for Noah.

**A decision (Noah, 2026-11-29): B**, the head left out on project pages. Built (tests first): `views::card_shapes` takes `within_project`; on a project's page (`page::draw`, `PageKind::Project`) every walk to a card's head stops at the project, as `TopLevel` already did, so with a filter (`Heads`) or "Show sub-tasks" (`Grouped`) a sub-task moved alone heads its own card. Today, Upcoming, labels, filters, Search and `views::cards` (wasm) keep walking across projects. The page's counts (`count_cards`, Browse) use the same walk. Rust tests: `page::tests::a_sub_task_moved_alone_heads_its_own_card_on_its_project_page` (Heads, Grouped, both), `…a_parent_from_another_project_still_heads_a_card_outside_project_pages` (Today). No UI change: the card's markup is the existing task row, so no layout keys move. Widths: the same at 700 px and below, 701–899 px and 900 px and up (it's which card a task sits in, not how a card is drawn).

**Baseline (281faf3, fresh simulator build):** `layout-snapshot.js` 2882 lines (`diag-logs/step17-before-layout.log`), `sheets.js` 124 checks, `menus.js` 25, `quick-add.js` 16, `calendar-reminders.js` 140 after its seed; no FAIL.

**Built (2026-11-29), one commit each:** D2 55f5862 (the three wrappers on `devicePref`); B e332779 (`shell/layers.ts`: one capture-phase Escape stack; the anchored popups, Sheet, PickerFrame's placed popover, the add card, Settings, FilterSheet's name field and the task view's ••• / streak popovers are layers; SortSheet's and the Scheduler's `stopPropagation` and the task view's `useEscape` are gone); C 45c4700 (single-choice picks close through the Sheet's `closer`; `sheets/tabTrap.ts` keeps Tab in a sheet); A f5fd72c; D1 fb261d8 (`EditorView.all_day_time`, `editor/allDayTime.ts`, the Reminders picker reads the view); scenario f93dcc9 (`leftovers.js`). Not moved onto the stack (they act only on a key inside them): NameForm, PageEdit, the Sidebar search, SearchPane, SectionBlock, HighlightedTitle's `onEscape`. Differences from 281faf3: Escape anywhere reaches the add card and its pickers (the step 13 fix); placed Priority / Labels / Reminders popovers close on Escape by themselves (before, only through the add card).

**Adversary (Sonnet), fixed in 809fb07 with a failing test first:** (1) Tab in a menu portaled out of a sheet (SortSheet's direction menu) jumped to Done: the trap now ignores keys from outside the sheet's element; (2) a second tap during a single-choice sheet's slide picked again (two saves): the sheet goes `inert` as its close starts; (3) with an inline desktop add card open, Escape in a field outside it (the Sidebar search, a rename form) closed the card instead of acting in the field: a layer can name its element and the add card leaves keys in outside fields to them; (4) Escape ending an IME composition closed the top layer: ignored now; (5) a failed Settings save still moved the editors' all-day time: it moves after the save. Held: A's walk with grandchildren, cycles, Inbox and the counts; the stack order (no two layers open in one commit), StrictMode, the sub-task editor inside the task view, the desktop filter popover's Escape, the all-day store's races.

**Simulator, first pass after the build (C failed there):** a pick on a task whose priority was a "+ Priority" pill turned the pill into a row, remounting the Menu and its sheet mid-slide; the slide's pending `onClose` was cancelled with it and the task view's picker state reopened a fresh sheet. Fixed in 56a9792 (a sheet taken away mid-close still calls `onClose`, once; tests in `sheetClose.test.ts`); the seed gives the scenario's task Priority 2 so the slide check opens from a field row.

**/simplify (Haiku reuse and efficiency, Sonnet simplification and altitude), b98049b and f14aa9c:** one `allDay` prop (`string | null | undefined`) for the Reminders picker instead of two; the task view's ••• menu (`MoreMenu`) is a layer itself, and the view's own layer is only for the streak popovers (they have no close prop); `onEscape` plainly optional in FilterField / HighlightedTitle; `Placed` doesn't take `closer`; the all-day store reads in an effect; `layers.ts` uses the shared `FIELD` (`gestures/sheet.ts`); one `SheetCloser` type. Skipped: a context instead of the `closer` ref (two pickers; the ref is the Sheet's existing mechanism); folding `within_project` into `CardMode` (a type the UI shares; a bool at two call sites); non-modal as every layer's default (the add card is the only one); an id map for `root_where` (the scan predates this step); Tab stops computed only at the edges (negligible); `tabTrap.ts` beside `focus.ts` (placement); the Reminders picker's arrow-key loop (step 13 code); a shared helper prelude for scenarios (outside this step); `useLayer(naming)` without `saveable` (naming can stay true once the query stops being saveable).

**Design review (Sonnet, screenshots):** A matches option B in light and dark: "Buy balloons" is an ordinary row, the same height, circle, type and card spacing as "Return library books"; the grey head is gone. Two shots were mistimed (the ••• menu shot before it opened, the pick shot before the tap); `leftovers.js` re-spaced (Escape at T 16.2, the pick at T 19.2), and every hold now comes before its shot: the ••• menu is open in `tv-menu`, and `pick` (about 0.8 s after the tap) shows the sheet gone and Priority 3 saved. Shots land on whole seconds, so a 0.3 s slide isn't caught on purpose; the `[check]` line 60 ms after the tap reads `translateY(100%)` with the 0.3 s transition. Noted, not this step: the sort direction menu overlaps the sheet's "Group under headings" label (step 16's placement above near the bottom); the add card's last pill clips under the send button (existing).

**Verified (2026-11-29) on f14aa9c plus the re-spaced scenario:**
- `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, the iOS clippy (`--profile clippy-ios --target aarch64-apple-ios`), `cargo test` (keel-core 442), `pnpm check` (1879 tests), `scripts/check-bindings.sh`: each exit 0 (`diag-logs/step17-verify.txt`, `step17-pnpm-check.txt`, `step17-bindings.txt`).
- Layout diff against 281faf3: 2876 boxes, 0 differences (`diag-logs/step17-layout-diff.txt`; A changes no markup, so no keys were renamed).
- Simulator, final build: `leftovers.js` after its seed, light and dark, 25 checks each, no FAIL (`diag-logs/20261129-204447-leftovers/`, `20261129-204537-leftovers-dark/`): A's card; Escape on the body closes the sort direction menu and leaves the sort sheet, then the sheet; the ••• menu and leaves the task view (focus back on the •••); the add card's Priority picker and leaves the card, then the card; the Priority sheet slides (60 ms: `translateY(100%)`, 0.3 s) and is gone by 500 ms, P3 saved; cleanup leaves no Zz17 projects. Also `sheets.js` 124, `menus.js` 25, `quick-add.js` 16, `calendar-reminders.js` 140 after its seed, `top-bar.js` 40 after its seed, `navigation.js` 34 after its seed: no FAIL.
- Browser preview: at 800 px (701–899) Tab from the sort sheet's last control wraps to Reset and Shift+Tab back, Escape closes it; at 1100 px Escape closes the sort popover, the add card's picker (card stays) then the card, and Escape in the sidebar search leaves the add card open; 320 pt at the 53 px root size: the sort sheet fits (320×560, no sideways scroll), its title squeezed as noted in step 10.
- VoiceOver names on A's card: the moved sub-task is a task row ("Complete Zz17 Buy balloons"); the grey head and its "Open task" div are gone on project pages.

Widths: A changes which card a task sits in on project pages, at every width; B, C and D change no look. 700 px and below: sheets slide on single-choice picks and keep Tab; 701–899 px: the same (sheets); 900 px and up: popovers, unchanged except Escape order (the add card on a document Escape; placed pickers close themselves).

**Phone check:** the single-choice slide under a real finger (and that a second tap during it does nothing: `inert`); Tab and Shift+Tab with a hardware keyboard in a sheet; Escape from a hardware keyboard over the add card and its pickers; VoiceOver after a menu closes landing back on the ••• (step 11's item, unchanged by B); A with real data (a sub-task moved alone, on a filtered project page and with "Show sub-tasks" on).

**2026-11-29: approved** by Noah; squashed into one commit on design/hig.

### Found elsewhere

- The sort direction menu, placed above its button near the bottom of the sort sheet, covers the sheet's "Group under headings" label (step 16's placement).
- The Sidebar search's Escape didn't clear the field in the browser preview, with or without an add card open (a synthetic event; may be the test, not the field).

Problems noticed during this step that belong to another step or a new issue.
