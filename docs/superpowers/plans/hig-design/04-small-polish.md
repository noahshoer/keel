# Step 4: Small polish

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-14) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | Spinner, or Settings' layout with empty values while it loads |
| Artifact | [before / after + loading options](https://claude.ai/artifact/SZJSj2irEmunsP56sHgi8R) |
| Plan | [2026-11-14-small-polish.md](../2026-11-14-small-polish.md) |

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

- 2026-11-14: started from a5d2706 on `design/hig`. Layout baseline from the unchanged simulator build (iPhone 17 sim): `diag-logs/20261114-082046-layout-snapshot/` (git-ignored).
- 2026-11-14: survey in the browser preview (375×812, dark). Causes found: Settings' `.modal-close` isn't hidden at phone width (only `.back-btn` is hidden on desktop); `.icon-btn/.view-toggle/.tv-round:active` scale 1.18; project page first card 2px under the title (`--head-h` padding, no subtitle); `showsProject(view)` (`web/src/app/view.ts`) already decides which views name the project, but only the Completed rows use it; the 88px `.fab-spacer` in `MainPane` sits above the Completed list, so the list's last 80px padding is all that's left under it (the + needs 84px + safe area); Search placeholder needs ~290px of a 243px field.
- 2026-11-14: artifact published (before / after for all eight, Settings loading options A spinner (recommended) vs B empty layout). Status `deciding`.
- 2026-11-14: Noah approved the strip and picked **A, the spinner** under the header for Settings while it loads. Re-measured: a list already ends with 168 pt (88 spacer + 80 padding), so moving the spacer under Completed clears the + with no size change (the artifact's "100 pt + safe area" isn't needed). Plan written. Status `planned`.
- 2026-11-14: Tasks 1–5 implemented test-first, one commit each (Settings one dismiss + spinner; pressed icons dim; project-page rows without project/section via `RowPageContext` + `rowLocation`; `.fab-spacer` after Completed + 12px title gap on phone; placeholder "Search tasks"). Vitest 1549 passed. Two old tests pinned the old behavior and were updated (MainPane "a project shows unsectioned tasks…" line expecting "Home"; Sidebar's two tests clicking ×, now Back at phone width). The `project with sections` snapshot changed only by its two `.task-project` spans. Preview at 375: Home/Inbox/Trip/errand first card 14pt under the title (was 2); Today/Upcoming/filters unchanged. Status `review`.
- 2026-11-14: adversary (separate agent), no blockers. Fixed, test first: (3) a project page headed by section repeated the section on rows (`RowPage.sectionHeads` from `showsSectionHeads(arrangement.groups)` replaces the `headed` boolean); (4) a failed `get_reminder_settings` spun forever, now the status line says "Settings couldn’t load. Close and open them again."; (5) Escape, the swipe back and focus didn't work while loading, now loading and loaded share one shell (`shell()` in `Settings.tsx`) and the screen takes focus on open; (6) the spinner keeps turning under Reduce Motion (slower, 1.6s), as iOS's does; (7) the status line is always in the page (`role="status"`, empty, then "Loading settings"), so VoiceOver reads it; (9) a test comment that contradicted its assertion; (11) an empty project page's empty state gets the 12px gap too. Kept as is: (1) on desktop too, project-page rows drop their project and Search's placeholder is "Search tasks" (Noah's rule: all platforms by default; the redundancy is the same there); flagged to Noah. (2) the artifact said a sub-task always lives in its parent's project; false (`TaskMove` on a sub-task keeps `parent_id`), so a moved sub-task's parent shows as a context head that never named its project; artifact text corrected (version 2). (8) focus falls to `body` when the window crosses 900px with the dismiss button focused: nit, not fixed. (10) "Search tasks" clips again from AX3 at 375pt: nit, not fixed.
- 2026-11-14: after-build layout snapshot `diag-logs/20261114-084900-layout-snapshot/`; `layout-diff.sh` against the baseline: 3 differences, all Settings' × (`button.icon-btn.modal-close` and its icon), as planned. Simulator scratch scenario (project gap): E2E and Inbox first card 14pt under the title, no row names a project; Today unchanged; Inbox with completed: last card ends 58pt above the +. `cargo fmt --check`, clippy, `cargo test` (529 passed), `pnpm check` pass.
- 2026-11-14: design review (separate agent; preview at 375 light and dark, 1200, the simulator screenshots): all eight match the artifact; desktop has no unintended changes. Fixed: the load error said "Close" where the phone has Back, now "Couldn’t load settings. Open Settings again to retry."; nothing said descriptions and labels are searched once the placeholder got shorter, so the Search hint now starts "Searches titles, descriptions and labels." Left as nits: "Completed" is 14px beside 17px section headings (older than this step); the light theme's spinner track is faint (`--divider`, as in the artifact); the pressed dim has no fade-back; the desktop title gap stays 2px (the step only moves the phone's).
- 2026-11-14: verified on the final build: `cargo fmt --check`, clippy, `cargo test` (529), `cd web && pnpm check` (1556 Vitest); layout snapshot `diag-logs/20261114-090113-layout-snapshot/` vs baseline: only Settings' × (3 boxes); project-gap scenario as before. Waiting on Noah's approval to squash.
- **Phone check** (only the phone can show): the pressed dim under a real finger; the spinner on a slow first open of Settings; Settings' swipe back while loading; the title gap and the + room with real data.
- 2026-11-14: /simplify (reuse, simplification, efficiency, altitude agents). Applied: completed rows use `rowLocation` like open rows (one rule; on a project page headed by something other than sections they now show their section too); Settings' loading state is its own `Loading` component (its 300ms timer ends when the settings arrive) and the head and menu backdrop live in `shell()`; TaskRow's bottom row is one `bottom`/`project` check; `searchHint` builds on one sentence; Settings tests share `mount()` and an `it.each`; `.section-block` left the gap rule (it has 18px of its own); `.modal-head`'s no-op `justify-content` and the `rowPage` `useMemo` went. Skipped: replacing `RowPageContext` with mapped props, a `{name, sub}` shape instead of putting a lone section in `project`, and turning `.fab-spacer` into `.list-body` padding (each reshapes more than this step; noted for later). `pnpm check` green (1555).
- 2026-11-14: second /simplify pass: one `rowLocationOf(locations, id, page)` for open and completed rows (`CardList`, `MainPane`), `sectionHeads` inlined. Skipped: collapsing TaskRow's two bottom-row branches (`bottomLayout` predates this step). `pnpm check` green (1557).
- 2026-11-14: Noah approved the step; squashed onto `design/hig`. Status `done`.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- `scripts/sim-checks/head-collapse.js` opens "Home improvement projects for…" and "Supercali…", which the iPhone 17 simulator's test data no longer has, so it stops after its first check (before this step too).
- Cards on a project page can show another project's parent as a context head (a sub-task moved on its own) with nothing saying which project it's from (`CardHead`); not new.
- On a short page (Home with Completed shown at 375) the list scrolls only ~30px and the header stops half-collapsed, the shrinking title beside ☰ under the icons (`headScroll.ts`; not this step).
- The desktop title gap is still 2px (first card right under the title at 900px and up); the same spacing argument as the phone applies.
- `Sidebar.test.tsx > editing and deleting a filter` failed once under the full `pnpm check` (container null in `pickFromMenu`) and passed 5/5 alone and on the next full run: a timing flake, not this step.
