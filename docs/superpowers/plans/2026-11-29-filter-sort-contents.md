# Step 12: Filter and sort contents

**Goal:** Fill the filter and sort sheets the way Noah picked (2026-11-27/29, A / A / B): highlighted example chips in one scrolling row, a message instead of the count while a query doesn't read, a ⚠ on a broken saved filter (sheet and drawer), the sheet titled "Filter"; in the sort panel a trailing grip that drags a row, a pop-up menu for the direction and a line that says the page's default order; "No priority" for priority 4. Artifact: https://claude.ai/artifact/Ui7s6ks9V6fewhpoL8QC8P (v2).

**Global constraints:** see `hig-design/process.md`. Data rules in keel-core (Rust tests), reached through wasm; screen rules in plain `.ts` with Vitest. Sizes in rem (px/17), `px-baseline.json` by hand. 44 pt targets, contrast.test.ts for new text colors. Step 10's sheet anatomy and step 11's menus stay as they are. Reduce Motion respected. Desktop popovers get the same contents.

**Review focus:** a chip inserted mid-word, mid-quote, next to an operator, with a selection; a query that reads but matches nothing (keeps the count); dragging a row on touch in a sheet that swipes to close; the direction menu over the sheet (Escape closes only the menu); the sort panel on desktop; VoiceOver names of the grip and the direction button.

## Tasks

1. **keel-core: the data rules** (Rust tests first)
   - `views::priority_name(level)`: "Priority 1"–"Priority 3", "No priority"; `arrange`'s priority heading uses it. Test: `arrange` groups by priority → "No priority"; `priority_name` for 1–4.
   - `filter::help(today, projects, sections, labels) -> FilterHelp { examples: Vec<TitleSegment>, combine: String }`: the candidates (today, overdue, next 7 days, p1, no date, `#`first project, `@`first label, streak) kept only when `read` gives one recognized segment and no problem, so they stay true when phrases change. Tests: every example reads as one term; no project / label → no name chips; a project named with spaces still reads or is left out.
   - `filter::insert_term(query, caret_utf16, term) -> Inserted { query, caret }`: moves a caret inside a word or a quote to its end, joins with ` & ` next to a term and with a space next to an operator, `(` or `,`. Tests: empty, end, start, mid-word, inside quotes, after `&`, before `)`, non-ASCII before the caret.
   - `arrange::default_order(place, sorted) -> String`: "Tasks are listed by date, then priority." (Today, Upcoming), "… by date, then priority, undated last." (Filter), "… in the order you set." (Project), "… in each project's order." (Label); "Ties are listed …" once there are order levels. Tests per place and both states.
   - wasm: `priorityName`, `filterHelp`, `filterInsertTerm`, `defaultOrder` in `crates/core-wasm`, re-exported in `web/src/core`.
2. **Filter sheet** (`FilterSheet.tsx`, `FilterField.tsx`, `filterQuery.ts`, new `arrange/filterLine.ts`)
   - Example chips (`.filter-example`, painted by `markClass` / `markStyle`) in a sideways-scrolling row under the field, then the combine line. A tap inserts through `filterInsertTerm` at the field's selection and keeps the focus in the field (pointerdown default prevented). Vitest: insertion at the caret; focus stays.
   - `filterLine(counts, problem)`: the count, or "Not applied. The page still shows X of Y tasks." while the query has a problem. Vitest.
   - Field and saved-filter queries lose `mono` (Inter, the app's field size). The sidebar form and PageEdit share FilterField and change with it.
   - Saved filter rows: ⚠ and the problem under the name when `filterReading(query).problem` isn't null (`filterProblem` in filterQuery.ts). Vitest.
   - Title "Filter". Return closes through the sheet's own slide (a `closer` ref filled by Sheet / ArrangePanel). Vitest.
3. **Sort panel** (`SortSheet.tsx`, new `arrange/reorder.ts`)
   - Chevrons go; a trailing grip (`data-pan-own`, `touch-action: none`) drags the row with pointer events; `reorderTarget` / `shiftOf` are pure. The grip is a `role="slider"` ("Reorder Due date", "1 of 2"); arrow keys and VoiceOver's swipe move the row. Vitest for the rules and the keys.
   - Direction: a 44 pt plain button with ⌃⌄ opening a MenuList with the two directions as toggles. Vitest: opens, picks, Escape closes only the menu.
   - `.sort-default` footer from `defaultOrder`. Vitest.
4. **Drawer**: `FilterRow` shows the ⚠ (accessible name says the problem). Vitest.
5. **"No priority" in the pickers**: `priorityItems()` and the task view's face read `priorityName`. Update `pickers.test.tsx`.
6. **Scenario and verify**: extend `filter-sort.js` (chips, count lines, a broken filter made and removed by the scenario, grip and direction names, a touch drag on the grip); layout diff; sheets.js, arrange-today.js; adversary (Sonnet), design review (Sonnet); /simplify; fmt, clippy (+ iOS), cargo test, pnpm check.
