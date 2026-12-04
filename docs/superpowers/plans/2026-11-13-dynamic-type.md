# Dynamic Type Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the iPhone, Keel's text follows Settings → Display → Text Size. Option B caps apply, along with the layout fixes from the step 2 artifact. The desktop layout stays pixel for pixel as it is today.

**Architecture:** The root font size becomes the text size. On touch WebKit it is `html { font: -apple-system-body }`, which is 17 px at the default size and 53 px at AX5. Everywhere else it is a fixed `17px`. Every `font-size` in `app.css` moves to `rem` (old px ÷ 17), so at a 17 px root nothing changes. Capped groups use `min(<rem>, <cap>px)`. Line heights become unitless. Icons in text and the check circle get `min(rem, px)` sizes. A small screen module puts `data-text-size` (`"large"` above the default, `"ax"` at accessibility sizes) on `<html>`. Every layout fix hangs off that attribute, so the default size keeps today's layout exactly. The collapsing title reads its distances from the rendered title instead of constants.

**Tech Stack:** CSS (`web/src/styles/app.css`), TypeScript + Vitest (`web/src`), the keel-ios sim-check runner (`scripts/sim-check.sh`).

**Spec:** `docs/superpowers/plans/hig-design/02-dynamic-type.md` (step file, with the decision in its Log) and the artifact https://claude.ai/artifact/Kkuvnv3xKsrRF9EKu77w74 (v2, option B, layout fixes on).

## Global Constraints

- Branch `design/02-dynamic-type` (cut from `design/01-typeface`). Commit per task. Merging and pushing each need Noah's approval.
- Keel keeps **Inter on every platform**. Only `html` gets `-apple-system-body`. `body` keeps its `font-family` list starting with `"Inter"`.
- Body text size at the default setting is **17 px**: 1 rem = 17 px. Convert px with `px / 17`, rounded to 4 decimals.
- Caps (option B): screen titles at **40 px**; row badges, the date under the title, pills, the time wheel and the calendar at **22 px**; icons in text at **28 px**; the check circle **26 → 44 px**, never below 26. Everything else grows without a cap.
- An accessibility size means a root of **28 px or more** (AX1 = 28 pt body).
- **The default text size (Large, 17 px root) renders today's layout exactly**, on the phone and on the desktop. Every layout fix applies only above the default (`[data-text-size]` present). Task 6 proves it element by element.
- iOS's 12 text sizes and their root px (body size), used by the tests and the simulator run: xS 14 · S 15 · M 16 · **L 17 (default)** · XL 19 · XXL 21 · XXXL 23 · AX1 28 · AX2 33 · AX3 40 · AX4 47 · AX5 53. `xcrun simctl ui <udid> content_size` names: `extra-small`, `small`, `medium`, `large`, `extra-large`, `extra-extra-large`, `extra-extra-extra-large`, `accessibility-medium`, `accessibility-large`, `accessibility-extra-large`, `accessibility-extra-extra-large`, `accessibility-extra-extra-extra-large`.
- Desktop (`pointer: fine`, any width) keeps today's computed sizes. The baseline test in Task 1 proves it.
- The floating + button, the top bar, drawer icons and `.brand` keep their px sizes.
- Data rules don't change. This step is screen-only, so it has no Rust changes.
- Touch targets stay at least 44 pt. `contrast.test.ts` stays unchanged and passing.
- Liquid Glass stays parked. `.native-glass` rules are converted like the others (sizes stay the same at 17) and get no further work.

## Review Focus

