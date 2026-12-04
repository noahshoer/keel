# HIG Design Roadmap

**Goal:** Work through the findings of the 2026-11-13 design critique (`docs/notes/2026-11-13-design-critique-hig.md`) one step at a time, so Keel on iPhone follows Apple's Human Interface Guidelines without losing what already works.

## For a session picking up a step

Read only three files:

1. this index, to pick a step whose dependencies are `done`;
2. [`hig-design/process.md`](hig-design/process.md): the loop every step runs (artifact → decision → plan → tests first → implement → adversary → design review → verify → ask), the constraints and the status values;
3. that step's file below. It carries its own findings, the code to start from, the decision Noah has to make, and a Log for what happened.

Don't read the other step files or the full critique; each step is meant to run on its own. When you change a step's status, update its row here and the header of its file.

All steps land on one branch, `design/hig`, as one squashed commit each. It merges to `main` only when the whole roadmap is done and Noah approves.

## Steps

| Step | File | Change | Depends on | Status |
|---|---|---|---|---|
| 1 | [01-typeface.md](hig-design/01-typeface.md) | Inter or San Francisco on Apple platforms | — | done (decision only: Inter, 2026-11-13; [artifact](https://claude.ai/artifact/LHoc2yAE6Non2atr2YLEqn)) |
| 2 | [02-dynamic-type.md](hig-design/02-dynamic-type.md) | Text follows the iPhone's text size | 1 | done (design/hig, 2026-11-13; option B + layout fixes; [artifact](https://claude.ai/artifact/Kkuvnv3xKsrRF9EKu77w74), [plan](2026-11-13-dynamic-type.md)) |
| 3 | [03-voiceover-names.md](hig-design/03-voiceover-names.md) | Check circles say the task; distinct ••• names | — | done (design/hig, 2026-11-14; [artifact](https://claude.ai/artifact/JKVL1i8h1sQWUFML6XbJ44), [plan](2026-11-13-voiceover-names.md)) |
| 4 | [04-small-polish.md](hig-design/04-small-polish.md) | Settings dismiss and loading, press feedback, spacing, Search placeholder | — | done (design/hig, 2026-11-14; option A; [artifact](https://claude.ai/artifact/SZJSj2irEmunsP56sHgi8R), [plan](2026-11-14-small-polish.md)) |
| 5 | [05-quick-add.md](hig-design/05-quick-add.md) | Date pill stays in view; date and priority look different | — | done (design/hig, 2026-11-19; A, tomorrow teal, reminders pink; [artifact](https://claude.ai/artifact/Wkr6D9hm8FyziaSXPvXZZ8), [plan](2026-11-14-quick-add-pills.md)) |
| 6 | [06-add-rows.md](hig-design/06-add-rows.md) | One style for "Add …" rows | — | done (design/hig, 2026-11-20; A; [plan](2026-11-19-add-rows.md), [artifact](https://claude.ai/artifact/PA3tkjyV2qwgPUBMRotfjG)) |
| 7 | [07-settings-footers.md](hig-design/07-settings-footers.md) | Settings explanations as section footers | — | done (design/hig, 2026-11-20; footers + ⓘ; [artifact](https://claude.ai/artifact/QB2PEdVYJE2mLszyFFqufM), [plan](2026-11-20-settings-footers.md)) |
| 8 | [08-counts.md](hig-design/08-counts.md) | Drawer counts match the page | — | done (design/hig, 2026-11-20; A, counts follow the page's filter; [artifact](https://claude.ai/artifact/XjywyZsyYvyPSxPzxJLpmF), [plan](2026-11-20-drawer-counts.md)) |
| 9 | [09-sidebar-forms.md](hig-design/09-sidebar-forms.md) | Sidebar add forms, rename, delete question, theme button | — | done (design/hig, 2026-11-27; A, theme to Settings; [artifact](https://claude.ai/artifact/VitWtX76vv1G2vRq26sW67), [plan](2026-11-25-sidebar-forms.md)) |
| 10 | [10-sheets.md](hig-design/10-sheets.md) | One sheet anatomy for filter, sort and pickers | — | done (design/hig, 2026-11-27; A, Done trailing; [artifact](https://claude.ai/artifact/PRFqxydweKYwgKYcKAJhBr), [plan](2026-11-27-sheet-anatomy.md)) |
| 11 | [11-menus.md](hig-design/11-menus.md) | One menu style, with toggle states | — | done (design/hig, 2026-11-27; B, 250 pt menus; [artifact](https://claude.ai/artifact/Srbpahj3ynGWimMh8eLHGQ), [plan](2026-11-27-menus.md)) |
| 12 | [12-filter-sort-contents.md](hig-design/12-filter-sort-contents.md) | Filter hint, invalid filters, sort reorder, "No priority" | 10 | done (design/hig, 2026-11-29; A / A / B; [artifact](https://claude.ai/artifact/Ui7s6ks9V6fewhpoL8QC8P), [plan](2026-11-29-filter-sort-contents.md)) |
| 13 | [13-calendar-reminders.md](hig-design/13-calendar-reminders.md) | Past days, week start, reminders on untimed tasks | — | done (design/hig, 2026-11-29; B / B, past days darker gray and bold; [artifact](https://claude.ai/artifact/TZkft7Mcmk6eMN8pVZ2FKh), [plan](2026-11-29-calendar-reminders.md)) |
| 14 | [14-navigation.md](hig-design/14-navigation.md) | Tab bar or drawer | 1, 2 | done (design/hig, 2026-11-29; C, tab bar with a Search tab; [artifact](https://claude.ai/artifact/8PrgWs6peSyq9jLpcPxPK9), [spec](../specs/2026-11-29-tab-bar-design.md), [plan](2026-11-29-tab-bar.md)) |
| 15 | [15-top-bar.md](hig-design/15-top-bar.md) | One View options menu in the top bar | 11, 14 | done (design/hig, 2026-11-29; B, every width; [artifact](https://claude.ai/artifact/TLFLH736qNzFDL9HoyfTif), [plan](2026-11-29-top-bar.md)) |
| 16 | [16-anchored-popups.md](hig-design/16-anchored-popups.md) | One anchored popup for menus and popovers; placed again on resize | 15 | done (design/hig, 2026-11-29; [plan](2026-11-29-anchored-popups.md)) |
| 17 | [17-leftovers.md](hig-design/17-leftovers.md) | Leftovers: the grey parent card, one Escape order, picker slide and Tab trap, all-day time and device prefs | 10–16 | done (design/hig, 2026-11-29; A: B, head left out; [artifact](https://claude.ai/artifact/MMY4jJjLjVnPY1qhLYFAkr), [plan](2026-11-29-leftovers.md)) |
| 18 | [18-last-leftovers.md](hig-design/18-last-leftovers.md) | The last leftovers: search field at the largest sizes, Settings spinner, pressed dim's release, step 4's code cleanups | 1–17 | done (design/hig, 2026-11-30; A1, B2, C1; [artifact](https://claude.ai/artifact/2Rz3ehBJVhPSn7o2m54S16)) |
| 19 | [19-phone-findings.md](hig-design/19-phone-findings.md) | What the phone checks found: sheet scrolling, notification state, menu taps, title flash, section counts, moving a sub-task | 1–18 | done (design/hig, 2026-12-04) |

## Why this order

- The typeface comes first because Dynamic Type sizes are tuned to its metrics. Dynamic Type comes next because it changes every size in `app.css`; later steps then write sizes in `rem` once rather than twice. Steps 3–13 don't need it to be done first, but anything they add should use `rem` once step 2 lands.
- Steps 3–9 and 13 are independent and small, so they can run in any order. They all land on `design/hig`, so run one at a time; a session beside another works on a scratch branch cut from `design/hig` and is squashed back onto it. Where two touch the same file (`app.css`, `Settings.tsx`), land one before starting the other's implementation.
- Steps 10 and 11 build the shared sheet and menu that step 12 fills and step 15 reuses.
- Navigation (14) comes before the top bar (15), because a tab bar removes the ☰ button and changes what the top bar holds. It waits for steps 1–2 so the prototype uses final type sizes.
- The floating + stays: it was Noah's pick (issue #13, option A).

## Open items

What finished steps left behind. A step that touches the same code picks its item up (say so in that step's Log, and strike it here); the rest wait for the end of the roadmap or their own issue. Details are in each step's Log.

**Phone check results (Noah, on the iPhone, 2026-12-04; [checklist](https://claude.ai/artifact/DvN8AjhninuFN42FdGD86m))**

44 checks: 34 good, 2 bad, 8 not checked (VoiceOver and a hardware keyboard: still open below). Found:
- Bad (step 10): at the largest text size, a picker or sheet taller than the screen doesn't scroll.
- Bad (step 7): with Keel's notifications off in iOS Settings, Keel's Settings shows no footer and "Task reminders" stays on.
- Step 11: a long press on the task view's ••• selects text instead of opening the menu; with a list page's ••• menu open, a tap outside acts on the list instead of only closing the menu.
- Step 12: in the filter sheet the whole sheet scrolls, not only the chip row.
- Step 18: with a list scrolled so the title has collapsed, letting go of a pressed header button flashes the title back to full size.
- Step 8: a section heading's count ignores "Show sub-tasks in lists" (counts top-level only), while Browse's count follows it.
- Step 17: a sub-task can only be moved to another project once "Show sub-tasks in lists" is on (Move is on list rows only).
- Fine as is: the theme control doesn't fit at the largest text size (Noah: not now); the app doesn't rotate (Noah: fine).

**Phone checks (only the phone can show)**
- Step 19: a tap outside a menu only closes it; a long press on the task view's ••• selects nothing (and whether it opens the menu); the sub-task row menu's Move to… under a finger.
- Step 18: the pressed fade under a real finger; the Settings spinner on a slow first open; the Search field at AX4 / AX5.
- Step 17: the single-choice picker sheets' slide under a real finger (a second tap during it does nothing); Tab / Shift+Tab and Escape with a hardware keyboard in sheets and over the add card; A with real data (a sub-task moved alone, filtered and with "Show sub-tasks").
- Step 16: an open menu while the phone rotates stays under its button.
- Step 15: View options and its menu under a real finger; the filter sheet from the menu raising the keyboard; the collapsed title's one-time re-cut with real long names; VoiceOver on "View options" (its description), "Filter, odd" and "Show completed, checkbox"; the tint in daylight.
- Step 14: the tab bar hiding under a real keyboard (add card, Search, a Browse form) and coming back; Browse's add / rename forms above the keyboard (replaces step 9's drawer check); the Search drag and swipe back under a finger; VoiceOver on the bar; the 11 pt tab labels in daylight.
- Step 13: the Reminders sheet's arrow keys with a hardware keyboard and VoiceOver on "Reminder choices"; "Start week on" at the largest text size on 320 pt; the darker past days against future days in daylight; the first open of an untimed task's Reminders (a tick with only the custom field).
- Step 12: the sort grip's drag under a real finger inside the sheet (and a flick elsewhere still closing it); the chip row scrolling with the keyboard up and a chip tap keeping the keyboard; VoiceOver on the grip (adjustable), the direction menu, the chips and the drawer's ⚠; the sort row and "Filter" title at the largest text size on 320 pt.
- Step 11: the long-press dim over the status bar (the simulator shows it lighter there, likely iOS's scroll-edge effect); the menus under a real finger; "Done with sub-tasks" and long names at the largest text size (they wrap); VoiceOver reading the menu, "checkbox, checked", and landing back on the •••; a menu near the bottom of a long sidebar opening above.
- Step 10: the swipe down on the filter, sort and picker sheets under a real finger (flick, spring back, a long saved-filter list still scrolls); the filter sheet and the Reminders / Labels / Repeat picker sheets on the phone's keyboard (the simulator shows the filter sheet sitting on it; this replaces CLAUDE.md's "not yet checked" note once the phone agrees); the Date sheet's wheels spin without moving the sheet; Clear / Reset / Done under a finger and at the largest text size.
- Step 9: the keyboard over the taller add / rename form in Browse (Cancel and Add must stay above it); the theme control under a real finger and at the largest text size.
- Step 8: with real data, each Browse count equals the cards on its page (Inbox, Today, Upcoming, each project; with a saved filter too). The page pipeline (`keel_core::page`, merged in 4413a4e) runs in wasm on every change: opening Browse, switching pages and ticking a task shouldn't feel slower than before.
- Step 7: the footers and the ⓘ note at the largest text size; the footer while iOS blocks notifications; a finger on the ⓘ.
- Step 4: the pressed dim under a real finger; the Settings spinner on a slow first open; Settings' swipe back while it loads; the 12 pt title gap and the + room with real data.

**Bugs found along the way (not caused by a step)**
- ~~`scripts/sim-checks/settings.js` still opens Settings through the drawer's `.menu-btn` (gone since step 14) and logs nothing.~~ Step 18: opens from Browse.
- ~~The long-press dim stops under the page header; the task view's ••• menu sits 8 pt from the edge.~~ Step 11 follow-up: both fixed.
- ~~The header stalls half-collapsed on a short page (Home with Completed shown at 375 scrolls ~30 px; the shrinking title sits beside ☰ under the icons). `web/src/screens/headScroll.ts`. Fits step 15 (top bar).~~ Step 14: the collapse finishes within a short page's range.
- ~~A card on a project page can show another project's parent as a grey context head (a sub-task moved on its own), with nothing saying which project it's from. `CardHead` in `web/src/lists/CardList.tsx`.~~ Taken up in step 17 (A).
- ~~`scripts/sim-checks/head-collapse.js` opens projects the iPhone 17 simulator's test data no longer has ("Home improvement projects for…", "Supercali…") and stops after its first check.~~ Step 14: it opens the first projects there are, through Browse.
- ~~`Sidebar.test.tsx > editing and deleting a filter` flaked once under the full `pnpm check` (container null in `pickFromMenu`); passes alone.~~ Step 9: didn't recur in two full runs; the test was reworked for the new question.

- ~~Step 15 found: `useAnchoredPopup` doesn't re-place an open menu on resize; ActionPopup, SortSheet's direction menu and ViewOptions could share one portaled menu.~~ Done in step 16.
- ~~Step 13 found: a document-level Escape doesn't reach the add card's pickers (only a key inside `form.editor` does), another case for step 12's Escape stack; the picker reads the all-day time itself rather than the editor view carrying it; three older localStorage wrappers (`showSubtasks.ts`, `completion.ts`, `theme.ts`) could use `shell/devicePref.ts`.~~ Taken up in step 17 (B, D).
- ~~Step 10: picking in a single-choice picker sheet closes without the slide; sheets don't trap Tab on a narrow desktop window.~~ Taken up in step 17 (C). ~~Return in the filter field closes without the slide; a long "Filter <project>" title at AX sizes on 320 pt; the filter hint's size and wording~~ done in step 12.

**Design nits left from step 4's reviews**
- ~~"Completed" is 14 px beside 17 px section headings.~~ Done in step 6.
- ~~The desktop title gap is still 2 px at 900 px and up (step 4 only moved the phone's).~~ Step 15: 12 px at every width.
- ~~"Search tasks" clips again from AX3 on a 375 pt phone (the field's text has no size cap).~~ Step 18 (A; it clips from AX4).
- ~~Focus falls to `body` when the window crosses 900 px with Settings' dismiss button focused (Back and × swap).~~ Step 7: doesn't reproduce; guarded by a test.
- ~~The light theme's spinner track is faint (`--divider`); the pressed dim has no fade-back.~~ Step 18 (B, C).

**Code cleanups deferred from step 4's /simplify**
- ~~Pass the page's row rule as mapped props instead of `RowPageContext`.~~ Step 18 (D).
- ~~A `{ name, sub }` shape for a row's location, instead of `rowLocation` putting a lone section in `project`.~~ Step 18 (D).
- ~~Turn `.fab-spacer` into `.list-body` bottom padding.~~ Step 18 (D).
- ~~Collapse TaskRow's two bottom-row branches (and maybe `bottomLayout`).~~ Step 18 (D).
