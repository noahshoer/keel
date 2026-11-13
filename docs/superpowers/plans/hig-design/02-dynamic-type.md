# Step 2: Dynamic Type

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-13) |
| Branch | `design/hig` |
| Depends on | step 1 |
| Severity | 🔴 Critical |
| Decision for Noah | Which elements cap their growth, and at what size |
| Artifact | [Keel Dynamic Type](https://claude.ai/artifact/Kkuvnv3xKsrRF9EKu77w74) |
| Plan | [2026-11-13-dynamic-type.md](../2026-11-13-dynamic-type.md) |

## Where to start in the code

- `web/src/styles/app.css` (every `font-size`; the touch rules are under `@media (max-width: 700px) and (pointer: coarse)` and the coarse-pointer block near line 800)
- `web/src/screens/headScroll.ts` (title collapse distances in px)
- `web/src/editor/keyboardAnchor.ts`, `glide.ts`, `popover.ts` (`--card-room`, `fitText`)
- `web/src/editor/TimeWheel.tsx`, `Scheduler.tsx` (wheel and calendar sizes)
- `scripts/sim-checks/font-sizes.js`, `head-collapse.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** every size is fixed `px`, so text ignores the iPhone's text size setting. HIG: Typography → Supporting Dynamic Type.
- **Artifact:** Today, the task view, the add card and Settings at the default size, at XXL and at the largest accessibility size, showing where rows wrap and what is capped.
- **Decision:** which elements cap their growth (badges on a row, pills, the top bar) and at what size.
- **From step 1 (2026-11-13):** Keel keeps **Inter on every platform**. Take only the *size* from the system: `font: -apple-system-body` is a shorthand that also sets the family to San Francisco, so either set it on `html` and keep Inter on `body` (as `body` does today), or read the size some other way. A test should prove the family stays Inter on touch Apple devices.
- **Plan outline:** on touch Apple devices, `html { font: -apple-system-body; }` sets the root; every size in `app.css` moves to `rem` relative to 17 px (a table of old → new in the plan); capped elements use `min()`; desktop keeps today's sizes by setting the root to 17 px there. Line heights become unitless.
- **Tests:** a Vitest that fails on any `font-size: <n>px` left in the touch rules of `app.css`; `font-sizes.js` extended to read sizes at a larger content size (`xcrun simctl ui <udid> content_size extra-extra-large` before launch) and check that they grew; `contrast.test.ts` unchanged.
- **Adversary focus:** the largest accessibility size on a 320 pt screen; the collapsing title (`headScroll.ts` distances are in px); the add card on the keyboard (`--card-room`); the time wheel; the calendar grid.
- **Phone check:** change Settings → Display → Text Size while Keel is open, then return to it (WebKit re-reads the size on return).

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-13: Branch `design/02-dynamic-type` cut from `design/01-typeface`, not from `main`, because the roadmap files are only on that branch so far.
- 2026-11-13: Artifact published: [Keel Dynamic Type](https://claude.ai/artifact/Kkuvnv3xKsrRF9EKu77w74). It shows Today, the task view, the add card (on a stand-in keyboard) and Settings captured from the browser preview (375 pt, mock data plus one long title), with every `px` font size and line height multiplied by body / 17 for Default (17), XXL (21) and AX5 (53), in light and dark. Three cap options: A none; B (recommended) screen titles stop at 40 px, row badges, the date under the title and pills stop at 22 px, everything read grows fully; C nothing past AX1 (28 pt body), titles at 40 px. Status `deciding`.
- What the artifact showed, for the plan whichever option wins: Settings rows keep their value beside the name, so at AX5 the explanation wraps one word per line (stack the value under the name at accessibility sizes); the add card's pills have a fixed 44 px height and the title runs out of `--card-room`; the task view's header area is fixed, so its title overlaps at AX5; icons keep their size (whether they grow is a follow-up question).
- 2026-11-13: Noah leans to B, but saw at AX5 that the sub-task counter, labels and date broke the row, icons didn't scale and the check circle didn't move. Cause: the badge text takes its size from `.task-when` / `.task-bottom`, which the B caps had missed, so it inherited 44 px while icons stayed fixed px. Artifact v2 adds a "Layout fixes" switch showing what the plan would do with any option: badges take the badge size and wrap (the project moves down rather than truncating); icons in text follow their text's size up to 28 px (top bar, drawer and + keep theirs); the check circle grows with the title from 26 to 44 px and centers on the title's first line; task-view sub-task rows put the count under the title with the chevron on the right; Settings rows with a menu stack the value under the name at accessibility sizes; add-card pills get `min-height: 44px`. Waiting on Noah to confirm B with these fixes.
- 2026-11-13: **Decision (Noah): option B plus the layout fixes in artifact v2.** Screen titles stop at 40 px; row badges, the date under the title and pills stop at 22 px; everything read grows to AX5. Badges wrap at their own size, icons in text grow (to 28 px), the check circle grows 26 → 44 px and centers on the title's first line, sub-task rows put the count under the title, Settings menu rows stack at accessibility sizes, pills get a 44 px minimum height. The + button keeps its size.
- 2026-11-13: Plan written: [2026-11-13-dynamic-type.md](../2026-11-13-dynamic-type.md). The time wheel and the calendar count as pills (22 px cap), so their 36 / 40 px rows stay. Status `planned`.
- 2026-11-13: Plan revised after Noah asked whether every size is tested and whether the default stays today's layout:
  - The Vitest checks now run at all 12 iOS sizes (xS 14 through AX5 53).
  - Every layout fix sits behind `data-text-size`, which is unset at L and below, so the default keeps today's layout.
  - New Task 6 diffs every element's box at the default size between the Task 1 build and the branch, in the simulator and in the browser preview.
  - Task 7 runs the simulator at all 12 sizes, with expected values per size and four screenshots each.
  - The check circle never shrinks below 26 px, so its tap area stays at 44 pt at the smaller sizes.
- 2026-11-13: Noah chose native execution. Implemented Tasks 1–7 on `design/02-dynamic-type` (commits 5a45aa5..d7d87ba). Status `review`.
  - **Default size is today's layout:** an element-by-element snapshot (`scripts/sim-checks/layout-snapshot.js`, `scripts/layout-diff.sh`) of Today, the task view, the add card and Settings shows 0 differences before vs after. That covers the browser preview at 375 px (1115 boxes) and 1200 px desktop (1438 boxes), and the iPhone 17 simulator with real data (2287 boxes). The shapes inside SVG icons are left out (WebKit snaps them a pixel either way); the icons' own boxes are compared.
  - **Every size:** `scripts/sim-dynamic-type.sh` ran all 12 iOS text sizes in the simulator (`diag-logs/20261113-144828-dynamic-type/`). Every size gives the planned root, badge, check, `data-text-size` and Settings-row values; Inter is loaded; nothing scrolls sideways on any screen.
  - **Found and fixed while verifying:**
    - Sizes written as 4-decimal rem drifted 1 px a dozen rows down. Each size is now written as today's px over 17.
    - The deadline flag is 14 px and the all-done sub-task icon 16 px; both now have their own rules.
    - At AX5 the streak's best/goal squeezed "0 day streak" to a letter per line. They now stop at 22 px and wrap under it at accessibility sizes.
    - Settings was clipped to the drawer's width at AX5, because iOS WebKit clips a fixed element to a scrolling ancestor once it overflows. Settings is now portaled to `body`.
  - Vite's CSS minifier folds `calc(14rem / 17)` back to `.823529rem`, so the shipped CSS is 6-digit rounded (13.999993 px in WebKit). It's invisible: every box matches.
- 2026-11-13: **Adversary** (separate subagent) found 6 problems:
  - Unitless line heights met font sizes set in other rules: the task view's description at 900 px and up went from a 20 to an 18.67 px line, and the time wheel on touch from 36 to 38.25 px.
  - Touch screens at 900 px and up (iPad) got the phone's panel icon sizes.
  - The calendar's month title and Time / Repeat labels weren't capped.
  - Settings names ran under their switch at AX5.
  - The completion marks scrolled sideways at 320 pt.

  **Design review** (separate subagent) found the task view's "+ Field" pills out of line at AX5, and the streak flame not growing.
  
  All are fixed in commit `723c17b`, each with a failing test first. Afterwards:
  - The layout snapshot (now with a task's description open) is again unchanged at the default size: browser 375 px and 1200 px, and the simulator with real data (2804 boxes; Settings compared across its move to `body`).
  - All 12 sizes pass in the simulator (`diag-logs/20261113-150800-dynamic-type/`).
- 2026-11-13: **Verified:**
  - `cargo fmt --all --check` passes.
  - `cargo clippy --all-targets -- -D warnings` passes.
  - `cargo test` passes (529).
  - `cd web && pnpm check` passes (1527 Vitest tests).
  - `cargo clippy --target aarch64-apple-ios` fails locally while building the parked glass plugin's Swift package (Xcode 27). This branch changes nothing under `crates/`, and CI runs that check.
- **Questions for Noah** (from the design review; each would change the decision):
  - Section heads (Overdue, Today) grow uncapped, so from AX1 they are larger than the 40 px screen title.
  - At XXL, Settings rows with a menu are cramped beside their value; they only stack from AX1.
  - Task-view field rows ("23 Oct", "Every day") grow as body text, about 50 px at AX5.
- 2026-11-13: Noah approved the step. The roadmap now lives on one branch, `design/hig`: steps 1 and 2 (`design/01-typeface`, `design/02-dynamic-type`) are squashed into its first commit. Not merged to `main`, not pushed. Phone checks below are still open.

### Phone check

- Change Settings → Display → Text Size while Keel is open, then return to it. Sizes, rows and the collapsing title should follow without a relaunch.
- The add card at AX3 and AX5 while typing: the line you're typing stays in view, and two lines of title remain when a picker opens.
- At xS, focusing a field doesn't zoom the page (the filter and search fields are about 13 px there).
- The time wheel and the calendar at AX5.
- The stacked Settings value at AX1: is it about 5 pt to the right of the name, as in the simulator?

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- Escape doesn't close the add card in the browser preview (the scripts' `escape()` leaves it open), at any text size. Seen while scripting; not checked on the phone.
- Settings sat inside the drawer's scroll container, so at the default size a drawer long enough to scroll would have clipped Settings the same way. Fixed here by the portal, but it was a latent bug independent of Dynamic Type.
