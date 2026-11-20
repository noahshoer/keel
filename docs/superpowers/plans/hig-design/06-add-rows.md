# Step 6: "Add …" rows

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-20) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Which unified style |
| Artifact | [step 6 options](https://claude.ai/artifact/PA3tkjyV2qwgPUBMRotfjG) |
| Plan | [2026-11-19-add-rows.md](../2026-11-19-add-rows.md) |

## Where to start in the code

- `web/src/lists/CardList.tsx` / `MainPane.tsx` ("Add task" row, `.add-task-row`)
- `web/src/screens/SectionBlock.tsx` ("Add section", `.add-section-row`)
- `web/src/taskview/SubtaskCard.tsx` ("Add sub-task", `.tv-add-sub`)
- `web/src/styles/app.css` (`.add-task-row`, `.add-section-row`, `.tv-add-sub`)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** "Add task" is grey with a dotted circle, "Add section" green with a dotted circle, "Add sub-task" green with a plain +.
- **Artifact:** the three rows in 2–3 unified styles, in a list, in a project and in the task view.
- **Tests:** a Vitest that the three rows render the same component and classes; `sidebar-align.js`-style scenario screenshot of each.
- **Adversary focus:** keyboard focus order; the rows inside an arranged (filtered) page; dark mode contrast.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-19: started on `design/hig` from e53dd18 (step 5). Layout baseline from the unchanged app (iPhone 17 simulator, `layout-snapshot.js`): today 487 boxes, taskview 602, description 602, addcard 652, settings 819; log `diag-logs/20261119-204831-layout-snapshot/`.
- 2026-11-19: today at 375 (browser preview): "Add task" 17/400 `--muted` with a 26 pt dotted circle; "Add section" the same circle, 17/500 `--accent-text`, under a hairline; "Add sub-task" 16/500 `--accent-text` with a 14 pt grey `+`. "Add task" and "Add section" are `div`s (no keyboard focus); "Add sub-task" is a button. Phone styles sit in `@media (pointer: coarse)`. Picked up from Open items: "Completed" is `.section-title` (14 px) beside 17 px section headings (`.section-title.section-row` on touch).
- 2026-11-19: artifact published ([link](https://claude.ai/artifact/PA3tkjyV2qwgPUBMRotfjG)): A a blank next row (dotted circle, grey; recommended) · B a green action (green + and text) · C dotted circle, green text. All three: one shared button; Completed at the section heading size. Status `deciding`.
- 2026-11-19: **Noah picked A (a blank next row).** Plan written; status `planned`. Done inline (small change), reviews by Sonnet subagents.
- 2026-11-19: implemented. `web/src/lists/AddRow.tsx` (one `button type="button"` with `.add-row`, the `.plus` and the label; ref and attributes pass through) used by `AddTask.tsx` (also its inert, `aria-hidden` placeholder on touch), `SectionBlock.tsx` (the drop zone; its ref is now a button) and `SubtaskCard.tsx`. `app.css`: the look is `.add-row` (a reset button; grey; on touch 17 px with the 26 px dotted circle), `.add-section-row` keeps only its hairline and gap, `.tv-add-sub` only its padding; `.section-title.completed-title` is 17 px on touch. Tests: `AddRow.test.tsx` (4), `addRows.test.ts` (4), button checks in `AddTask`, `MainPane` and `taskview` tests; the `MainPane` list-body snapshot updated (the rows are buttons now); `px-baseline.json` updated for the renamed rule, the dropped 16 px and the Completed heading.
- 2026-11-19: simulator (iPhone 17): `scripts/sim-checks/add-rows.js`: all three rows are `BUTTON .add-row`, `rgb(90,90,90)` 17px/400, 26px dotted circle; Completed 17px (`diag-logs/20261119-210023-add-rows/`; the simulator's data has no sections, so the sub-task alignment was checked in the browser preview). Layout diff (`diag-logs/20261119-210110-layout-snapshot/`, keys renamed for the div → button change): the only mover is Add sub-task's text (16 → 17 px) and its glyph (grey + → dotted circle); its box is unchanged. Browser preview: at 375 every row and the Completed heading sit where they were; at desktop width the rows keep 46 px and 14 px text.

- 2026-11-20: **design review** (Sonnet agent; browser preview 375 light and dark, desktop, simulator screenshots): matches A. Noted, not changed: the mock drew a hairline above Add sub-task that the app never had; the dotted circle at 35% is faint in dark (today's Add task value, kept); desktop Add sub-task stays 36 px (its old height).
- 2026-11-20: **adversary** (Sonnet agent). Fixed with failing tests first: Add section lost the drop zone's tint (`.add-row`'s background reset beat `.drop-target`); focus fell to `body` when a row's form closed from the keyboard; the button reset the page's letter spacing; Add sub-task was 17 px beside 16 px sub-tasks. Not changed: every "Add task" row announces the same name (a section-named label is possible later); desktop Add section / Add sub-task turn grey (the artifact said so); the parked glass rule `.native-glass .tv-add-sub`.
- 2026-11-20: **/simplify** (reuse and efficiency on Haiku, simplification and altitude on Sonnet). Fixed: focus return is `closeAndFocus` in `shell/focus.ts` (the same render-then-focus as `openAndFocus`), called in each Escape / save handler, replacing three counters, `AddRow`'s `refocus` prop, its own ref and effect; the button reset is `:where(.add-row)` (no specificity), so the drop tint comes from `.drop-target` itself and the duplicate goes; a stale comment; shared selector split in `addRows.test.ts`; `add-rows.js` opens the drawer only when closed. Skipped: one CSS-value helper across all style tests (outside this diff); letting the card size the row instead of `.tv-add-sub`; modifier props instead of per-row classes (scenarios and tests query them).
- 2026-11-20: `pnpm check`: 1631 tests pass (the first run after /simplify failed on Biome: the new `focus.test.tsx` defined its probe component inside the test; moved to module level). Browser preview: with `.drop-target`, Add section transitions to the 12% accent tint.

- 2026-11-20: Noah approved; squashed into one commit on `design/hig`. Picked up and struck from the index's Open items: "Completed" at 14 px beside 17 px headings. Phone checks still open: VoiceOver and Switch Control on the new buttons; the dotted circle in dark on the real screen.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
