# Step 4: Small polish

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Spinner, or Settings' layout with empty values while it loads |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/settings/Settings.tsx` (Back at line ~347 and the ×; the "Loading…" state)
- `web/src/styles/app.css` (`.icon-btn:active … scale(1.18)` near line 291; `.list-body` padding `0 16px 80px`; `.fab`; the phone header block near line 1553)
- `web/src/lists/rowLayout.ts`, `TaskRow.tsx` (project part of a row); check `keel_core::views` first
- `web/src/screens/SearchPane.tsx` (placeholder)
- `scripts/sim-checks/head-collapse.js`, `settings.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** Settings shows Back and ×; icons grow 118% when pressed (iOS dims or highlights); Settings opens as a bare "Loading…"; project pages put the first card tight under the title; rows repeat the project's name on its own page; the last row can sit under the floating + (80px padding for an 84px button plus the safe area); a large gap above "Completed"; Search's placeholder is cut off.
- **Artifact:** a before / after strip for each, one page.
- **Decision:** none needed beyond approving the strip; the one choice is a centered spinner or rendering Settings' layout with empty values while it loads.
- **Tests:** Vitest for `Settings` (one dismiss control, labelled "Back"); a style check that no `:active` rule scales above 1; `rowLayout.ts` test that a row on its own project page has no project part (check whether `keel_core::views` decides this first; if it does, the rule and its Rust test go there); `head-collapse.js` screenshot for the title gap.
- **Adversary focus:** Settings opened from desktop (dialog, which may still want ×); Reduce Motion; sub-tasks that live in another project (they must still show theirs).

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
