# Step 12: Filter and sort contents

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig` |
| Depends on | step 10 |
| Severity | 🟡 Moderate |
| Decision for Noah | Example chips, sort reorder control, direction control |
| Artifact | [step 12 options](https://claude.ai/artifact/Ui7s6ks9V6fewhpoL8QC8P) |
| Plan | [plan](../2026-11-29-filter-sort-contents.md) |

## Where to start in the code

- `web/src/arrange/FilterSheet.tsx`, `SortSheet.tsx`, `sortEdit.ts`, `ArrangeBar.tsx`
- `web/src/shell/FilterField.tsx`, `filterQuery.ts` (highlighting, `filterReading`)
- `keel_core::arrange` (`summary`, `sort_choices`), `keel_core::filter`, `keel_core::phrases`
- priority wording: wherever "Priority 4" comes from (`keel_core::views` headings, the editor's priority picker)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the filter hint is a dense 11px paragraph; an invalid filter still shows "2 of 2 tasks match"; the field is monospaced; a broken saved filter looks normal; the sort panel's ^ ˅ reorder arrows read as direction; the empty sort panel doesn't say the default; "Priority 4" means no priority.
- **Artifact:** the filter sheet with example chips, the invalid-filter message and a flagged saved filter; the sort panel with drag handles, a direction control and the default line.
- **Data rules (Rust tests in `keel-core`):** the "No priority" heading and picker label; the default-order line for each page (`arrange::summary` or beside it); which example terms to show (from `phrases`, so they stay true when phrases change); whether a saved filter parses (`filter` already knows).
- **Screen tests (Vitest):** chips insert their term at the cursor; the count line swaps for the message while the query doesn't parse; drag reorder through `sortEdit.ts`.
- **Adversary focus:** inserting a chip mid-query; a filter that parses but matches nothing; reordering by drag on touch inside a sheet that also drags to close; the sort panel on desktop.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Baseline (2026-11-27, b248108, iPhone 17 simulator `53917026-…`)

- New scenario `scripts/sim-checks/filter-sort.js` (Today: filter sheet empty / valid / invalid / syntax error / no match, the saved filters, the sort panel empty and with a heading plus two levels, Today grouped by priority; puts Today's arrangement back). Run: `filter-empty@11 filter-valid@17 filter-invalid@23 filter-syntax@30 filter-nomatch@36 sort-empty@44 sort-two@56 priority-groups@67 end@80` → `diag-logs/20261127-172028-filter-sort/` (end PASS; shots taken 2.5 s into each 5 s hold, after the layout settled; none mid-animation).
- What it shows: the hint is one 11 pt paragraph, 370×60 (four lines); the field is 12 pt `ui-monospace`; `today & #Nowhere` and `today & (` show their problem and still "16 of 16 tasks match"; `today & p1` and a quoted no-match both say "0 of 16 tasks match"; the sort rows carry up / down chevrons (44×44) beside the direction button, which is only 30 pt tall; the empty sort panel says nothing about the default order; Today by priority heads "Priority 1" and "Priority 4". The fixture has **no saved filters** (`saved filters: 0`), so a broken one has to be made by the scenario.
- Layout log: `layout-snapshot.js` → `diag-logs/20261127-172239-layout-snapshot/` (today 487, taskview 601, description 601, addcard 651, settings 823 boxes).
- `sheets.js` passes (`diag-logs/20261127-172433-sheets/`, arrangements unchanged PASS; it needs `end@56`, its header's `end@48` cuts the last line off). `arrange-today.js` passes (`diag-logs/20261127-172404-arrange-today/`).

### Decision (2026-11-27)

Noah picked **A / A / B**: example chips in one scrolling row, a grip handle trailing for reorder, a pop-up menu for direction. Chips wear the highlight the parser gives their term in the field (from `filter::read`'s segment kinds, painted as `titleMarks.ts` `markClass` does): `today` Date (today's green), `p1` Priority (red), `#Project` Project (blue), `overdue` / `next 7 days` / `no date` / `streak` Keyword (accent), a label its own color. Artifact v2 shows this. Then (2026-11-29): the filter sheet's title is just "Filter" (fixes the AX-size title on 320 pt), and the drawer's Filters list shows the ⚠ on a broken filter too.

### Open items picked up

- In: the hint's size and wording (step 10); Return in the filter field closing without the slide (step 10); the "Filter <project>" title at AX sizes on 320 pt (step 10; proposed: title "Filter"), pending Noah's answer.
- Out: single-choice picker sheets closing without the slide (editor pickers); no Tab trap on a narrow desktop window (the shared Sheet, which this step mustn't change); the editor's hand-drawn check rows (step 11, editor code); `swipe.ts`'s overlay list (no new overlay).

### Implementation (2026-11-29)

Commits on `design/hig` after b248108: core rules (`filter::help`, `filter::insert_term`, `arrange::default_order`, `views::priority_name`) → filter sheet (chips, "Not applied" line, broken saved filters, title "Filter", Return slides) → sort panel (grip, direction menu, default line) → drawer ⚠ → "No priority" in the pickers → scenario → adversary fixes.

- The chips live in `FilterField`, so the sidebar's filter form and a filter page's Edit get them too (features everywhere); the field is Inter now in all three.
- The broken check is keel-core's `filter::read` problem. The backend's `check_filter` still accepts a query naming a deleted project (it matches nothing), so the ⚠ is the only sign.
- A broken filter can't be made from inside a running scenario (lists reload only after the app's own changes), so `filter-sort-seed.js` makes one before `filter-sort.js` runs; `filter-sort.js` deletes it.

**Adversary (Sonnet):** confirmed: a caret inside a multi-word phrase split it (`next | 7 days`), an unclosed quote swallowed the term, a stray space before a comma. Fixed in core with tests (the caret snaps to the parser's span; an open quote is closed; after a `!` the term goes past what it negates). Also: a lone row's grip left the tab order; `help` skips deleted and archived projects. Not changed: row centres are taken at the start of a drag, so a list that scrolls mid-drag lands by the old positions (the panel doesn't auto-scroll; noted for the phone check).

**Design review (Sonnet):** dark wasn't tested (the simulator's appearance doesn't reach Keel's own theme; the dark run now sets `data-theme`), the chip row didn't show it scrolls (it now runs to the sheet's edges, with one chip of each color first: today, p1, #project, @label), the field's problem line was 12 pt beside 13 pt lines (now 13), the drawer's ⚠ sat trailing (now leading, in the funnel's place), and the lifted row needed an edge in dark (a 1 px border). Not changed: the ✕ and grip weights, the gap between the problem and the count lines.

**/simplify (reuse, efficiency on Haiku; simplification, altitude on Sonnet):** done: the broken check is one keel-core call (`filter::broken`, wasm `brokenFilters`) instead of a read per filter, the drawer's memo keys on the name lists, `insert_term` uses `editor::byte_at_utf16`, `gripKey` is a plain switch, a drag reads Reduce Motion once, the default line is memoized. Skipped: a context instead of the `closer` ref (FilterSheet is the panel's parent, not inside it, so a context wouldn't reach its submit); a shared "topmost layer gets Escape" stack (worth doing across the menus and sheets, see below); `setDrag` on every pointer move (a few rows; fine on the simulator); merging Direction / DirectionMenu (the menu's hooks need their own component); "Not applied" wording in core (it describes the page's preview, a screen rule).

### Verified (2026-11-29)

- `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, the iOS clippy (`IPHONEOS_DEPLOYMENT_TARGET=26.0 … --target aarch64-apple-ios`), `cargo test` (582 passed), `pnpm check` (1763 Vitest tests), `scripts/check-bindings.sh`.
- Simulator (iPhone 17), final build: `filter-sort-seed.js` then `filter-sort.js` → `diag-logs/20261129-095537-filter-sort/` (light) and `diag-logs/20261129-095735-filter-sort-dark/` (dark, the scenario with `data-theme="dark"` first). All PASS: chip mid-query (`today & p1 & overdue`, caret 10, focus kept), the direction menu's Escape closes it and not the sheet, a touch drag on a grip moves the level and the sheet doesn't move (0 px) or close, "No priority" heading, arrangements and filters put back. Shots: `drawer@10 filter-empty@18 filter-valid@24 filter-invalid@31 filter-syntax@37 filter-nomatch@43 sort-empty@52 sort-two@64 dir-menu@70 drag@75 sort-dragged@80 priority-groups@92 end@104`, each 2.2 s into a 5 s hold after the layout settled (the drag shot is mid-drag on purpose).
- `sheets.js` (`diag-logs/20261129-100251-sheets/`) and `arrange-today.js` (`diag-logs/20261129-100348-arrange-today/`) pass.
- Layout: `layout-snapshot.js` (`diag-logs/20261129-094556-layout-snapshot/`) against the baseline: 3163 boxes, 0 differences. `sheets.js` boxes against its baseline (old `filter-field.mono` keys renamed): the filter sheet is 20 pt taller (chips, 13 pt hint), the sort sheet gains the default line; the Reminders picker is unchanged; the Date picker's quick rows differ only because the day moved (Fri → Sun).
- Desktop (900 px and up): the same contents in the popovers; the grip drags with a mouse and moves with the arrow keys; the direction menu (z-index 62) sits over the popover. Covered by Vitest, not looked at in a desktop window.

### Phone check (only the phone can show)

- The grip drag under a real finger in the sheet (WebKit's own pointer events and capture; the simulator run dispatches synthetic ones); a flick down elsewhere still closes the sheet.
- The chip row scrolling sideways with the keyboard up, and a chip tap keeping the keyboard (the field keeps focus: mousedown default prevented).
- VoiceOver: the grip as an adjustable ("Reorder Due date, 1 of 2", swipe up / down moves it), the direction button and its menu, the chips' "Example terms" group, the drawer's ⚠ read as its problem.
- The largest text size on a 320 pt phone: the sort row with the direction button, ✕ and grip; the "Filter" title.
- A list that scrolls mid-drag lands by the positions at the start of the drag (adversary note).

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- Escape is handled three ways: the sheet's document listener (`useEscape`), the direction menu stopping it, the task view gating its own `useEscape` on `popoverOpen`. A small stack in `shell/focus.ts` where only the topmost layer gets Escape would cover them all (from /simplify).
- The backend's `check_filter` accepts a query that names a deleted project (it matches nothing), while `filter::read` flags it. Saving such a filter from the sidebar form goes through.
- "1 of 1 tasks match": the count line has no singular (as before this step).
- The ✕ glyph in sort rows is lighter than the grip beside it (design review).
