# Tab bar with a Search tab (HIG step 14)

**Decision (Noah, 2026-11-29):** option C of the [Keel Navigation](https://claude.ai/artifact/8PrgWs6peSyq9jLpcPxPK9) artifact. Where the drawer was (700 px and narrower) it goes, and a tab bar takes its place: **Inbox · Today · Upcoming · Browse**, with **Search** as its own round button at the bar's trailing end. From 701 px up nothing changes.

This reverses two earlier choices, both put to Noah before he confirmed:
- 2026-10-20, `2026-10-20-liquid-glass-ios-design.md`: "Navigation stays the sidebar drawer. Noah explicitly chose it over a bottom tab bar." That spec's "No tab bar" non-goal no longer holds.
- Issue #12 (27b1181): a swipe right opened the sidebar from every page. A swipe right now means Back, and only where there is something to go back to.

Why: Apple's guidelines put an app's top-level places in a tab bar, and the three places used every day (Inbox, Today, Upcoming) go from 2 taps to 1. Measured at ad91cc4 (`scripts/sim-checks/navigation.js`): every drawer place took 2 taps, Search 1, Settings 2.

## Where the line is

- **Narrow (700 px and below, `NARROW_MAX` in `sheet-rules.ts`, the drawer's own breakpoint):** the tab bar. That's the phone, and a narrow desktop window too (features ship everywhere).
- **701 px and up:** exactly as today: 701–899 px shows the sidebar beside the page (it already did; there was never a drawer there), 900 px and up is the desktop layout with the sidebar's search field. No tab bar, no Browse page, no Search tab. If the window widens while Browse is showing, the pane shows Today; if it narrows, the current view's tab is selected.
- (The step file said "desktop (900 px and up) keeps the sidebar"; 701–899 px keeps it too, because the tab bar replaces the drawer where the drawer was.)

## Places and tabs (screen rules, `web/src/app/tabs.ts`, Vitest)

Which projects, labels and filters exist, and their counts, still come from the loaded data and `keel_core::page` (step 8). The tabs only sort views into places on the screen.

- `View` gains `{ kind: "browse" }`, which exists only on the narrow layout.
- `tabOf(view)`: inbox, today and upcoming are their own tabs; browse, project, label and filter belong to **Browse**; search is **Search**.
- **Each tab remembers where it was.** Browse remembers its last page (its root, or a project, label or filter opened from it); Search remembers its query (as today, `searchQuery`) and its scope.
- **Tapping a tab:**
  - another tab: go to where that tab was;
  - the current tab: Browse on a pushed page goes back to its root; a list tab scrolls to the top; Search focuses its field.
- `backOf(view)`: a project, label or filter page (narrow only) goes back to Browse. Search has no Back button, but its swipe right returns to the tab it came from (below).
- App start: Today, as now.

## The bar

- A capsule floating over the list, 14 pt from the left, ending 82 pt from the right, where the Search circle (62 pt round) sits 14 pt in. Its bottom is 24 pt above the screen's bottom edge on a phone with a home indicator (`env(safe-area-inset-bottom)` minus 10 pt, at least 8 pt). This is the artifact's geometry.
- `<nav aria-label="Tabs">` with four buttons, each an icon over a label (Inbox, Today with the date as now, Upcoming, Browse in Keel's drawn style), and `aria-current="page"` on the current one. The Search circle is a button named "Search", with `aria-current` when Search is showing.
- Colors: the bar is `--bg` at 94% with a hairline and `--shadow-md`; the current tab is `--active-tint` with `--active-text`; the others use `--icon`. No new text color without a contrast.test.ts entry; tab labels are text on the bar.
- No count badges on tabs (the counts live on Browse).
- Each tab is at least 44 pt wide and 44 pt tall; on a 320 pt phone each of the four is 54 pt wide, which is why the labels are medium weight with slightly tight tracking ("Upcoming" needs 53 pt).
- Text sizes in rem (px/17). The labels keep their 11 pt at the default size and never grow (the `fixed` type group, like iOS's own tab labels), so the bar fits at every text size; they may truncate, never wrap.
- **Above it:** the task view sheet (the sheet covers the bar, as it covers the + today), the add card and the keyboard, menus, pickers and sheets from steps 10–11, and Settings. **Below it:** the list and pushed pages. The long-press dim covers it the way it covers the header and the + (each dims itself while a row is lifted).
- **Settings covers the bar** (changed while building, 2026-11-29): a full-screen page with its own Back and swipe, like an iOS page pushed with the bar hidden. Keeping the bar over it would need the bar both under the task view (z 40) and over Settings (z 60).
- **The keyboard:** while the keyboard is up, the bar and the Search circle hide (no slide; they are under the keyboard anyway, and WebKit may scroll the page). Read from the keyboard state Keel already keeps (`useKeyboard` / `--kb`), not a new listener.

## Browse

On the narrow layout, `Sidebar` renders as the Browse page instead of the drawer: the same component, so its forms (add, rename, delete question, step 9), long-press menus (step 11), filter warnings (step 12) and counts (step 8) carry over unchanged.

- Header: the page header like any list page, with the title "Browse" and no filter, sort or completed buttons.
- Content: My Projects, Labels and Filters with their + buttons, then a card with one row, **Settings**, which opens Settings as the gear does today.
- Left out on Browse: the brand row (logo, "Keel", gear), the fixed Inbox / Today / Upcoming card (those are tabs) and the search field (it already isn't on the phone).
- Tapping a project, label or filter pushes its page (motion `push`, as Search does now); its header has Back.
- The keyboard: Browse's forms keep the drawer's keyboard handling (`useDrawerKeyboard` on Browse's scroller, with the page held while a form is open), so step 9's open phone check becomes the Browse page's.
- The + is hidden on Browse's root (it isn't a task list) and shows on its pushed pages.

## Search as a tab

- The Search circle, the swipe left and `/` or Cmd+K open Search. The header's 🔍 goes (narrow only; wider layouts keep theirs).
- Search's screen keeps its field, results, scope chip and query. Its header shows the title "Search" and no Back button; the bar stays visible below it.
- Scope: opening Search from a project or label page takes that scope as a chip, as today (`searchScopeFor` of the page it was opened from); from the circle on any other page, none.
- The + stays hidden on Search, as now.

## Gestures

Reuse, not new code: `gestures/pan.ts`, `screens/searchDrag.ts`, `gestures/sheet-rules.ts`, `sheet.ts`.

- **Swipe left** on any narrow page that isn't Search: Search follows the finger in (the existing push drag). The condition changes from "has a search button" to "not on Search, nothing over the page".
- **Swipe right on Search:** it follows the finger back to the page it came from (the existing back drag), released past halfway or flicked it goes, otherwise it springs back. This is the only way back from Search other than a tab.
- **Swipe right on a page opened from Browse:** the same back drag, to Browse. `searchDrag.ts`'s back half is generalized from "is Search" to "has a Back" (`backOf`).
- **Swipe right on a tab's first page:** nothing.
- **Inside the task view:** the edge Back in a sub-task, as now; nothing at the first view, as now.
- **Settings:** its own swipe back, as now.
- **Reduce Motion:** the instant swipes in `sheet-rules.ts` (`searchSwipe`, `searchBackSwipe`) follow the same rules; tab switches use the existing `fade` (no slide between tabs, in any mode).
- **Removed:** the drawer drag (`shell/drawerDrag.ts`, its tests, its CSS and the drawer scrim), and the drawer's page hold. The `drawerOpen` inputs to the swipe rules go.

## The header

- Narrow: no ☰. A tab's first page has its icons on the right; a page opened from Browse has Back on the left.
- **Open item (in scope):** the header stalls half-collapsed on a short page (`screens/headScroll.ts`). The collapse completes within the page's own scroll range, so a page that scrolls less than the collapse distance still ends fully collapsed at its bottom and fully home at its top. Vitest in `headScroll.test.ts`.
- **Open item (in scope):** `scripts/sim-checks/head-collapse.js` opens projects the simulator's test data no longer has; it opens the first projects there are instead, through Browse.

## The floating +

Stays (issue #13). It moves up to clear the bar: its bottom sits 14 pt above the bar's top, at the same right edge as today, so it sits above the Search circle. The list gets bottom room for the bar and the + (the `.fab-spacer`).

## Deep links

None exist today (found in this step: a notification tap opens Keel where it was). Not added here. Any view maps to a tab through `tabOf`, so when one is added it lands in the right tab.

## Not changing

- 701 px and up (the desktop and the in-between width): no change at all.
- Steps 10–13's sheets, menus, filter / sort and calendar.
- Escape handling: the bar adds no layer, so the Escape stack (step 13's open item) stays out of scope.
- Data rules: nothing in `keel-core` changes; there is no new Tauri command.

## Scenarios that change

- `navigation.js`: re-measured on the new build (places and taps, boxes of the bar, the Search circle, the + and the safe areas, the keyboard hiding the bar, the sheet over it, the swipes).
- `drawer-buttons.js` checked the drawer's gear sliding in; it becomes the Browse page's Settings row.
- `sidebar-forms.js` and `layout-snapshot.js` open the drawer with ☰; they open Browse instead.
- `edge-back.js` and `sheets.js` should pass unchanged.

## Testing

- Vitest: `tabs.ts` (`tabOf`, tab taps, `backOf`, each tab's memory, widening from Browse), the swipe rules with the new conditions, `searchDrag` generalized to `backOf`, the head-collapse fix, the TabBar component (names, `aria-current`, hidden with the keyboard), Browse's Sidebar variant (no brand, no fixed card, the Settings row, counts as the drawer had them), a contrast entry for tab labels, sizes in rem.
- Simulator: the scenarios above, light and dark; 320 pt at the largest text size.
- Phone only: the bar under a real keyboard, the swipes under a finger, VoiceOver on the bar.
