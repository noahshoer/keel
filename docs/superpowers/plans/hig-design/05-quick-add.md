# Step 5: Quick add: date pill and colors

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-19) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | Scroll rule, and date / priority colors |
| Artifact | [step 5 options](https://claude.ai/artifact/Wkr6D9hm8FyziaSXPvXZZ8) |
| Plan | [2026-11-14-quick-add-pills.md](../2026-11-14-quick-add-pills.md) |

## Where to start in the code

- `web/src/editor/TaskEditor.tsx` (`useRevealFilled`), `pillFade.ts`
- `web/src/editor/labelColors.ts` and the `--due-*`, `--p*` tokens in `app.css`
- `keel_core::editor` (`editorView`, `EditorView.shown`) for which pills show
- `scripts/sim-checks/quick-add.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** after typing, the pill row scrolls to the last filled pill and the date pill leaves view; `tomorrow`, `5pm` and `p2` share one amber. Highlights share their pill's color on purpose (issue #13), so the fix is in the palette and the scroll, not in that rule.
- **Artifact:** the add card after `Call mom tomorrow 5pm p2 #Home`, with 2–3 options: filled pills first; scroll only to a pill that is off-screen and keep the date in view; and palette options where the date's tomorrow color and P2 differ.
- **Tests:** `useRevealFilled` unit tests for the chosen scroll rule; `contrast.test.ts` for any new color; `quick-add.js` scenario screenshots.
- **Adversary focus:** every pill filled at once; a long project name; changing the date after a priority; the description field focused.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-14: started on `design/hig` from e989202. Layout baseline from the unchanged app (iPhone 17 simulator, `layout-snapshot.js`): 5 screens (today 418 boxes, taskview 533, description 533, addcard 583, settings 750), log `diag-logs/20261114-094547-layout-snapshot/`.
- 2026-11-14: reproduced in the browser preview at 375: after `Call mom tomorrow 5pm p2 #Home` the row scrolls 180 px to Home and the date pill leaves; `tomorrow`, `5pm` and P2 all draw in `--due-tomorrow` = `--p2-text` (`#8a5200` light, `#ff9a14` dark). The row has 275 px before the save button; the three filled pills need 335.
- 2026-11-14: artifact published ([link](https://claude.ai/artifact/Wkr6D9hm8FyziaSXPvXZZ8)). Decision 1 (scroll): A filled pills first, date stays whole (recommended) · B fixed order, date stays whole. Decision 2 (color): 1 tomorrow → teal `#0b6c7a` / `#4ec3d4` (recommended) · 2 tomorrow → indigo · 3 the card's date in the accent green only. Status `deciding`.
- 2026-11-14: **Noah picked A (filled pills first) and 1 (tomorrow teal).** Added: filled pills keep the order they were filled in (not the row's order), a pill picked by hand counts like a parsed one, a test covers a pill filled before the date, and teal's contrast is checked in light and dark. Plan written; status `planned`.
- 2026-11-14: implemented (status `in progress`, then `review`). `pillOrder.ts` (`fillOrder`, `rowOrder` with the Streak offer anchored after Repeat, `usePillSlide`), `revealKeeping` + `useRevealFilled(row, typed, filled, keep)` in `pillFade.ts`, `filledPills` and keyed pill entries in `TaskEditor.tsx` (touch only), `--due-tomorrow` teal in all three theme blocks. One change from the plan: `every day` also fills the Date (a repeat starts today), so the Streak offer is placed right after Repeat wherever Repeat is, not first among the empty pills. Tests: `pillOrder.test.tsx` (14), `pillFade.test.ts` (+6), `editor.test.tsx` (+12, two updated: a paste fills in title order; a pick's pill is revealed once its menu closes), `contrast.test.ts` (+12: teal values, apart from P2 and today, 4.5:1 on the filled pill's tint and under the title highlight, both themes; the existing checks cover every surface and white/black text on an open date).
- 2026-11-14: simulator (iPhone 17, iOS 27): `quick-add.js` passes; order `Date, Priority, Project / section, Deadline, …`, date whole (scroll 0), date `rgb(11,108,122)`, P2 `rgb(138,82,0)`; screenshots `diag-logs/20261114-100436-quick-add/`. Layout diff against the baseline (`diag-logs/20261114-100513-layout-snapshot/`): 97 differences, 96 of them the add card's pills (on `addcard`, and on `settings`, where the card is still open behind it in both runs): the snapshot's title fills Date, Priority, Labels, so Labels moves to third and Deadline, Project follow. The other is the sidebar's first count changing digits (the scenarios add tasks to the simulator's data), not layout. Today and the task view: no change.

- 2026-11-14: **design review** (separate agent: browser preview at 375 and desktop, light and dark, plus the simulator screenshot). Matched A and teal in order, hand picks, desktop order, colors, 44 pt targets and contrast (teal on the filled tint 4.82:1 light, 5.65:1 dark). Fixed: (1) `every day` also fills the date, which then joined after Repeat, so "+ Streak" split the filled pills and the date ran past the save button; a date a repeat sets now counts as filled just before that repeat (`fillHint`), and the offer leads the empty pills again (as the plan said). (2) Under Reduce Motion the row's reveal still glided: the global Reduce Motion rule now sets `scroll-behavior: auto` (`motion.test.ts`), and Reduce Motion is read on each render. Not changed: the built date pill is ~7 pt wider than the mock (today's pill padding; changing it moves every card), and light today green `#1f6f55` vs tomorrow teal `#0b6c7a` read close side by side in Upcoming (for Noah).
- 2026-11-14: **adversary** (separate agent). Fixed, each with a failing test first: (1) adding a repeat from the open date card made "+ Streak" appear at the front of the empty pills, moving the Date pill under its popover: the whole order now holds while a picker is open (a pill that appears joins the end) and the row doesn't scroll then. (2) Pills slid on desktop: the slide is touch-only. (3) Retyping the date letter by letter emptied and refilled it each keystroke, so it bounced and ended behind P2: an emptied pill now keeps its place until another pill fills, and the order starts over on submit. (4) Under Reduce Motion pills that only shifted faded too: only pills whose place changed fade. (5) A slide starting mid-slide jumped: it starts from where the pill is. Also: its probe test had been committed by mistake in 40688bf and was removed in the next commit. Not changed: tomorrow's teal is the same token as the reminder bell (`--c-reminder`), so "Tomorrow 🔔" is one color and a Today row's bell reads teal (for Noah); a prefilled project (project pages, sub-tasks) leads the row, per the rules.
- 2026-11-14: **verified.** `cargo fmt --check`, `cargo clippy --all-targets -D warnings`, `cargo test`: pass. `cd web && pnpm check`: 88 files, 1612 tests pass, first run. Simulator (iPhone 17, iOS 27): `quick-add.js` passes (`diag-logs/20261114-101614-quick-add/`); final layout diff against the baseline (`diag-logs/20261114-101644-layout-snapshot/`): 96 differences, all the add card's pills (on `addcard`, and on `settings` with the card behind it). Browser preview: 375 light and dark as the artifact; desktop at 1024 keeps the fixed order, only the tomorrow color changes. **Desktop changes:** the tomorrow color everywhere it shows (list rows, Upcoming, the date picker's Tomorrow row, the editor's date pill and highlights, the task view); the pill order, slide and reveal are touch-only.

- 2026-11-14: Noah: tomorrow, today and the reminder bell should be distinct colors (teal is the bell's own token, ΔE 0, and 25 from today in light). Artifact v2 adds Decision 3: A pink `#ad2a71` / `#ff85c4` (recommended; nearest neighbor ΔE 42+ in both themes), B gold, C magenta. Status back to `deciding`.
- 2026-11-14: **Noah: reminders turn pink, tomorrow stays teal.** `--c-reminder` is `var(--label-pink)` (`#ad2a71` / `#ff85c4`), so the bell, the reminder pill and the task view's reminder field follow; desktop too. `contrast.test.ts` checks the token and that pink isn't tomorrow's, today's or P2's color (the label checks already cover pink's contrast on rows and pills). Pink's nearest neighbor is overdue red (ΔE 48 light, 42 dark). Tomorrow teal against today's green stays ΔE 25 light, 30 dark. Browser preview: a Today row's bell is pink beside the green date.

- 2026-11-19: **/simplify** (four reviewer agents: reuse, simplification, efficiency, altitude). Fixed: one `pillsFilled` record that both the fill order and the Priority / Project / Repeat pill colors read; one tested `holdOrder` replaces `shownFill` plus the inline held order; the reveal keeps what it last saw while held, so a pick shows once its picker closes; the double keys (Fragment around keyed pills) go; `EASE_SOFT` from `sheet-rules.ts` instead of a copy; the slide returns early on desktop, reads Reduce Motion only when the order moves, and `stopSlide` names its side effect; the reveal returns before any query when nothing filled; the `fill` ref sits with the other refs. Tests: a shared `test/slides.ts` stub, one `pillTitles()` helper in `editor.test.tsx`, `readDecls` in `motion.test.ts` and the `--c-reminder` check, two contrast checks that repeated existing ones dropped. `pnpm check`: 1616 tests pass. Skipped, see Found elsewhere.

- 2026-11-19: Noah approved; squashed into one commit on `design/hig`.

- 2026-11-19: **on Noah's iPhone** (`cargo tauri ios build --export-method debugging`, `keel.db` backed up first): order, the date kept whole, hand picks, retyping, the date card's repeat, `every day`, the slide, the half-hidden pill's tap target, Reduce Motion and the colors in light and dark all look right. "P2 before the date" didn't show, most likely because the card opened with a date already set (Today / Upcoming), which counts as filled first; Noah is fine with the date leading.

### Phone check

All checked on the phone 2026-11-19 (see Log).

- The 200 ms slide while typing on the real keyboard, with the row's smooth reveal at the same time; the reveal reads a pill's on-screen rect, so a reveal during a running slide could aim a little off.
- Picking a pill by hand with the keyboard up: the row reorders and reveals only once the picker closes, and nothing jumps under the finger.
- The Reduce Motion fade, and that the row no longer glides.
- Tapping a pill half under the right fade, next to the save button.
- Today green next to tomorrow teal, and the teal reminder bell, on the real screen.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- The parked glass plugin keeps its own copy of the palette (`crates/plugin-glass/ios/Sources/GlassPlugin/CardModel.swift`: `due-tomorrow` `0xad6200`, already stale before this step). Left alone while glass is parked; update it if glass comes back.
- From /simplify, deeper than this step: which pills count as filled (`pillsFilled`) and that a repeat sets the date (`fillHint`) are facts about the task and quick add, so per CLAUDE.md they belong in `keel_core::editor` (e.g. `EditorView` giving the filled pills and the typed pills in title order, implied ones included). The pickers (Date, Deadline, Labels, Reminders, Streak) still decide their own `pill-set`.
- From /simplify: pill ids are their tooltip `title`s (four places each); a `PillId` union or `data-pill` attribute would decouple them.
- From /simplify: `web/src/shell/drawerKeyboard.ts` scrolls with `behavior: "smooth"` from JS, which the Reduce Motion CSS can't stop; and `usePillFade(values)` re-measures the row and rebuilds its ResizeObserver on every keystroke.