1. **Text size changed while Keel is open.** On return, sizes, `data-text-size` and the collapsing title's distances all update without a relaunch. Pinned by `textSize.test.ts › re-reads on visibilitychange` (Task 4) and `headScroll.test.ts › attach re-measures on keel:text-size` (Task 5).
2. **A 320 pt-wide screen at AX5.** Badge rows wrap and the page never scrolls sideways. Pinned by the `no sideways scroll` check line in `font-sizes.js` at every size (Task 7), and checked at 320 px in the browser preview during verification.
3. **Desktop drift.** One forgotten rule shifts the desktop by a pixel. Pinned by `fontSizes.test.ts › every px size is unchanged at a 17px root` (Task 2), and for the phone's layout by the element-by-element snapshot diff (Task 6).
4. **Inter silently replaced by San Francisco** through the `font` shorthand. Pinned by `fontSizes.test.ts › only html takes the system body size` (Task 2) and the `body font` check line (Task 7).
5. **A selector that should be capped but isn't** (what broke the badges in artifact v1). Pinned by `fontSizes.test.ts › capped groups stop at their cap at a 53px root`, which lists the meta selectors by name (Task 2).

---

### Task 1: Read app.css declarations; record today's px baseline

**Files:**
- Create: `web/src/styles/cssDecls.ts`, `web/src/styles/cssDecls.test.ts`
- Create: `web/src/styles/px-baseline.json` (generated once, committed)
- Create: `web/scripts/px-baseline.ts` (writes the JSON; kept so the baseline can be regenerated from git history)

**Interfaces:**
- Produces: `type Decl = { media: string[]; selector: string; prop: string; value: string }`, `readDecls(css: string): Decl[]` (comments stripped, `@media` / `@supports` preludes stacked outer → inner, one entry per declaration). Also `resolvePx(value: string, rootPx: number, fontPx?: number): number | null`, which understands `Npx`, `Nrem`, unitless numbers (× `fontPx`), `min(a, b)`, `max(a, b)`, `clamp(a, b, c)` and `calc()` with `+ - * /` over those. It returns `null` for anything else (`inherit`, `normal`, `var()`).
- Produces: `px-baseline.json`, shaped `Array<{ media: string[]; selector: string; fontSize?: number; lineHeight?: number }>`. It holds every rule in today's `app.css` with a px `font-size` or px `line-height`.

- [ ] **Step 1: Write the failing tests** in `cssDecls.test.ts`:
  - `readDecls` on `"a{font-size:14px}@media (pointer: coarse){.b{line-height:19px}}"` returns two decls; the second has `media: ["(pointer: coarse)"]`.
  - It strips `/* … */`, including braces inside comments.
  - `resolvePx("0.8235rem", 17) ≈ 14` (±0.01), `resolvePx("min(0.8235rem, 22px)", 53) === 22`, `resolvePx("1.3571", 17, 14) ≈ 19`, `resolvePx("max(0px, calc((1.3529rem - clamp(26px, 1.5294rem, 44px)) / 2))", 53) ≈ 13.85` (so `clamp()` is understood too), `resolvePx("inherit", 17) === null`.
- [ ] **Step 2: Run** `cd web && pnpm vitest run src/styles/cssDecls.test.ts`. Expect FAIL (module missing).
- [ ] **Step 3: Implement `cssDecls.ts`.** A brace-counting scanner, with no new dependency (`check:deps` vets every added package).
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Write `web/scripts/px-baseline.ts`** (`node scripts/px-baseline.ts` reads `src/styles/app.css` and writes `src/styles/px-baseline.json`). Run it on the unchanged `app.css`. Expect about 169 font-size and 56 line-height entries.
- [ ] **Step 6: Commit** `test: read app.css declarations and record today's px sizes`.

### Task 2: Root size, rem font sizes, unitless line heights, caps

**Files:**
- Create: `web/src/styles/typeGroups.ts`, `web/src/styles/fontSizes.test.ts`
- Modify: `web/src/styles/app.css` (the `html, body` rules near line 219, then every `font-size` / `line-height`)

