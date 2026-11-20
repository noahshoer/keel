# Step 7: Settings footers

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-20) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | None (approve before / after) |
| Artifact | [Settings footers](https://claude.ai/artifact/QB2PEdVYJE2mLszyFFqufM) |
| Plan | [2026-11-20-settings-footers.md](../2026-11-20-settings-footers.md) |

## Where to start in the code

- `web/src/settings/Settings.tsx`
- `keel_core::settings` (`reminder_menus`, `pick_setting`, `upcoming_when`, `import_line`) for any wording
- `scripts/sim-checks/settings.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** long explanations sit inside the rows; "Task reminders" has an "On" subtitle that repeats its switch.
- **Artifact:** Settings before / after, both themes.
- **Tests:** Settings Vitest for footer text placement; `settings.js` scenario screenshot. The wording comes from `keel_core::settings` where it does today; any wording change goes there with its Rust test.
- **Adversary focus:** the desktop dialog width; Dynamic Type at the largest size.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-20: started on `design/hig` from `e6e30db`. Layout baseline of the unchanged app on the iPhone 17 simulator (`53917026…`): `diag-logs/step7-before-layout.log` (settings: 818 boxes).
- 2026-11-20: artifact out (before / after, light and dark; notes that the footers show in the desktop dialog too). Picking up the index's open item: focus falls to `body` when the window crosses 900 px with Settings' dismiss button focused.
- 2026-11-20: Noah asked what the HIG says about where help text goes. Answer: footers are the place, kept to a sentence or two; longer help goes behind an ⓘ or in the flow. Artifact v2 trims: the menus' footer is one line, the completion mark loses its hint (the pictures show it), the Todoist steps stay as the Import footer. "Tasks without a time" gets an ⓘ popup, since the trimmed footer no longer says that deadlines with no time are reminded too. **Approved 2026-11-20.**
- Open item (focus falls to `body` when the window crosses 900 px with Settings' dismiss button focused): doesn't reproduce today. React keeps the same `<button>` when × turns into Back (same type, same place), and focus stays on it in jsdom and in the browser pane (Chromium). Guarded by a Settings test; struck from the index.

- 2026-11-20: implemented (`bc8ddcd`): `SettingRow` holds a name and a control; `SettingFoot` under each card (5 footers); "Coming up" is its own section; the menus' 44 pt chips overlap the row padding on touch, so rows are 44 pt; switches and the file input point at their footer (`aria-describedby`); the Send button is named "Send test notification" for VoiceOver. The ⓘ is `web/src/settings/InfoTip.tsx` on Settings' shared `Pop` (`"allday-info"`). The footer wording lives in `Settings.tsx` / `settings/rules.ts` (`remindersFoot`, `BLOCKED_FOOT`); none of it is about task data, so no `keel_core` change.
- Adversary (Sonnet): no blocking failures. Fixed (`6c1d8a4`): the ⓘ note at AX sizes takes the width (was 280 px, ~10 characters a line at AX5); the disabled group is `inert` (Tab reached its menus and ⓘ, which was already true of the menus); the ⓘ has `aria-controls`; a stacked AX row drops the chip's negative margin. Skipped: the 44 px desktop rows that hold a button (Test notification, From Todoist; the import row was already 44 px); no live-region announcement for the note (it's the next element, so a swipe reaches it).
- Design review (Sonnet): no must-fixes. Matches the artifact in spacing, type and color in both themes; the popup stays on screen at 320. Skipped: an arrow on the note (no Keel popover has one). The mock backend shows the desktop delivery note; the simulator shows the iPhone one.
- /simplify (Haiku: reuse, efficiency; Sonnet: simplification, altitude), applied in `23d4474`: the ⓘ's 44 pt target is a centred `::after` (was negative margins tuned per breakpoint), footer ids built once, the dead `.settings-card .setting-group` rule and `info-wrap` class gone, `pointer-events: none` dropped for `inert`, both "blocked" strings in `rules.ts`, the switchable `matchMedia` stub moved to `test/media.ts` (`stubMediaLive`). Skipped: giving every `.chip-btn` the `::after` target instead of `min-height` (app-wide, outside this step; logged below); dropping the ⓘ or the "Send" label (approved in the artifact); sharing `.setting-hint`'s rule with the footer (13 vs 14 pt on the phone); one `Pop` id per ⓘ (matches the menus).
- Layout (iPhone 17 simulator): the first baseline caught the task view at its medium detent and every later run at large (`tv-large`), the unchanged build included, so the baseline was re-taken from a fresh build of `e6e30db` (`diag-logs/step7-before-layout.log`). Against it, `diag-logs/step7-after-layout.log` differs in 159 boxes, all on the `settings` screen: rows lose their hints (44 pt each), the footers, the Coming up heading and the ⓘ appear, the page-bottom note goes. `today`, `taskview`, `description` and `addcard` don't move. (The snapshot predates `23d4474`, which only changes the ⓘ's own box; checked in the browser: 18 pt ring, 44 pt target, rows 44 pt.)
- Verified: `scripts/sim-checks/settings.js` on the simulator (`diag-logs/20261120-104532-settings/`: the iPhone footers, no hints in rows, rows 44 pt, ⓘ 44×44 and its note, Escape closes the note then Settings); browser preview at 375 light and dark and the popup; `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cd web && pnpm check` (exit 0, 1641 tests).
- 2026-11-20: Noah approved the step; squashed into one commit on `design/hig`.

### Phone check

- The footers and the ⓘ note at the largest text size on a real phone.
- The switch's footer while iOS blocks Keel's notifications.
- Tapping the ⓘ with a finger: the 44 pt target beside the name, and that it doesn't open the Tasks without a time menu.

### Found elsewhere

- The Todoist export steps are instructions, not an explanation; Apple would show them in the import flow (on "Choose CSV files"), not as a footer. Left as the Import footer for now.

Problems noticed during this step that belong to another step or a new issue.
- Chips on touch reach 44 pt with `min-height`, which makes a row taller wherever one sits in a dense row; the `::after` target that `.icon-btn` / `.btn` use would keep the target without the height. Settings works around it with a negative margin. App-wide, so not done here.
