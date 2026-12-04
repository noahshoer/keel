# Step 11: One menu style

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-27) |
| Branch | `design/hig` |
| Depends on | none (do before 15) |
| Severity | 🟡 Moderate |
| Decision for Noah | Dimmed backdrop everywhere, or only for long-press |
| Artifact | [artifact](https://claude.ai/artifact/Srbpahj3ynGWimMh8eLHGQ) |
| Plan | [plan](../2026-11-27-menus.md) |

## Where to start in the code

- `web/src/shell/ActionPopup.tsx`, `RowMenu.tsx`, `placeRowMenu.ts` (sidebar long-press menu)
- `web/src/screens/ViewMenu.tsx` (page •••)
- `web/src/taskview/MoreMenu.tsx` (task •••, "Done with sub-tasks")
- `web/src/lists/TaskMenu.tsx` (task long-press menu)
- `web/src/editor/Scheduler.tsx` (date menu with colored labels)
- `scripts/sim-checks/sidebar-long-press.js`, `delete-confirm-targets.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** three menu styles (sidebar long-press, page •••, task •••) plus a date menu with colored labels; "Done with sub-tasks" shows no state.
- **Artifact:** the four menus redrawn in one style, with the toggle's checkmark and the destructive item last, in two variants: dimmed backdrop everywhere, or only for long-press.
- **Plan outline:** one menu component (likely `ActionPopup` grown to cover the others) with item kinds: action, toggle (checkmark), destructive; color only on icons.
- **Tests:** Vitest for item kinds and order (destructive last), the toggle's `aria-checked` (`menuitemcheckbox`), and focus moving into the menu; `sidebar-long-press.js` and `delete-confirm-targets.js` still pass.
- **Adversary focus:** a menu near the bottom edge (opens above, `placeRowMenu.ts`); menus inside the task view sheet; desktop right-click; keyboard arrows on desktop.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-27, baseline (4cde7e1, iPhone 17 sim `53917026…`).**
- Layout log: `diag-logs/step11-before-layout.log` (5 screens).
- New scenario `scripts/sim-checks/menus.js`: each menu's box, items (role, checked, height, label and icon color), what dims, focus, a hold with a check for running animations, and each close path. Run: `scripts/sim-check.sh <udid> scripts/sim-checks/menus.js tasklong@9 taskmore@21 sidebar@33 sidebarlast@42 pagemore@54 end@62`. Baseline in `diag-logs/step11-before-menus/`: every close path closes (outside tap, Escape, scroll, ••• again, right click opens the long-press menus); no menu takes focus (`focus BODY`); no animation running mid-hold; no `role="menu"`; task ••• 210 pt with no icons, dim 20%; long-press menus dim 55% with the row lifted; page ••• no dim, Add section's label green; Delete labels red.
- The test data's sidebar is short (874 of 874 pt), so no row sits near the bottom and "opens above" can't show in the simulator; `placeRowMenu.test.ts` covers it.
- `sidebar-long-press.js` and `delete-confirm-targets.js` pass on the baseline (`diag-logs/step11-before-sidebar-long-press/`, `…-delete-confirm-targets/`).

**Artifact** (2026-11-27): one anatomy (240 pt card, 44 pt rows, 17 pt text, leading icons on every item, toggle as `menuitemcheckbox` with a trailing check, destructive last after a divider, red on the icon only) in A (dim everywhere) and B (dim only for long press, recommended). Scope stated there: task ••• in; streak popovers out (an editor, not a menu); section delete question in (a `Section` `DeleteTarget` in keel-core); Scheduler's quick dates out (a picker in step 10's sheet; for step 13).

**Decision** (Noah, 2026-11-27): **B**, dim only for long press. Scope as in the artifact.

**Plan:** [2026-11-27-menus.md](../2026-11-27-menus.md).

**Built** (2026-11-27, commits from 1ff2c55 to e86b6ab on `design/hig`):
- keel-core: `DeleteTarget::Section`; `delete_question` counts the section's live tasks, open and completed, sub-tasks included, as `SectionDelete` removes them ("Delete section “Chores”?" / "Its 2 tasks go too. This can’t be undone."). The old TypeScript wording counted cards, so it left out sub-tasks. `SectionBlock` asks through `listActions.sectionQuestion`; `warning` is `Ask` everywhere now. The page heading's section `total` (only the old wording used it) is gone.
- `web/src/shell/menu.ts` (kinds, `arrangeMenu`, `KIND`, `when`, `menuKey`) and `MenuList.tsx` draw all four menus: `role="menu"`, an icon on every item, a toggle as `menuitemcheckbox`, Delete last after an `<hr>`, color on icons only. Focus goes to the first item and back to the ••• (`useDialogFocus` learned `into` and `back`, since WebKit doesn't focus a button on click); the question's `ConfirmStep` starts on Cancel. Arrows wrap, Home / End, Tab closes. The ••• buttons have `aria-haspopup` / `aria-expanded`.
- Option B: the task view's click-away layer dims only with `.dim` (a picker or streak popover open), so its ••• doesn't dim.
- **Changed from the artifact:** 250 pt cards with 8 pt inside (at 240 "Done with sub-tasks" was cut off on the phone); long labels wrap.
- **Desktop changes:** the task long-press menu takes the desktop menu rows (36 px / 14 px, was 52 / 17); the task ••• gains icons and is 250 px; Delete and Add section labels lose their color; arrow keys move through every menu; menus grow from their right edge. Right click still opens the long-press menus (checked in `menus.js` and the preview).

**Adversary** (Sonnet): focus fell to the body after the delete question closed (fixed: `ConfirmStep` hands it back; tests for Escape and Cancel); a repeated label would repeat a React key (fixed, test). Held: Escape in the task view closes the menu not the view, the click-away layer closes the menu not the view, toggle state after a reload, section wording. Not fixed: a long-press menu has no button to hand the focus back to (rows aren't focusable).

**/simplify** (Haiku reuse and efficiency, Sonnet simplification and altitude): one focus owner per step (`ConfirmStep` instead of a Cancel effect and a second popup-level hook); `.dim` opt-in instead of a `.bare` override; `KIND` table instead of `roleOf` + class map; `when` for optional items; `MenuAction` (the editor already has a `MenuItem`); plainer `goes_too`; dead section `total` removed. Skipped: dropping `row-menu` from the four menus (scenarios, tests and `long-press.ts`'s click guard query it, and `MovePicker` / `MovePrompt` still use its rules); sharing `lists::many` with `settings.rs`'s plural (outside this diff); a shared confirm footer (four copies, each small).

**Design review** (Sonnet, simulator shots + the preview): matches the artifact apart from the width. Fixed: the pop-in grew from the top left (now top right; desktop only, touch fades). Kept: "Delete task" in the task view (beside sub-tasks it says which). Noted below: the long-press dim's seam, the 0.55 dim, the task ••• 8 pt from the edge.

**Verified:**
- Simulator, final build: `menus.js` (`diag-logs/step11-after-menus/`): every menu 250 pt, rows 44 pt, labels `--text`, Delete's icon red, Add section's icon accent, focus in the first item, `menuitemcheckbox` with `aria-checked`, no running animation mid-hold, every close path closes; task ••• with no dim and the view stays open. `sidebar-long-press.js` and `delete-confirm-targets.js` pass (Cancel and Delete 108×44). Layout diff against `step11-before-layout.log`: 0 of 3163 boxes moved.
- Browser preview at 1200 px, light and dark: page ••• under its button, desktop rows, arrows move focus, focus ring shows.
- `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, iOS clippy (`IPHONEOS_DEPLOYMENT_TARGET=26.0 … --profile clippy-ios --target aarch64-apple-ios`), `cargo test` (561), `pnpm check` (1731): all exit 0. Logs `diag-logs/step11-*.log`.

**Approved** (Noah, 2026-11-27); squashed into one commit.

**Phone check:** the menus under a real finger (long press, then a tap on an item); "Done with sub-tasks" and long project names at the largest text size (wrapping); VoiceOver reading the menu name, "checkbox, checked", and landing on the ••• after closing; a menu near the bottom of a long sidebar opening above (the test data's sidebar is too short).

**Follow-up after approval** (Noah, 2026-11-27: "fix those two issues, the dim especially"):
- **The long-press dim now covers the page header and the +.** The dim is the lifted row's 100vmax shadow. The header and the + (z-index 5) painted over it. Raising the row to z-index 6 worked in Chromium but not on iOS: WebKit paints the scrolling list in its own layer, under the header whatever the row's z-index (`menus.js` logged z 6 over 5, and the header stayed bright). So while a task or section header is lifted, `.view-head` and `.fab` dim themselves with a `::before` of the same black (`.main:has(.task.lifted)` / `:has(.section-row[data-lifted])`, no JS), and the header's scroll fade hides. The row stays at z-index 2, so no engine dims anything twice. Simulator pixels: header background 245 → 111 (the list is 110), the + (38,131,102) → (17,59,46). The status bar strip goes 245 → 164, not all the way: probably iOS 26's scroll-edge effect over the page (phone check).
- **The task view's ••• menu keeps the same 16 pt from the edge as the other menus.** `placePopover` lined a popover up with its chip's left edge, clamped at 8 pt. It now takes `align: "end"`, which lines up the right edges, and `MoreMenu` uses it (`usePlacedPopover(ref, "end")`). Simulator: right gap 8 → 16.
- Tests first: `menus.test.ts` (the overlay rules, the fade, the row under the header), `popover.test.tsx` (`end` in `placePopover` and the hook). `menus.js` now logs each menu's right gap and the lifted row's z-index against the header's and the +'s.
- Verified: `menus.js`, `sidebar-long-press.js`, `delete-confirm-targets.js` pass on the simulator; layout diff 0 of 3163; `pnpm check` (1734) and `cargo fmt --check` pass. No Rust changed.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- ~~The long-press dim stops under the page header: the title and header icons stay bright over a dimmed list.~~ Fixed after approval (Noah asked, 2026-11-27), below.
- The dim is a flat 55% black; iOS context menus blur and lighten. A look for later, with the seam above.
- ~~The task view's ••• menu sits 8 pt from the right edge; the others keep 16 pt.~~ Fixed after approval, below.
- `settings.rs` `import_line` has its own plural closure beside `lists::many`.
- The editor's private `MenuList` (`editor/Menu.tsx`), ReminderPicker and Scheduler draw the same check row by hand and have no arrow keys.
