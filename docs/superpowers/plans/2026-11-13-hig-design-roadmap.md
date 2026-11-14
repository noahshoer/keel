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
| 4 | [04-small-polish.md](hig-design/04-small-polish.md) | Settings dismiss and loading, press feedback, spacing, Search placeholder | — | todo |
| 5 | [05-quick-add.md](hig-design/05-quick-add.md) | Date pill stays in view; date and priority look different | — | todo |
| 6 | [06-add-rows.md](hig-design/06-add-rows.md) | One style for "Add …" rows | — | todo |
| 7 | [07-settings-footers.md](hig-design/07-settings-footers.md) | Settings explanations as section footers | — | todo |
| 8 | [08-counts.md](hig-design/08-counts.md) | Drawer counts match the page | — | todo |
| 9 | [09-sidebar-forms.md](hig-design/09-sidebar-forms.md) | Sidebar add forms, rename, delete question, theme button | — | todo |
| 10 | [10-sheets.md](hig-design/10-sheets.md) | One sheet anatomy for filter, sort and pickers | — | todo |
| 11 | [11-menus.md](hig-design/11-menus.md) | One menu style, with toggle states | — | todo |
| 12 | [12-filter-sort-contents.md](hig-design/12-filter-sort-contents.md) | Filter hint, invalid filters, sort reorder, "No priority" | 10 | todo |
| 13 | [13-calendar-reminders.md](hig-design/13-calendar-reminders.md) | Past days, week start, reminders on untimed tasks | — | todo |
| 14 | [14-navigation.md](hig-design/14-navigation.md) | Tab bar or drawer | 1, 2 | todo |
| 15 | [15-top-bar.md](hig-design/15-top-bar.md) | One View options menu in the top bar | 11, 14 | todo |

## Why this order

- The typeface comes first because Dynamic Type sizes are tuned to its metrics. Dynamic Type comes next because it changes every size in `app.css`; later steps then write sizes in `rem` once rather than twice. Steps 3–13 don't need it to be done first, but anything they add should use `rem` once step 2 lands.
- Steps 3–9 and 13 are independent and small, so they can run in any order. They all land on `design/hig`, so run one at a time; a session beside another works on a scratch branch cut from `design/hig` and is squashed back onto it. Where two touch the same file (`app.css`, `Settings.tsx`), land one before starting the other's implementation.
- Steps 10 and 11 build the shared sheet and menu that step 12 fills and step 15 reuses.
- Navigation (14) comes before the top bar (15), because a tab bar removes the ☰ button and changes what the top bar holds. It waits for steps 1–2 so the prototype uses final type sizes.
- The floating + stays: it was Noah's pick (issue #13, option A).
