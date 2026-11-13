# Step 12: Filter and sort contents

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | step 10 |
| Severity | 🟡 Moderate |
| Decision for Noah | Example chips, sort reorder control, direction control |
| Artifact | — |
| Plan | — |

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

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
