# Step 10: One sheet anatomy

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-27) |
| Branch | `design/hig` |
| Depends on | none (do before 12 and 15) |
| Severity | 🟡 Moderate |
| Decision for Noah | Done trailing, or × leading like the task view |
| Artifact | [one sheet anatomy](https://claude.ai/artifact/PRFqxydweKYwgKYcKAJhBr) |
| Plan | [2026-11-27-sheet-anatomy.md](../2026-11-27-sheet-anatomy.md) |

## Where to start in the code

- `web/src/arrange/FilterSheet.tsx`, `SortSheet.tsx`, `ArrangePanel.tsx`
- `web/src/taskview/TaskSheet.tsx` (the sheet to match)
- `web/src/gestures/sheet-rules.ts`, `sheet.ts`, `pan.ts` (drag rules, `--kb`, `--vv-h`)
- `web/src/editor/popover.ts`, `pop.ts` (`placePopover`, picker placement); `ReminderPicker.tsx`, `Scheduler.tsx`
- `.arrange-sheet` in `app.css`; `scripts/sim-checks/arrange-today.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the filter and sort sheets have no grabber, no Done and no scrim, while the task view's sheet has a grabber, scrim and swipe-down; pickers run to the bottom edge and only close on a tap outside; the Reminders picker covers the sheet's title.
- **Artifact:** one sheet anatomy (grabber, title row with Done or ×, scrim, detents) applied to the filter sheet, the sort panel and a picker, in two variants: Done on the trailing side, or × leading like the task view.
- **Plan outline:** a shared `Sheet` component and its rules module (reusing `sheet-rules.ts` for the drag), adopted by `FilterSheet` and `SortSheet`; pickers keep inside `env(safe-area-inset-bottom)`; Escape closes the open picker or sheet on desktop.
- **Tests:** Vitest for the sheet's close paths (Done, scrim, Escape, swipe past the threshold via the existing `panCommits` rules); `arrange-today.js` closes the sheet by swiping.
- **Adversary focus:** the keyboard up under the filter sheet (`--kb`, `--vv-h`); a sheet opened while the drawer is closing; Reduce Motion; the desktop popover form of the sort panel, which must stay a popover.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-27: started from bc7731c. Layout baseline from a fresh simulator build: `diag-logs/step10-before-layout.log` (iPhone 17 sim, 3163 boxes). New scenario `scripts/sim-checks/sheets.js` (e7cb867; changes no data, checks Today's arrangements are unchanged): opens Today's filter sheet (keyboard up, then down), the sort panel, and the task view's Reminders and Date pickers; logs each one's boxes and anatomy and tries swipe down, scrim and Escape. Run: `scripts/sim-check.sh <udid> scripts/sim-checks/sheets.js filter-kb@10 filter@16 sort@25 reminders@35 date@43 end@56`. Baseline: `diag-logs/step10-before-sheets/`. Findings confirmed: no grabber and no Done / × on filter or sort; a swipe down closes neither; the Reminders picker sits at 293–596 pt over the task view's head (302–362) and title (366–395); Escape doesn't close either picker (only the backdrop does). Not confirmed: pickers running to the bottom edge (Date ends at 760 of 874, Reminders at 596; may still happen with taller pickers or the keyboard up). The simulator does show a software keyboard: with it up the filter sheet sits on it (`--kb` 328 px, `--vv-h` 546 px, sheet 305–546), so the Open item about the filter sheet over the keyboard can be checked here, though the phone stays the final word.
- Open items picked up: the filter sheet over the phone keyboard (CLAUDE.md); step 2's "Escape doesn't close the add card" sits next to the picker Escape work and gets looked at during the plan.
- 2026-11-27: artifact published ([link](https://claude.ai/artifact/PRFqxydweKYwgKYcKAJhBr)): filter, sort and Reminders picker, today vs A (Done trailing, Clear / Reset leading) vs B (× leading like the task view), light and dark. Recommended A. Status `deciding`.
- 2026-11-27: **decision: A, Done trailing** (Noah). Clear / Reset lead, title centred, Done trails, on the phone sheets and the desktop popovers alike. Plan: [2026-11-27-sheet-anatomy.md](../2026-11-27-sheet-anatomy.md). Status `planned`.
- 2026-11-27: **implemented** (status `in progress`), one commit per task: a72b729 vertical pan (`axis: "y"`, `holdPending`, `panHolds`); 097294c the shared sheet (`web/src/sheets/Sheet.tsx`, `sheetClose.ts`: grabber, Clear / Reset leading, title, Done trailing, 20% scrim, swipe down through `installPan` + `panCommits`, slide off then `onClose` once, Reduce Motion instant, no swipe at 900 px and up; `swipe.ts` counts `.sheet` as in a sheet, so no drawer or Search swipe there); 4d10e40 filter and sort on it (the desktop popover gets the same title row and keeps its place; Reset reads "Reset" with the name "Reset to default"); 6ab330b the task view's field pickers (Date, Deadline, Reminders, Priority, Repeat, Project, Labels) draw through `web/src/editor/PickerFrame.tsx`, a sheet over the view on the phone layout and the placed popover elsewhere; the add card and the sub-task editor keep their keyboard pickers; Escape closes the task view's open popover or ••• menu; placed popovers keep clear of `--safe-bottom`. The task view's own sheet is unchanged (`sheet.test.ts` untouched and passing). Desktop: the sort / filter popover's title row (Clear / Reset, title, Done at 17 pt) and Escape on pickers; nothing else.
- 2026-11-27: **adversary** (Sonnet). Fixed, each with a failing test first: (1) a flick on the Date picker's month / year wheel (or the time wheel) dragged the sheet and could close it: wheels now mark themselves `data-pan-own` and the sheet's swipe leaves them alone; (2) the sheet is `role="dialog"` but focus stayed behind it: it now takes focus as it opens (unless a field in it took it, as the filter's does) and hands it back when it goes (`useDialogFocus`). Held: every close path runs once (Done then scrim, Escape twice, Clear then Escape, Return during the slide); sideways swipes, swipes up, scrolled content and focused fields; the task view's drag never starts in a picker sheet; desktop Escape. Low, not changed: at AX sizes on a 320 pt phone a long "Filter <project>" title shrinks to a few letters (Clear and Done stay; the dialog's name is whole).
- 2026-11-27: **design review** (Sonnet) against the artifact: no blockers. Fixed (6cb08fb): picker rows at the title's inset with separators, as in the artifact; less room under the content (safe area + 8); the filter field's focus ring no longer clipped by the sheet's sides. Not changed: two 20% scrims over the task view under a picker (the artifact shows it); the filter hint's size (step 12, see Found elsewhere).
- 2026-11-27: **/simplify** (reuse and efficiency on Haiku, simplification and altitude on Sonnet). Fixed (69dc81b): `PickerHost` is a plain "pickers are sheets" flag and each picker closes itself; `TaskView` is a thin wrapper around `TaskViewBody`, so the view's diff is 24 lines instead of a 400-line re-indent; one `sheetOpen` / `popoverOpen` in the view; `useEscape` and `useDialogFocus` in `shell/focus.ts`; Sheet loses `bodyRef` / `onBodyKeyDown` and ArrangePanel the dead `arrange-panel-body`; the swipe reads the sheet's height once per swipe; `FIELD` shared with `gestures/sheet.ts`; `PanIntent` is `along` / `across`; wheels say `data-pan-own`; the grabber and reduced-motion CSS shared with the task view's. Skipped: moving the click-away backdrop into the placed popover (changes every popover's click-away); one slide helper for `sheet.ts` and `sheetClose.ts` (the task view's has two detents); a data attribute in place of `swipe.ts`'s sheet list; the `closes` flag; caching the safe-area insets and an early exit before `touchContext` (no measurable cost).
- 2026-11-27: **verified** on 0eeb8c8: `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (558 passed) and `pnpm check` (1699 passed) each exited 0 (`diag-logs/step10-verify.txt`). Layout snapshot on a fresh simulator build: 0 differences from the baseline across 3163 boxes (`diag-logs/step10-layout-diff.txt`; none of its screens opens a sheet, so nothing was renamed). Sheet scenario on the final build (`diag-logs/step10-after-sheets/`): filter and sort have a grabber, Clear / Reset leading and Done; the filter closes by a swipe down, sort by Done and by Escape; Reminders opens at 497–874 and Date at 535–874, neither over the task view's title (366–395), Reminders closes by a swipe down, Date by Escape, and the task view stays open; Today's arrangements unchanged. With the keyboard up the filter sheet sits on it (312–546, `--kb` 328 px), so the CLAUDE.md item is settled in the simulator; the phone confirms it below. Fixed while verifying: WebKit drew a focus ring round the whole sheet once it took focus (`.sheet:focus { outline: none }`, 0eeb8c8). Browser preview at 375 pt light and dark (filter, sort, Reminders, Date) and at 1100 pt (sort popover with the new row, no grabber, Escape closes it). Status `review`.
- 2026-11-27: **approved** (Noah); squashed onto `design/hig` as one commit from bc7731c. Status `done (design/hig, 2026-11-27)`.

### Phone check

- The swipe down on the filter, sort and picker sheets under a real finger: it follows the finger, a flick closes, a short drag springs back; a long list of saved filters still scrolls before the sheet moves.
- The filter sheet on the phone's keyboard (`--kb`, `--vv-h`): the field and Done stay above it (the simulator shows it does; the CLAUDE.md note can go once the phone agrees).
- Picker sheets with a field on the keyboard: Reminders' custom time, Labels' new label, Repeat's typed rule.
- The Date sheet's month / year and time wheels spin without moving the sheet.
- Clear, Reset and Done under a finger, and the title row at the largest text size on a 375 pt phone.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
- The filter hint under the query field is 11 pt and wraps to four lines on the phone (design review); its wording and size belong to step 12 (filter contents).
- Picking in a single-choice picker (Priority, Repeat, a quick date) closes its sheet at once, without the slide down; Return in the filter field does the same. Done, the scrim, Escape and a swipe slide.
- The sheets don't keep Tab inside them (no focus trap): on a narrow desktop window Tab can reach the page behind the scrim. VoiceOver honours `aria-modal`.
- `swipe.ts` keeps a hand-written list of overlays that block the drawer and Search swipes (`.tv-sheet, .tv-scrim, .sheet, .sheet-scrim`); a shared attribute would let a new overlay opt in (from /simplify).
