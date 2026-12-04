# Step 14: Navigation

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig` |
| Depends on | steps 1–2 (sizes settle first) |
| Severity | 🟡 Moderate |
| Decision for Noah | **Tab bar or drawer** |
| Artifact | [Keel Navigation](https://claude.ai/artifact/8PrgWs6peSyq9jLpcPxPK9) (A drawer · B tab bar · C tab bar with a Search tab; B recommended) |
| Plan | [2026-11-29-tab-bar.md](../2026-11-29-tab-bar.md); spec [2026-11-29-tab-bar-design.md](../../specs/2026-11-29-tab-bar-design.md) |

## Where to start in the code

- `web/src/screens/MainPane.tsx`, `web/src/app/App.tsx`
- `web/src/shell/Sidebar.tsx`, `drawerDrag.ts`, `web/src/gestures/pan.ts`
- `web/src/screens/searchDrag.ts` (Search swipe), `web/src/gestures/sheet-rules.ts` (edge Back)
- the `.float-btns` / `.view-head` rules in `app.css`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** Inbox, Today and Upcoming are behind ☰ on iPhone. HIG: Tab bars, for an app's top-level places.
- **Artifact:** a clickable prototype of both: the drawer as today, and a tab bar (Inbox · Today · Upcoming · Browse, where Browse holds projects, labels, filters and Settings). Show the floating + over each, Search's place, and the edge swipe.
- **Decision:** tab bar or drawer. If the drawer stays, mark this step done and record why.
- **If the tab bar wins:** its own spec in `docs/superpowers/specs/` before the plan (it touches `MainPane`, the drawer gestures, Search's swipe, the safe area and the keyboard), then the loop as usual. Desktop keeps the sidebar.
- **Adversary focus:** the keyboard up (the bar must hide or sit under it); deep links from notifications; the Search swipe and the edge Back; the task view sheet over the bar.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-29: baseline at ad91cc4** (iPhone 17 simulator, rebuilt at ad91cc4; logs in `diag-logs/step14-before-*`):
- `layout-snapshot.js`: today 487 boxes, taskview 601, description 601, addcard 651, settings 831 (root 17 px) → `diag-logs/step14-before-layout.log`.
- `drawer-buttons.js`, `edge-back.js`, `sidebar-forms.js`, `sheets.js` (end@52) all pass.
- New scenario `scripts/sim-checks/navigation.js` (+ `navigation-seed.js`, one saved filter, since the test data has none; the scenario deletes it), light and dark: `diag-logs/20261129-121211-navigation`, `diag-logs/20261129-121341-navigation-dark`. Shots `today@8 drawer@13 middrag@18 search@23 taskview@28 addcard@35 edge@41 settings@47 end@80`; every hold mark precedes its shot, and pixel samples show no shot caught mid-slide (the edge-swipe drawer matches the ☰ drawer exactly).
- What it found: viewport 402×874, safe areas 62 top / 34 bottom. Header 0,0 402×158; ☰ 30×30 at 10,79 (its hit area is 44×44 through `.icon-btn::after`, app.css:843, so not a target bug); 🔍 44×44 at 350,72; the + 58×58 at 326,756; drawer 354 wide. Every drawer place (Inbox, Today, Upcoming, a project, a label, a filter) is 2 taps (☰ + row, or edge swipe + row); Search 1 (🔍) or a swipe left; Settings 2 (☰ + gear). A drag of 150 pt springs back; an edge swipe on the page opens the drawer; on a top-level task view it does nothing; the task view sheet (0,288 402×586) covers the +; the add card sits at 8,402 with the keyboard up (`--kb` 328 px; this simulator does show the software keyboard).
- No notification deep link exists: tapping a notification opens Keel where it was (no tap handler in `notifications.rs` or `web/src`).

**2026-11-29: artifact** [Keel Navigation](https://claude.ai/artifact/8PrgWs6peSyq9jLpcPxPK9): A drawer as today, B tab bar (Inbox · Today · Upcoming · Browse; Search stays in the header and its swipe), C tab bar with a Search tab. Recommended B. 

**2026-11-29: decision: C, a tab bar with a Search tab** (Noah). Inbox · Today · Upcoming · Browse, and Search as its own circle at the bar's trailing end. This reverses Noah's 2026-10-20 choice of the drawer over a tab bar (`docs/superpowers/specs/2026-10-20-liquid-glass-ios-design.md`, "Navigation stays the sidebar drawer… No tab bar") and issue #12's swipe right opening the sidebar from every page; both were put to him before he confirmed. Why: HIG puts top-level places in a tab bar, and Inbox, Today and Upcoming go from 2 taps to 1. A swipe right now means Back only where there is something to go back to.

Open items, if B or C wins: the header stall (`headScroll.ts`) and `head-collapse.js`'s missing projects come into scope (☰ leaves the header); step 9's drawer-form keyboard check becomes the Browse page's; step 8's counts carry to Browse (no tab badges). The Escape stack stays out (no new layer). With A, all of them stay where they are.

**2026-11-29: built** (6041e32 … 444e39e on `design/hig`): tab rules (`app/tabs.ts`), the bar (`shell/TabBar.tsx`), Browse (`Sidebar` with `browse`), the header without ☰ (Back on pages opened from Browse, no 🔍 on the phone), the search drag's back half generalized to any page with a Back, the drawer drag and its CSS removed, the header stall fixed (`headScroll.ts` collapses within a short page's range), the slide's still copy hidden from VoiceOver (`ghost.ts`). Changed from the spec while building, both recorded there: the bar's line is 700 px (the drawer's own breakpoint; 701–899 px already showed the sidebar), and Settings covers the bar. A real bug caught on the way: `.view-head:has(.back-btn) .view-title { display: none }` (written for Search's Back) would have hidden every Browse page's title.

What changes where: **700 px and below** (the phone, a narrow window): the tab bar instead of the drawer. **701 px and up: nothing.**

Open items picked up: the header stall (`headScroll.ts`, fixed; struck from the index), `head-collapse.js` (now opens the first projects there are, through Browse). Step 8's counts: Browse shows the sidebar's own counts (`sidebarCounts`), the tabs none. Step 9's phone check (keyboard over the drawer's forms) becomes Browse's. The Escape stack stays out (no new layer).

**Verified on the simulator** (iPhone 17, build of 940fdf6 plus the label fix checked in the browser): `navigation.js` light and dark (34 checks each, every hold before its shot): every place reached (Inbox, Today, Upcoming 1 tap; a project 2; a label, a filter or Settings 2 from Browse's root, 3 when Browse last showed another page; Search 1 or a swipe left); the bar 14,788 306×62 and the Search circle 326,788 62×62 (24 pt from the bottom), each tab 73×52; the + 328,716, 14 pt above the bar; the sheet covers the bar; Settings covers it; the bar hides with the keyboard (add card, Search field) and comes back; Search dragged in part way and let go springs back; a swipe right on Search goes back to Today; on Today it does nothing; on a project opened from Browse it goes back to Browse. `edge-back.js` and `sheets.js` (end@52) match the baseline line for line; `sidebar-forms.js` differs only where it opens Browse instead of the drawer; `drawer-buttons.js` now checks Browse's Settings row (44 pt, a button) and that Settings covers the bar; `head-collapse.js` runs. Layout diff (`diag-logs/step14-layout-diff-summary.txt`, old keys renamed): header icons +48 pt x (the 🔍 is gone), the + −40 y +2 x, the list's spacer 88 → 164, the bar and Browse added; nothing else moved. 320 pt at the largest text size (browser preview, root 53 px): the four labels fit after medium weight and −.02em tracking ("Upcoming" 53 of 54 pt), no sideways scroll. Gates: `pnpm check` (1809 tests), fmt, clippy (host and `aarch64-apple-ios`), `cargo test` (596), `check-bindings.sh`.

**Adversary** (Sonnet; probes under `web/src/__adversary__/`, deleted): one failure. A project, label or filter deleted from its own ••• stayed in Browse's memory, so tapping Browse opened an empty page under the old name. Fixed with `forgetGone` (`app/tabs.ts`), which drops the remembered page when it's no longer in the loaded projects, labels or filters; tests in `tabs.test.ts` and `App.test.tsx`. Checked and not failures: widening past 900 px on Browse with a form open (Today and the sidebar), Search's scope chip from a project, the 701–899 px band (no tab code runs; `canPan` stops pans above 700 px). Only the phone can show: the bar hiding under a real keyboard.

**Design review** (Sonnet, against artifact option C and HIG tab bars): geometry, label and icon sizes, the selected state and Browse's anatomy match. Fixed: the bar's hairline was too faint on white (now `--text` at 8%, both themes). Kept, with reasons: the empty top row above Browse's title (it puts the title where every other page's is, like iOS's navigation row over a large title); the Back button's 34 pt box (its hit area is 44 pt through `.icon-btn::after`); the completed toggle alone on Search's header (as before). Not taken: a glassier 85% bar (Liquid Glass is parked).

**/simplify** (reuse and efficiency Haiku, simplification and altitude Sonnet), 9a6715c: one `viewExists` in `app/tabs.ts` (the label match shared with `placeOf` as `labelNamed`), `holdWhileFieldFocused` in `app/pageHold.ts` for Browse, TabBar's names and icons in one map, the drawer's leftover comments and the dead `.drawer-scrim` selector. Skipped: caching the scroll range in `headScroll.ts` (each frame already reads `scrollTop`, which forces the same layout); caching the `MediaQueryList` (it would outlive the tests' `matchMedia` stubs); memoizing TabBar (App hands it a new `onTab` each render); modelling Browse and Search as layout shells rather than views, a store for the tab memory, folding the drag refs, splitting `Sidebar` into a `BrowsePage`, one `[data-lifted]` for every dim, CSS instead of the `.head-row` span (it can't be a `::before`, which the dim uses). Each is a larger refactor of pre-existing patterns, out of this step's scope. Re-run after: `navigation.js` (only change: each tab 74 pt wide, the gaps gone) and `sidebar-forms.js` (same), `pnpm check` 1816.

**2026-11-29: approved** by Noah and squashed into one commit on `design/hig`.

**Phone check** (only the phone can show): the bar hiding under a real keyboard (the add card, Search, a Browse form), and coming back; Browse's add and rename forms above the keyboard (step 9's check, moved here); the Search drag and the swipe back under a finger; VoiceOver on the bar ("Today, tab"? our buttons say "Today", current "page"); the tab labels in daylight at 11 pt; the bar over a long list (the 94% fill).

**Deep links:** none exist (see Found elsewhere); `tabOf` maps any view to its tab for when one is added.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- Notifications carry no deep link: a tap opens Keel wherever it was, not the task. A deep link would need a data rule in `keel-core` (what a reminder opens) whichever navigation wins.
