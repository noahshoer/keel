# Step 15: Top bar

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig` |
| Depends on | steps 11 and 14 |
| Severity | 🟡 Moderate |
| Decision for Noah | One View options pull-down, or merge into ••• |
| Artifact | [Top bar options](https://claude.ai/artifact/TLFLH736qNzFDL9HoyfTif) |
| Plan | [2026-11-29-top-bar.md](../2026-11-29-top-bar.md) |

## Where to start in the code

- `web/src/screens/MainPane.tsx` (the header, `.view-head`)
- `web/src/arrange/ArrangeBar.tsx` (Filter, Sort icons, the sub-heading chip)
- `web/src/screens/ViewMenu.tsx` (page •••)
- `scripts/sim-checks/arrange-today.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** a project page's top bar has six controls. HIG: Toolbars and navigation bars, keep items few and distinct.
- **Artifact:** the header with one "View options" pull-down (Filter, Sort, Show completed) next to •••, and the option of merging both into •••. The active filter or sort stays as the sub-heading.
- **Tests:** `ArrangeBar` / `ViewMenu` Vitest for the menu's items and that each opens the same sheet as today; `arrange-today.js` updated to go through the menu.
- **Adversary focus:** pages without ••• (Today, Inbox); an active filter on a page and how that shows once the icon is gone; VoiceOver names.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-29: baseline and artifact.**
- Simulator baseline at 0ab07e9 (iPhone 17, 402 pt): `diag-logs/step15-before-layout.log` (layout-snapshot.js), `diag-logs/step15-before-top-bar/` (new `top-bar.js` after `top-bar-seed.js`: controls, taps, sub-heading, sheets, menu, collapsed; every hold lands before its shot), and `step15-before-{arrange-today,sheets,menus,head-collapse}.log`, all passing.
- What the baseline shows: a project opened from Browse has 5 controls (Back 22, Filter 198, Sort 254, Show completed 310, ••• 354); Today and Inbox 3; Upcoming 2; a saved filter 4 (no completed list); Browse none; Search keeps the Show completed toggle. Filter, Sort and Show completed are 1 tap; Add section and Edit 2; Delete 2 plus the question. Collapsed, a long project title spans 52..270 at 20 pt while Filter starts at 198: the title runs under Filter and Sort (screenshot `collapsed.png`). At 800 px a project's title has about 115 px beside Filter, Sort, "Show completed", ••• and Search.
- `arrange-today.js` failed on the baseline: it opened Today through the drawer step 14 removed, so the page never reloaded. It now uses the tabs (sidebar rows on wider layouts) and passes.
- `head-collapse.js` measures the title against `.view-toggle`, not the first icon, so it reports "clear" while the title is under Filter; the new scenario measures against the first icon.
- Artifact: [Top bar options](https://claude.ai/artifact/TLFLH736qNzFDL9HoyfTif): A as today, B a View options pull-down (Filter, Sort, Show completed) beside ••• (recommended), C everything in •••. Recommended: the same header at every width. Earlier decision checked: the 2026-11-09 filter/sort spec put Filter and Sort in every list page's header "by design" (Noah's 1A); this step revisits that.
- Open items: the collapsed title under the icons (found here) and `canShowCompleted` deciding in TypeScript are in scope; step 4's desktop title gap if the desktop header changes; step 12's sort row and "Filter" title at the largest size on 320 pt (the entry point moves); step 13's Escape stack only as far as a menu opening a sheet. Not in scope: the grey context head (CardList); step 4's /simplify cleanups unless touched.

**2026-11-29: decision.** Noah picked **B, at every width**: one View options pull-down (Filter, Sort, Show completed) beside •••, the same header from the phone to the desktop. Plan: [2026-11-29-top-bar.md](../2026-11-29-top-bar.md).

**2026-11-29: built (tasks 1–6, plan tasks in order, tests first).**
- keel-core `page::has_completed_list` (wasm `hasCompletedList`): Today, projects (Inbox) and labels have a completed list; Upcoming and saved filters don't. `canShowCompleted(view, inbox)` asks it; Search and Browse aren't list pages (Search keeps its own completed toggle).
- `MenuAction.hint` (a second line under the label, named "Filter, odd" for VoiceOver) and the trailing check for any set item.
- `screens/ViewOptions.tsx`: the sliders button (`icon-btn arrange-btn view-options`, tinted while filtered or sorted, `aria-expanded` while its menu or panel is up, described by "Filter: …. Sort: ….") and its menu in the step 11 style: Filter, Sort (hints and checks), Show completed (checkbox) where the page has a completed list.
- `MainPane`: Filter, Sort and the completed toggle are gone from the header at every width; the filter and sort panels hang from View options and give the focus back to it; a tap on it with a panel up closes the panel. Phone: Back · View options · ••• on project, label and filter pages; View options alone on Today, Inbox and Upcoming (at the •••'s edge). 701 px and up: View options · ••• · Search. The first card sits 12 px under the title at every width (step 4's desktop gap; at 1100 px it was 2 px, now 14).
- Collapsed title (phone): `headScroll.ts titleTrim` (written with Noah) narrows it so it ends 8 px before the first icon, switching once halfway up (`round()`), so `useTitleFit` re-cuts the words once, not every frame. 320 pt with Back: title ends at 208, View options at 216.
- Scenarios: `top-bar.js` / `-seed.js` (new), `arrange-today.js` (tabs, then Sort through View options), `sheets.js` (Filter / Sort through the menu), `head-collapse.js` (measures the first icon).

**Adversary (Sonnet).** Fixed: the trim read the already-narrowed title when re-measured collapsed (now the header's content width); the button didn't say a filter or sort is set (now `aria-describedby`); `aria-expanded` was false while its panel was up; narrowing every frame re-ran the word fit every frame (now once, `round()`). Not a defect: the 12 px gap on Today and Upcoming (their date line comes first, so the rule doesn't match). Found elsewhere: the shared `useAnchoredPopup` doesn't re-place a menu on resize.

**Design review (Sonnet).** The first run's `menu.png` showed the ••• menu (a scenario edit hadn't applied); fixed and re-shot: the View options menu matches the artifact in light and dark (hints muted under the labels, accent checks, right edge under the button). The collapsed title's 28 pt gap on the 402 pt phone is the full-size word cut, not over-trimming (trim 0 there). Menu ~6 pt from the screen edge and the focus ring after scripted taps are the step 11 menu's and the harness's, as on the baseline. At the largest text size on 320 pt "Show completed" breaks inside the word in the 250 pt menu (step 11's `overflow-wrap: anywhere`; its open phone check).

**/simplify** (Haiku reuse and efficiency, Sonnet simplification and altitude). Fixed: one settings list feeds ViewOptions' items, tint and description; the completed rule runs once per view and has no Search case; `measure()` reads before it writes, one computed style. Skipped: one portaled-menu component shared by ActionPopup, SortSheet's direction menu and ViewOptions (steps 11–12 code; a later cleanup); passing MainPane's sort summary into ArrangeBar (one wasm call per arrangement change; ArrangeBar left as it is); a general "last header icon keeps the edge" rule (the hidden description span after the button breaks `:last-child`, and each header icon already carries its own edge); replacing the hint's `aria-label` with a description (both read the same; the label is tested); folding `panelOpen` / `onClosePanel` into one callback (`aria-expanded` needs the state).

**Verified.**
- Simulator (iPhone 17, final build): `top-bar.js` light and dark (41 checks, holds before shots), `arrange-today.js` (10), `sheets.js` (124), `menus.js` (25), `head-collapse.js`, `navigation.js` after `navigation-seed.js` (35); no FAIL. The filter sheet opened from the menu sits on the keyboard (`--kb` 328 px) with its field focused. Logs `diag-logs/step15-after-*.log`.
- Layout diff against `diag-logs/step15-before-layout.log` (keys renamed: the old toggle's slot is View options'): View options has the old toggle's box (354,72 44×44) on every screen; only the icon-only button's inherited font size differs (`diag-logs/step15-layout-diff-summary.txt`).
- Browser preview: 375 and 320 (trim), 800 (title room 300 px, up from ~115; panels as sheets), 1100 (filter popover hangs from View options, focus in its field, Escape returns focus); 320 at root 53 px (menu fits the screen; the word break above).
- `cargo fmt --check`, `cargo clippy` (and the iOS target), `cargo test` (597), `pnpm check` (1839), `check-bindings.sh`: all exit 0.

**Phone check** (only the phone can show): View options and the menu under a real finger; the filter sheet from the menu raising the keyboard; the collapsed title's one-time re-cut halfway up with real long names; VoiceOver reading "View options", its description, "Filter, odd" and "Show completed, checkbox"; the tint in daylight; "Show completed" at the largest text size (step 11's wrap).

**2026-11-29: approved** by Noah; squashed into one commit on design/hig.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- `shell/useAnchoredPopup.ts` places a menu once; a resize or rotation with a menu open leaves it where it was (every ••• menu too).
- ActionPopup, SortSheet's direction menu and ViewOptions each wire portal + `useAnchoredPopup` + `MenuList`: one `PortaledMenu` would serve all three.
- `arrange-today.js` had failed since step 14 (it opened Today through the removed drawer); fixed here.