**Interfaces:**
- Consumes: `readDecls`, `resolvePx`, `px-baseline.json` (Task 1).
- Produces: `typeGroups.ts` exporting `TITLE_CAP = 40`, `TEXT_CAP = 22`, `ICON_CAP = 28`, `ROOT_PX = 17`, `AX_ROOT_PX = 28`, `TEXT_SIZES: ReadonlyArray<{ name: string; simctl: string; rootPx: number }>` (the 12 sizes from Global Constraints, in order), `groupOf(selector: string): "title" | "meta" | "pill" | "body"`. Matching is by whole class name (`.due` must not match `.due-chip`), checking title, then meta, then pill:
  - title: `.view-title`, `.modal-title`, `.tv-title`
  - meta: `.task-when`, `.task-bottom`, `.task-deadline`, `.task-project`, `.task-count`, `.task-subtasks`, `.task-repeat`, `.reminder-tag`, `.due`, `.deadline`, `.pill-tag`, `.mark-name`, `.view-sub`, `.tv-crumb`, `.tv-sub-head`, `.arrange-sub`, and `.muted` when it sits inside `.section-title`
  - pill: `.chip`, `.chip-btn`, `.tv-pill`, `.wheel-item`, `.cal-day`, `.cal-head`, `.sched-head`

  The wheel and calendar count as pills, so their 36 / 40 px rows (`wheel.ts` `ROW`, `CalendarMonths.tsx`) stay as they are.

- [ ] **Step 1: Write the failing tests** in `fontSizes.test.ts` (read `app.css` from disk, as `contrast.test.ts` does):
  - `no px font sizes`: every `font-size` value is `inherit`, a `rem` value, or `min(<rem>, <n>px)`.
  - `no px line heights`: every `line-height` is unitless, `normal` or `inherit`.
  - `every px size is unchanged at a 17px root`: for each `px-baseline.json` entry, the decl with the same `media` + `selector` resolves within ±0.01 px of the baseline at `rootPx = 17`. Line heights resolve with that rule's font size.
  - `capped groups stop at their cap at every size` (`it.each(TEXT_SIZES)`): for each decl whose `groupOf` is title / meta / pill, `resolvePx(value, rootPx) === Math.min(base × rootPx / 17, cap)` (±0.01), and at least one decl from each listed meta selector exists. `.task-when` and `.task-bottom` are asserted by name.
  - `body text follows every size` (`it.each(TEXT_SIZES)`): `.task-content`, `.setting-name`, `.setting-hint`, `.tv-sub-body`, `.tv-desc` and `.name` resolve to `base × rootPx / 17` (±0.01).
  - `sizes never shrink as the setting grows`: for every decl, the resolved value at each size is ≥ its value at the size before.
  - `only html takes the system body size`: exactly one decl has `value` `-apple-system-body`. Its selector is `html`, its media is `["(pointer: coarse)", "(font: -apple-system-body)"]` (the `@supports` prelude), and the `body` rule's `font-family` starts with `"Inter"`.
  - `the root is 17px elsewhere`: `html { font-size: 17px }` exists with no media.
- [ ] **Step 2: Run** `pnpm vitest run src/styles/fontSizes.test.ts`. Expect FAIL on every test except the baseline one, which fails only after conversion if something drifts.
- [ ] **Step 3: Add the root rules:** `html { font-size: 17px; }` and, after it, `@media (pointer: coarse) { @supports (font: -apple-system-body) { html { font: -apple-system-body; } } }`. Change body's `font-size: 14px` to rem.
- [ ] **Step 4: Convert every size.** Uncapped: `px/17 rem`. Capped: `min(<px/17>rem, <cap>px)`. Line heights: `lh / fs` of the same rule, 4 decimals (every px line height in `app.css` shares its rule with a px font size). A throwaway script is fine; don't commit it. Then review the diff by hand.
- [ ] **Step 5: Run** `pnpm vitest run src/styles`. Expect PASS, `contrast.test.ts` included.
- [ ] **Step 6: Commit** `feat: text sizes follow the iPhone's text size, capped per option B`.

### Task 3: Icons in text and the check circle

