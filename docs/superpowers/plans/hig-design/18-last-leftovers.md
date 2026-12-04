# Step 18: The last leftovers before the merge

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-30) |
| Branch | `design/hig`, from 7547aaf (step 17) |
| Depends on | steps 1–17 |
| Severity | 🟢 Minor (polish and code health) |
| Decision for Noah | A1, B2, C1 (2026-11-30) |
| Artifact | A–C: [options](https://claude.ai/artifact/2Rz3ehBJVhPSn7o2m54S16). D changes no look: no artifact; the layout diff stands in for one |
| Plan | none written: four CSS rules and one markup change, each with a test (Log) |

## Where to start in the code

- A: `.search-input` in `web/src/styles/app.css` (and its phone rule in the `max-width` block), `web/src/screens/SearchPane.tsx`.
- B: `.modal-loading` in `app.css`, `web/src/settings/Settings.tsx`.
- C: `.icon-btn:active > *, .view-toggle:active > *, .tv-round:active > *` in `app.css`.
- D: `RowPageContext` (`web/src/lists/locations.ts`, `CardList.tsx`, `MainPane.tsx`); `rowLocation` (`web/src/lists/rowLayout.ts`); `.fab-spacer` (`MainPane.tsx`, `app.css`); TaskRow's two bottom-row branches and `bottomLayout` (`web/src/lists/TaskRow.tsx`, `rowLayout.ts`).

## The step

The index's Open items that weren't a phone check, after step 17. All 17 steps are done; this clears what's left before `design/hig` merges.

- **A. "Search tasks" clips at the largest sizes** (step 4's design nit). Measured in the browser preview at 375 pt: the Search screen's field is a fixed 44 px tall with its text at 16/17 rem. At AX3 (40 px root) "Search tasks" just fits (230 px of 243); from AX4 (47 px) it clips (270 of 243; 304 at AX5) and the text is taller than the field. The index said AX3; it's AX4. Decision.
- **B. The light theme's Settings spinner track is faint** (step 4's design nit): the ring's track is `--divider` (#efefef) on white. Decision.
- **C. The pressed dim snaps back** (step 4's design nit): icon buttons dim to 45% while pressed and return at once. Decision.
- **D. Code cleanups deferred from step 4's /simplify** (no visual change): the page's row rule as props instead of `RowPageContext`; a `{ name, sub }` shape for a row's location instead of `rowLocation` putting a lone section in `project`; `.fab-spacer` as `.list-body` bottom padding; TaskRow's two bottom-row branches collapsed (and maybe `bottomLayout`).

## Log

**2026-11-30: set up.** Open items checked:
- In: the three design nits (A–C) and the four code cleanups (D).
- Step 17 found: "the Sidebar search's Escape didn't clear it" isn't a bug: with a real key press in the browser preview (1100 px) "abc" clears; the earlier check used a synthetic event. Struck.
- Step 17 found: the sort direction menu covering the sheet's "Group under headings" label is as designed: it opens above its button when there's no room below (iOS pull-down menus cover what's above them the same way), right edge on the button's. Struck, not changed.
- Before changing a look: `git log -S` on the three rules and `docs/superpowers/specs` show no earlier decision on any of them.

**Artifact (2026-11-30):** [options](https://claude.ai/artifact/2Rz3ehBJVhPSn7o2m54S16), light and dark. A: **A1 the field's text stops growing at AX1 (26 pt), field stays 44 pt (recommended)** / A2 the field grows and the placeholder shortens to "Search" when "Search tasks" won't fit. B: B1 a stronger track (`--border-strong`) / **B2 the iOS activity indicator, eight fading spokes (recommended)**. C: **C1 dim at once, fade back over 0.2 s on release (recommended)** / C2 fade both ways (0.15 s). Waiting for Noah.

**Decision (Noah, 2026-11-30): A1, B2, C1**, the three recommendations.

**Built (tests first):**
- D 2ca267b (a subagent that stopped on an auth error before reporting; its tree was complete, type-checked and its 324 tests passed; reviewed and committed): `RowPage` passed to rows as props (`RowPageContext` gone); `rowLocation` returns a `RowPlace` `{ name, sub }` (`placeOf`); `.fab-spacer` became `.list-scroll.fab-room > .list-body` padding (96 + 88 = 184 px; 80 + 164 = 244 px under the phone rule), only where the spacer was drawn; TaskRow's bottom row in one branch, `bottomLayout` gone. The MainPane snapshot changed only by the spacer `div`.
- A1, B2, C1 c30a205 (`styles/lastLeftovers.test.ts`, the Settings loading test counts eight spokes): `.search-input` text `min(16rem / 17, 26px)`; `.modal-loading` eight spokes (`<i style="--i">`, `steps(8)`), no track; `.icon-btn > *, .view-toggle > *, .tv-round > *` fade back over 0.2 s, `:active` dims at once with `transition: none`, Reduce Motion no transition.
- df52086: in the browser preview at 375 pt the cap didn't apply: on touch, `input:not([type="checkbox"]), textarea, select` (the "no iOS zoom" rule, 0,1,1) outranked `.search-input` (0,1,0). Added `input.search-input` right after it in the same block (16 px at the default size, so iOS still doesn't zoom); the test now checks the touch rule and its order. After: 26 px text, 159 of 243 px, from AX1 to AX5.
- Widths: A1 applies at every width (the Search screen's field; the sidebar's own field is unchanged); B2 at every width (Settings is a screen on the phone, a dialog at 900 px and up); C1 every icon button at every width; D nothing visible.

**Adversary (Sonnet, by reading; tsc and 966 tests in the touched areas):** no failures. D held: `CardList`'s three callers pass `page` (TypeScript-required, so none falls back to the old context default); Search and completed rows give the same place text; the bottom row's DOM order and classes match for every when / labels / project combination; `fab-room` is on exactly the pages that drew the spacer; `box-sizing: border-box` keeps the touch `min-height` total. A1, B2, C1 held. One nit fixed (ed1355c, with a test): under Reduce Motion the spinner turned smoothly (an older `!important` override); it keeps its eight steps, slower.

**Design review:** done in the browser preview against the artifact, no separate agent (three small rules, measured): A1 "Search tasks" fits at 26 px from AX1 to AX5 (159 of 243 px; was 304 at AX5), 16 px at the default; B2 the spokes read on `--page` light and dark; C1 the computed transition on a real icon button's child is `opacity 0.2s ease-out`.

**Verified (2026-11-30):**
- Gate on HEAD, each exit 0 (`diag-logs/step18-verify.txt`): `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, the iOS clippy, `cargo test` (keel-core 442), `pnpm check` (1880 tests), `scripts/check-bindings.sh`. (A first run lost three commands to zsh not splitting a command held in a variable, and Biome caught the new test file's formatting; both fixed.)
- Layout: step 17's `web/src` (7547aaf) and HEAD built and snapshotted on the same simulator data (the scenarios since step 17 had added tasks, so the step 17 snapshot no longer compared). With the old keys renamed (`div.list-scroll` → `div.fab-room.list-scroll`, the new class on that ancestor), 3256 vs 3250 boxes and 6 differences: the six `.fab-spacer` boxes, one per screen, and nothing else, so `.list-body` keeps the same height (`diag-logs/step18-layout-diff.txt`).
- Simulator (iPhone 17), HEAD before the Reduce Motion nit: `sheets.js` 124, `menus.js` 25, `font-sizes.js` 15, `navigation.js` 34 after its seed; no FAIL.

**Phone check:** the pressed fade under a real finger (back, •••, View options); the spinner on a slow first open of Settings (step 4's item); the Search field at AX4 / AX5.

**2026-11-30: approved** by Noah; squashed into one commit on design/hig.

### Found elsewhere

- ~~`scripts/sim-checks/settings.js` opens Settings through the drawer's `.menu-btn`, which step 14 replaced with the tab bar; it stops on its first line and logs nothing.~~ Fixed at Noah's request (2026-11-30): it opens Settings from Browse (the sidebar's gear where there's no tab bar) and its Escape checks say PASS / FAIL. On the simulator: opened from Browse; Escape closes the ⓘ note, then a menu, then Settings, each leaving the layer under it (`diag-logs/20261130-091527-settings/`).

Problems noticed during this step that belong to another step or a new issue.
