# Design critique: Keel on iPhone, against Apple's HIG (2026-11-13)

Reviewed in the browser preview with the mock backend at 375×812 (iPhone size, touch), in dark and light mode: Today, a project page (Trip), the drawer, the task view sheet, the add card with quick add, and Settings. Measurements come from the live DOM; nothing here has been checked on the phone yet, so keyboard behaviour and real font rendering are out of scope.

## Overall impression

Keel already feels more like an iOS app than most web-view apps: the large title collapses into the top bar as you scroll, lists are inset grouped cards, the task view is a sheet with a grabber, touch targets reach 44 pt and Reduce Motion is respected. The biggest gaps are system-level: text ignores the iPhone's text size setting (Dynamic Type), and top-level navigation and view options are hidden behind a hamburger and a crowded icon row instead of the patterns iOS users expect.

## Usability

| Finding | Severity | Recommendation |
|---|---|---|
| **No Dynamic Type.** Every size is a fixed `px` (body 17px, meta 14px, some 11–12px). A person who sets a larger text size in iOS Settings, or uses Accessibility sizes, sees no change. This is the most-cited HIG accessibility requirement for text. | 🔴 Critical | In WKWebView, set `html { font: -apple-system-body; }` so the root size follows the system setting, then express sizes in `rem` (17px → `1rem`, 14px → `0.8235rem`, …). Cap growth on dense rows (badges) with `min()` instead of letting them wrap badly. Keep fixed sizes only on desktop. |
| **Top-level places sit behind a hamburger.** Inbox, Today and Upcoming are the app's main destinations, but on iPhone they're two taps away in a drawer. The HIG recommends a tab bar for top-level navigation on iPhone; a drawer hides where you can go and how many places there are. | 🟡 Moderate | Consider a bottom tab bar: Inbox · Today · Upcoming · Browse (projects, labels, filters, settings — what the drawer holds now). This is a visual-direction call for Noah; the drawer gestures already built could stay for Browse. |
| **The top bar carries up to six controls** (menu, Filter, Sort, Show completed, •••, Search on a project page). The HIG asks for few, clearly distinct bar items; four similar line icons side by side are hard to tell apart at a glance and are close to the edge of comfortable reach. | 🟡 Moderate | Fold Filter, Sort and Show completed into one "View options" pull-down (the pattern Mail, Files and Reminders use), or into the existing •••. That leaves menu · ••• · Search. The active filter or sort can still show as the sub-heading under the title, as it does now. |
| **Settings has both Back (‹) and Close (×)** on the phone. Two dismiss controls for one screen make people wonder whether they do different things. | 🟡 Moderate | It's pushed from the drawer, so keep Back only. If it becomes a modal sheet later, keep a single Done/× on the trailing side. |
| **Quick add hides the date pill.** After typing `Call mom tomorrow 5pm p2 #Home`, the pill row auto-scrolled to the last filled pill, so Deadline, P2 and Home showed but the recognized date did not. The only sign the date was understood is the title highlight. | 🟡 Moderate | Scroll to the pill that just changed only while it's off-screen, and prefer keeping the date pill (the most important one) visible; or order filled pills first. |
| **Settings starts as a bare "Loading…"** in the corner of an empty screen (over a second with the mock backend). | 🟢 Minor | Render the screen's structure immediately and fill values in, or show a centered activity indicator; plain text in the corner reads as a stall. Check timing on the phone. |
| **Two ways to add, styled differently.** The floating + (a Material pattern, though Todoist uses it too) and inline "Add task" rows both add a task. "Add task" is grey, "Add section" is green, "Add sub-task" is green with a plain +; all mean "add". | 🟢 Minor | Keep the floating + if you like it, but give every inline add row the same treatment (accent-colored "+ Add …", the way iOS Reminders' "New Reminder" looks). |
| **The Today count includes what the list hides.** The drawer says Today 3, the page shows 2 cards (a sub-task is folded into "0 of 1"). | 🟢 Minor | Count what the page shows, or count top-level cards; numbers that don't match look like a bug. (A data rule, so it belongs in `keel-core`.) |

## Visual hierarchy

- **What draws the eye first:** the large title ("Today") and then the green floating +. Right for an empty-ish day; with a long list the + competes with nothing else, which is fine.
- **Reading flow:** title → group header (Overdue / Today) → task title → meta line. Clear, and the 17px/500 task title over 14px meta matches the HIG's Body / Subheadline pairing.
- **Emphasis:** overdue red and the today green carry meaning well. On a project page, though, every row repeats the project name ("Trip" on the Trip page), which adds noise where it tells you nothing.
- **Spacing:** on pages without a date line under the title (projects), the first card sits tight under the title; Today has breathing room from its date line. Give project pages the same gap.

## Consistency

| Element | Issue | Recommendation |
|---|---|---|
| Quick-add highlights | `tomorrow`, `5pm` and `p2` all render in the same amber, so a date and a priority look alike. | Tint by kind (date, priority, project, label) using the same colors as the pills they fill. |
| Press feedback | Icon buttons grow to 118% when pressed. iOS controls dim or highlight on press; growing reads as "selected" or "dragging". | Use the highlight background alone (already there under `hover: none`), or a slight dim; drop the scale-up. |
| Add rows | Three styles for "add" (see above). | One style. |
| Settings rows | Long explanations sit inside the row next to the value, and "Task reminders" has an "On" subtitle that repeats its switch. | iOS puts explanations in a section footer under the group and keeps row subtitles short or absent. |
| Typeface | Inter instead of San Francisco. Allowed by the HIG for brand reasons, but you lose SF's optical sizes, Dynamic Type metrics and the system feel. | A choice for Noah. If Keel should feel native on iPhone, put `-apple-system` first on Apple platforms and keep Inter for Windows. |

## Accessibility

- **Color contrast:** passes. `web/src/styles/contrast.test.ts` holds text to 4.5:1 in both themes; muted text (#a8a8a8 on #212121) is about 7.9:1.
- **Touch targets:** pass. Visible icons are 26–30px, but on touch `::after` extends icon buttons, toggles and the check circle to 44×44 pt.
- **Accessible names:** pass. Every visible button had an `aria-label` or text.
- **Text readability:** body 17px, meta 14px are good; a few spots go to 11–12px (`.filter-hint`, `.confirm-text`, chips, calendar weekday letters) in muted grey. The HIG's floor is 11 pt, so these are legal but strain; Dynamic Type (above) is the real fix.
- **Motion:** pass. Reduce Motion turns the TV switch-off into a fade and stops other animations.

## What works well

- The large title that rides up into the top bar on scroll is the iOS navigation-bar behavior, done carefully (the list doesn't resize under the finger).
- Inset grouped cards in the list, sidebar and Settings match iOS's grouped list style, with consistent 20px card radii.
- The task view is a proper sheet: grabber, swipe down to close, scrim tap, and an interactive edge-swipe Back for sub-tasks.
- Quick add's live highlighting and pills give immediate feedback on what was understood.
- Safe areas, the keyboard-riding add card and the page hold show real attention to how iOS behaves.

## Hidden screens (second pass, same day)

The first pass only looked at what shows without tapping. This pass opened the filter sheet, the sort panel, the drawer's + forms, long-press and ••• menus, the task view's pickers, Search and the completed view (browser preview, 375×812, dark mode, mock backend). The mock's search returns canned results, so search results weren't judged.

### Filter and sort

| Finding | Severity | Recommendation |
|---|---|---|
| **The filter and sort sheets have no grabber, no Done and no dimmed background.** Only a tap on the page closes them, and nothing hints at that. The task view's sheet has all three, so these feel unfinished next to it. | 🟡 Moderate | Give every bottom sheet the same anatomy: grabber, a title row with Done (or ×) on the trailing side, a scrim behind it, swipe down to close. |
| **The filter syntax hint is one 11px paragraph** (`today · in 3 days · next friday · … — combine with & \| ! ( ) and , for separate lists`). It's hard to read and does nothing when tapped. | 🟡 Moderate | Show 5–6 example terms as tappable chips that insert themselves into the field, with "More examples" linking to the full list. |
| **An invalid filter still says "2 of 2 tasks match".** While `#Nowhere` is red, the count reads as if the filter applied. | 🟢 Minor | Replace the count with "Fix the filter to apply it" while it doesn't parse. |
| **The filter field is monospaced** (placeholder too), unlike every other field. | 🟢 Minor | Use the app's typeface; the highlighting already marks the terms. |
| **A saved filter that no longer parses ("Broken") looks like any other** in the sheet's "Your filters" list and in the drawer. | 🟢 Minor | Mark it (a red dot or "Needs fixing") so you find out before opening it. |
| **The sort panel's ^ ˅ arrows are ambiguous.** They move a level up or down (their names say so), but next to a field they read as ascending/descending, and they stay visible but greyed when there's one level. | 🟡 Moderate | Use a drag handle (≡) to reorder, as iOS lists do, and hide reordering when there's one level. Show direction as its own control ("Earliest first"). |
| **The empty sort panel doesn't say what the default order is.** | 🟢 Minor | Show "Default: by date, then priority" (whatever the page does) under the title. |
| **"Priority 4" means "no priority"** in the sort headings and the priority picker. | 🟢 Minor | Call it "No priority" where it's shown. The wording is data, so it comes from `keel-core`. |

### Menus and pickers

| Finding | Severity | Recommendation |
|---|---|---|
| **Three menu styles.** The sidebar's long-press menu has icons and dims the page with the row lifted (very close to an iOS context menu); the page's ••• has icons but no dimming and mixes a green "Add section" with white items; the task view's ••• has no icons; the date menu colors whole item labels (orange, purple). | 🟡 Moderate | One menu component: icon + label in the normal text color, color only on the icon, destructive items last after a separator, the same backdrop everywhere. |
| **"Done with sub-tasks" is an on/off setting with no state.** You can't tell whether it's on. | 🟡 Moderate | A checkmark beside it when on, the way iOS menus show toggles. |
| **Pickers have no way out but tapping outside.** The calendar has no Done, Escape doesn't close it on desktop, and the priority menu runs to the bottom edge of the screen (over the home indicator area). | 🟢 Minor | Keep pickers inside the safe area; on desktop, Escape closes the open picker. |
| **The Reminders picker grows upward over the sheet's title and fields**, so you lose which task you're editing. | 🟢 Minor | Open it downward or as its own sheet level; keep the title visible. |
| **Relative reminders ("10 min before") are offered on a task with no time.** | 🟢 Minor | Decide what they mean without a time (the default reminder time?) and say so, or hide them. That's a data rule for `keel_core::reminders`. |
| **The calendar shows past days at full strength and starts weeks on Sunday**, while dates elsewhere read "Friday 13 Nov" (day before month, British style). | 🟢 Minor | Dim past days; take the first weekday from the locale (or a setting) so it matches the date format. |

### Sidebar forms and confirmations

| Finding | Severity | Recommendation |
|---|---|---|
| **The new-project field has no Add or Cancel**, and its placeholder says "Project name, then Enter" (there's no Enter key on an iPhone keyboard; it's Return or Done). The new-filter form, right below it, has both buttons. | 🟡 Moderate | One form pattern for project, label and filter: buttons on all three, placeholder "Project name". |
| **Rename drops the row's icon**; the row becomes a bare field. | 🟢 Minor | Keep the # (or tag, filter icon) beside the field so the row keeps its place visually. |
| **"Delete "Home" and all its tasks?"** doesn't say how many tasks or that it can't be undone. | 🟢 Minor | "Delete "Home"? Its 2 tasks will be deleted too. This can't be undone." |
| **The drawer's theme button is a monitor icon** with no label; it's not clear it switches appearance. | 🟢 Minor | Move appearance to Settings → Appearance (where iOS users look for it), or label it. |

### VoiceOver

| Finding | Severity | Recommendation |
|---|---|---|
| **Every check circle is named "Complete task"** (or "Complete sub-task"), through `title` only. A VoiceOver user hears the same words on every row. | 🟡 Moderate | `aria-label="Complete Pack the bag"`; once done, "Reopen …". |
| **The page's ••• and the task view's ••• are both named "More".** | 🟢 Minor | "Project options" / "Label options" / "Task options". |

### Completed view and Search

| Finding | Severity | Recommendation |
|---|---|---|
| **The last row can sit under the floating +.** The list's bottom padding is 80px; the button needs 84px plus the safe area. | 🟢 Minor | Pad by the button's height + offset + 16px + `env(safe-area-inset-bottom)`. |
| **A large empty gap above "Completed"** when the open list is short. | 🟢 Minor | Keep the section gap the same as between other groups. |
| **Search's placeholder is cut off** ("Search tasks, descriptions and l…"). | 🟢 Minor | "Search" is enough; the empty state already explains what's searched. |

What works well here: the filter field's live highlighting and its inline "No project named …" message; the sort's chip under the title, with the active icon tinted; the sidebar's long-press menu and in-place delete confirmation; Search's scope chip and empty states; the completed rows (strike-through, muted, "Completed · Today").

## Priority recommendations

1. **Support Dynamic Type** — the one HIG requirement Keel misses outright, and it affects every screen. Root size from `-apple-system-body`, sizes in `rem`, then check the largest accessibility size on the phone.
2. **Slim the top bar** — one View options menu instead of three icons; it cuts the bar to three controls and makes each easier to find.
3. **Decide on navigation** — a tab bar for Inbox / Today / Upcoming / Browse would make the app's structure visible. Needs Noah's call on visual direction; worth mocking up side by side with the drawer.