**Files:**
- Modify: `web/src/styles/app.css` (a new block `/* Dynamic Type: icons that sit in text, and the check circle */` after the task-row rules)
- Modify: `web/src/styles/fontSizes.test.ts`

**Interfaces:**
- Consumes: `resolvePx`, `ICON_CAP`, `TEXT_CAP` (Tasks 1–2).
- Produces: CSS only.

Each icon gets `width` and `height` of `min(<px/17>rem, <cap>px)`. The cap is `px × 22/14` (rounded to 1 decimal) for icons beside badge or pill text, and `min(px × 53/17, 28)` beside body text. CSS width and height override the `size` attribute that Phosphor and `Drawn` set, so `icons.tsx` doesn't change. The icons:
- `.task-when svg`, `.task-bottom svg`, `.task-deadline svg` (12 px), `.subtask-icon svg` (15 px), `.reminder-tag svg` (14 px);
- `.tv-field-btn svg` (20 px), `.tv-field-btn .tv-streak-stat svg` (16 px), `.tv-sub .card-chev svg` (16 px), `.tv-add-sub svg` (14 px);
- `.on-keyboard .chip-btn svg` and the priority / tag variants (16 px), `.tv-pill svg`.

Check circle (touch): `.check { width/height/min-width: clamp(26px, 1.5294rem, 44px) }`. It never goes below today's 26 px, so at the smaller sizes the tap area (`::after`, inset −9 px) stays at 44 pt. Then:
- `.task-row > .check { margin-top: max(0px, calc((1.3529rem - clamp(26px, 1.5294rem, 44px)) / 2)) }`
- `.tv-sub > .check { align-self: flex-start; }` with the same formula against that row's title line height
- `.tv-titleline > .check` against `calc(min(1.4118rem, 40px) * 1.2083)`
- `.check .icon svg.done-mark` at 60 % of the circle

The `::after` hit area stays.

- [ ] **Step 1: Write the failing tests** (`icons and check` describe block):
  - `it.each(TEXT_SIZES)`: each listed icon selector's width and height resolve to `min(old × rootPx / 17, cap)`, exactly the old px at 17.
  - `it.each(TEXT_SIZES)`: `.check` resolves to `clamp(26, 26 × rootPx / 17, 44)` (26 at and below 17, 44 from AX2 up), and `.task-row > .check` margin-top to `max(0, (23 × rootPx / 17 − check) / 2)` (0 at 17, `13.85 ± 0.1` at 53).
- [ ] **Step 2: Run** and expect FAIL. **Step 3:** Add the block. **Step 4:** Run and expect PASS.
- [ ] **Step 5: Commit** `feat: icons in text and the check circle grow with the text`.

### Task 4: Accessibility sizes: `data-text-size` and the layout fixes

**Files:**
- Create: `web/src/shell/textSize.ts`, `web/src/shell/textSize.test.ts`
- Modify: `web/src/app/App.tsx` (install next to `installUnderPage`, around line 50)
- Modify: `web/src/styles/app.css`, `web/src/styles/fontSizes.test.ts`

**Interfaces:**
- Produces: `textSizeLevel(rootPx: number): "large" | "ax" | null`. It returns `null` at or below `ROOT_PX` (17, today's layout, and the smaller sizes), `"large"` above 17 and below 28, and `"ax"` from `AX_ROOT_PX` (28) up. Also `installTextSize(doc: Document, win: Window): { uninstall(): void }`. It reads `parseFloat(getComputedStyle(doc.documentElement).fontSize)` and sets `doc.documentElement.dataset.textSize` to the level, or removes the attribute for `null`. It re-reads on `visibilitychange` (when visible) and `pageshow`. When the root px changes it dispatches `new Event("keel:text-size")` on `win`.

CSS, all touch only. **Every rule here is behind `[data-text-size]`, so the default size keeps today's layout.**
- `[data-text-size] :is(.task-when, .task-bottom, .task-label-items) { flex-wrap: wrap; white-space: normal; row-gap: 2px; }`, `[data-text-size] .task-label-group { white-space: nowrap; }` and `[data-text-size] :is(.task-bottom .row-shrink, .task-row > .task-project) { flex-shrink: 0; max-width: 100%; }`. The project wraps to its own line instead of becoming "In…". It still sits at the right end (`margin-left: auto`).
- `[data-text-size] .on-keyboard .chip-btn { height: auto; min-height: 44px; }`.
- `[data-text-size="ax"] .setting-row:not(:has(> .switch)) { flex-direction: column; align-items: flex-start; gap: 4px; }`.
- `[data-text-size="ax"] .tv-sub-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 8px; }`, with `> .card-chev { grid-column: 2; grid-row: 1 / span 2; align-self: center; }`.

- [ ] **Step 1: Write the failing tests** in `textSize.test.ts`:
  - `it.each(TEXT_SIZES)`: `textSizeLevel(rootPx)` is `null` for xS–L, `"large"` for XL–XXXL and `"ax"` for AX1–AX5.
  - `install sets data-text-size from the root`: stub `getComputedStyle` to give `"53px"` → `"ax"`, `"21px"` → `"large"`, `"17px"` → no attribute.
  - `re-reads on visibilitychange`: root 17 → 33, fire `visibilitychange` with `visibilityState` visible. Expect the attribute `"ax"` and one `keel:text-size` event. A second fire with no change sends no event.
  - `uninstall removes the listeners`.
  - In `fontSizes.test.ts`, `layout fixes only above the default`: the layout rules above exist, and every selector in them that sets `flex-wrap`, `flex-shrink`, `max-width`, `min-height`, `flex-direction` or `grid-*` on those classes starts with `[data-text-size`. Also, `.on-keyboard .chip-btn` keeps its `height: 44px` outside the gate.
- [ ] **Step 2: Run** and expect FAIL. **Step 3:** Implement and wire it in `App.tsx` with a `useEffect`. **Step 4:** Run and expect PASS.
- [ ] **Step 5: Commit** `feat: badge rows wrap, Settings and sub-task rows reflow at accessibility sizes`.

### Task 5: The collapsing title measures itself

**Files:**
- Modify: `web/src/screens/headScroll.ts`, `web/src/screens/headScroll.test.ts`
- Modify: `web/src/styles/app.css` (the `@media (max-width: 700px) and (pointer: coarse)` header block near line 1553)

**Interfaces:**
- Consumes: the `keel:text-size` event (Task 4).
- Produces: `headMetrics(titlePx: number, rootPx: number): { collapseBy: number; liftBy: number; scaleTo: number }` with `collapseBy = Math.round(titlePx * 42 / 34)`, `liftBy = collapseBy - 8`, `scaleTo = Math.min(rootPx * 20 / 17, TEXT_CAP) / titlePx`. Also `headCollapse(scrollTop, collapseBy)`, `titleMove(scrollTop, collapseBy)` and `listFade(scrollTop, collapses, collapseBy)`, each now taking `collapseBy`. `attachHeadScroll` reads the title's computed `font-size` and the root's, and sets `--title-row` (px), `--title-lift` (px) and `--title-scale-to` on `target`. It measures again on `keel:text-size`.
- CSS: `--title-row` falls back to `calc(min(2rem, 40px) * 1.2353)`. `translate: calc(var(--title-move, 0) * 36px) calc(var(--title-move, 0) * var(--title-lift, 34px) * -1)`, `scale: calc(1 - var(--title-move, 0) * (1 - var(--title-scale-to, 0.5882)))`. `.content:has(.back-btn) { --title-row: 0px; }` stays, and JS doesn't set `--title-row` when the page has a back button.

- [ ] **Step 1: Write the failing tests:**
  - `headMetrics(34, 17)` → `{ collapseBy: 42, liftBy: 34, scaleTo: 20/34 }` (today's numbers).
  - `headMetrics(40, 53)` → `{ collapseBy: 49, liftBy: 41, scaleTo: 22/40 }`.
  - `headCollapse(42, 42) === 1`, `headCollapse(25, 49) ≈ 0.5`.
  - `attach re-measures on keel:text-size`: jsdom title with `font-size` 34 → 40, root 17 → 53. After the event, `target.style.getPropertyValue("--title-lift") === "41px"`.
  - Update the existing tests to pass `42`.
- [ ] **Step 2: Run** and expect FAIL. **Step 3:** Implement. **Step 4:** Run `pnpm vitest run src/screens` and expect PASS.
- [ ] **Step 5: Commit** `feat: the collapsing title follows the text size`.

### Task 6: Today's layout at the default size, element by element

The Vitest baseline proves the CSS values. This task proves the rendered layout: the same four screens give the same box for every element before and after the change, at the default size.

**Files:**
- Create: `scripts/sim-checks/layout-snapshot.js` (page JS for the sim-check runner; it also runs pasted into the browser preview's console)
- Create: `scripts/layout-diff.sh` (`scripts/layout-diff.sh <before.log> <after.log>` compares the `[check] box` lines and exits non-zero on any difference over 0.5 px, printing each one)

**Interfaces:**
- `layout-snapshot.js` opens, in turn, Today, the "Pack for the trip" task view (or the first task with sub-tasks), the add card with the title `Call the dentist to move my cleaning appointment today 5pm p2 @errand`, and Settings. For each screen it `check()`s one line per visible element: `box <screen> <tag.classes:nth-of-type path> x,y,w,h fontSize lineHeight`, with numbers rounded to 0.5. Times and dates are masked to `#`, so a run on another day matches.

- [ ] **Step 1: Write the scenario and the diff script.** To check the diff script, run it on two copies of one log and expect exit 0. Change one number by 1 and expect exit 1, naming the element.
- [ ] **Step 2: Take the "before" snapshot** at the Task 1 commit (no CSS changed yet). Check out that commit in a worktree, build for the simulator, set `content_size large`, and run `scripts/sim-check.sh <udid> scripts/sim-checks/layout-snapshot.js end@40`. Keep the log as `before.log`.
- [ ] **Step 3: Take the "after" snapshot** on the branch tip, same simulator and settings: `after.log`.
- [ ] **Step 4: Run** `scripts/layout-diff.sh before.log after.log`. Expect exit 0. Any difference is a bug in Tasks 2–5, so fix it there before going on. Repeat in the browser preview (375 px with touch emulation, and 1200 px desktop) by pasting the scenario into the console on `main` and on the branch.
- [ ] **Step 5: Commit** `test: layout snapshot proves the default size is unchanged`.

### Task 7: Every text size in the simulator, then verify

**Files:**
- Modify: `scripts/sim-checks/font-sizes.js`
- Create: `scripts/sim-dynamic-type.sh` (`scripts/sim-dynamic-type.sh <udid>` loops over the 12 `content_size` names in order. For each it sets the size, runs `scripts/sim-check.sh <udid> scripts/sim-checks/font-sizes.js today@6 view@9 card@12 settings@15 end@17`, and moves the output folder to `diag-logs/<stamp>-dynamic-type/<size>/`. At the end it sets the size back to `large` and prints one summary line per size.)
- Modify: `docs/superpowers/plans/hig-design/02-dynamic-type.md` (Log, Phone check)

- [ ] **Step 1: Extend `font-sizes.js`.** The scenario opens Today, then the task view, then the add card, then Settings, timed to the screenshots above. Before the existing lines, add `check()` lines for:
  - `root ${getComputedStyle(document.documentElement).fontSize}`
  - `body font ${getComputedStyle(document.body).fontFamily.split(",")[0]}` and `inter loaded ${document.fonts.check('17px Inter')}`
  - `text-size ${document.documentElement.dataset.textSize ?? "-"}`
  - `title ${f('.view-title')}`, `badge ${f('.task-row .task-when')}`, `check ${document.querySelector('.task-row .check').getBoundingClientRect().width}`
  - `no sideways scroll ${document.documentElement.scrollWidth <= innerWidth}`

  At the end, add `settings row ${getComputedStyle(document.querySelector('.setting-row:not(:has(> .switch))')).flexDirection}`. The scenario has to open Settings first: click the top bar's menu button (look up its selector in `web/src/screens`), then `.settings-btn`, with `sleep(800)` between them.
- [ ] **Step 2: Build and install for the simulator** (iPhone 17 `53917026-E8EC-4D54-8C70-A657555D8C47`): `cd crates/src-tauri && cargo tauri ios build --target aarch64-sim --debug`, then `xcrun simctl install <udid> gen/apple/build/arm64-sim/Keel.app`.
- [ ] **Step 3: Run every size:** `scripts/sim-dynamic-type.sh <udid>`. Each size must print `body font Inter`, `inter loaded true` and `no sideways scroll true`, plus these values (±0.1). At L, every line must also match the values the Task 1 commit's build prints, which is today's layout:

| Size | `root` | `list row name` | `badge` | screen title | `check` | `text-size` | `settings row` |
|---|---|---|---|---|---|---|---|
| xS | 14px | 14px | 11.53px | 28.00px | 26.0 | - | row |
| S | 15px | 15px | 12.35px | 30.00px | 26.0 | - | row |
| M | 16px | 16px | 13.18px | 32.00px | 26.0 | - | row |
| L | 17px | 17px | 14.00px | 34.00px | 26.0 | - | row |
| XL | 19px | 19px | 15.65px | 38.00px | 29.1 | large | row |
| XXL | 21px | 21px | 17.29px | 40.00px | 32.1 | large | row |
| XXXL | 23px | 23px | 18.94px | 40.00px | 35.2 | large | row |
| AX1 | 28px | 28px | 22.00px | 40.00px | 42.8 | ax | column |
| AX2 | 33px | 33px | 22.00px | 40.00px | 44.0 | ax | column |
| AX3 | 40px | 40px | 22.00px | 40.00px | 44.0 | ax | column |
| AX4 | 47px | 47px | 22.00px | 40.00px | 44.0 | ax | column |
| AX5 | 53px | 53px | 22.00px | 40.00px | 44.0 | ax | column |

  Text below L shrinks, as it does in iOS's own apps; the check circle stays 26. Look through each size's four screenshots for text that is clipped or overlaps, a pill cut off on the add card, and the + button covering the last row. Note anything found in the Log, with the size.
- [ ] **Step 4: Check the size is back:** `xcrun simctl ui <udid> content_size` prints `large`.
- [ ] **Step 5: Verify everything:**
  - `cargo fmt --all --check`
  - `cargo clippy --all-targets -- -D warnings`
  - `cargo test`
  - `cd web && pnpm check`
  - Browser preview at 375 and 320 px, light and dark. In DevTools, set `html { font-size: 53px }` on a touch-emulated tab, and compare with the artifact's option B frames.
  - Desktop preview at 1200 px, compared with `main` by eye.
- [ ] **Step 6: Record** the results, the screenshots' folders (`diag-logs/…`, git-ignored) and the open phone checks in the step file's Log. Phone checks: change Text Size while Keel is open and return; the add card on the keyboard at AX3 and AX5 (`--card-room`, two lines of title left when a picker opens); the time wheel and calendar at AX5. Commit `test: sim check reads every text size`.

Then the loop goes on with process.md's stages 6–9. The adversary and the design review each run as their own subagent with this plan, the diff, the step's Adversary focus and process.md's defaults. Afterwards, stop and ask before merging or pushing.
