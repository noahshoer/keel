# Step 17: Leftovers (B, C, D) — plan

Step file: [hig-design/17-leftovers.md](hig-design/17-leftovers.md). Part A (the grey parent card): Noah picked B on 2026-11-29 (Task A1 below).

**Goal:** one Escape order for every layer; single-choice picker sheets close with the slide; sheets keep Tab inside; the editor view carries the all-day time; the three older localStorage wrappers use `shell/devicePref.ts`. Nothing looks different.

## Global constraints

- `design/hig` only, from 281faf3; one commit per task; stage files by name after `git status --short`; never push or merge.
- Data rules in keel-core (Rust tests); screen rules in plain `.ts` modules with Vitest; components wire them through hooks.
- No visual change at any width: 700 px and below, 701–899 px and 900 px and up look the same as at 281faf3 (layout diff 0). Respect Reduce Motion.
- Reuse what exists: `useDialogFocus`, `openAndFocus` (`shell/focus.ts`), `useAnchoredPopup` / `AnchoredPopup` / `AnchoredMenu`, `MenuList` / `menu.ts`, the Sheet and `sheetClose.ts`, `shell/devicePref.ts`.
- Biome and Vitest paths are written out (no shell variables).

## Review focus

- Escape: only the topmost layer closes, on every path that closed something before (menus, sheets, pickers, the add card, Settings, the task view); nothing that didn't close before now closes, except the add card and its pickers on a document-level Escape (the step 13 fix).
- Focus return after a layer closes is unchanged (step 11's "back on the •••").
- The single-choice slide runs once and `onClose` runs once; Reduce Motion closes at once.
- Tab / Shift+Tab wrap inside a sheet; a sheet with one focusable keeps it.

## Task B1 — the layer stack

`web/src/shell/layers.ts` (new), tests `web/src/shell/layers.test.ts`.

- `openLayer(onEscape): () => void` pushes a layer and returns its removal (removing from anywhere in the stack, so an inner layer closing first is fine). `useLayer(active, onEscape)` is the hook (latest callback, like `useEscape`). One `keydown` listener on `document` in the **capture** phase while the stack is non-empty: on Escape it calls the top layer's callback, `preventDefault`s and `stopPropagation`s, so no element handler below also acts. With the stack empty it does nothing (field-only handlers keep working).
- Order is the order layers open. React runs a child's effect before its parent's within one commit; no layer here opens in the same commit as one above it, and the module comment says so.
- `useEscape` in `shell/focus.ts` becomes `useLayer` (one name; callers updated).

Tests: push / pop order, removing a middle layer, Escape calls only the top, nothing with an empty stack, the listener is removed when the stack empties, an element `keydown` handler below doesn't run when a layer took the key.

## Task B2 — every layer on the stack

Each handler in the step file's table moves onto `useLayer`:

- `useAnchoredPopup`: its own Escape listener → `useLayer(true, close)`. Every anchored popup and menu is a layer.
- `Sheet`: `useLayer(true, close)` (the slide).
- `SortSheet` `DirectionMenu`: drop its `onKeyDown` / `stopPropagation`; it's an `AnchoredMenu`, so it is already the top layer over the sheet.
- `PickerFrame`'s placed popover: `useLayer(true, onClose)`. `Scheduler` drops its `onKeyDown` / `stopPropagation` (the frame or the sheet is its layer).
- `TaskView`: drop its `useEscape` (its pickers are frames, its ••• menu is an `AnchoredMenu`).
- `TaskEditor`: `useLayer(true, …)` with today's order (the new-names prompt, else the open picker, else cancel) instead of the form's `onKeyDown`. A document-level Escape now reaches it.
- `Settings`: `useLayer(true, …)` (an open menu or InfoTip, else close) instead of the scrim's `onKeyDown`.
- `FilterSheet`: the name field is a layer while naming (`useLayer(naming, () => setNaming(false))`), dropping its `stopPropagation`; the query field's `onEscape` goes (the sheet's layer closes it).
- Not layers, unchanged: `NameForm`, `PageEdit`, the field-only handlers (Sidebar search, SearchPane, SectionBlock). They act only on a key inside them; with a layer open, the layer wins.

Tests (Vitest, beside the components): a menu over a sheet (Escape closes the menu, the sheet stays; again, the sheet goes); the sort direction menu over the sort sheet; a picker open over the add card (Escape closes the picker, the card stays); a document-level Escape (dispatched on `document.body`) closing the add card's picker, then the card. Existing Escape tests pass unchanged.

## Task C1 — single-choice picks slide

- `PickerFrame` takes an optional `closer` and passes it to `Sheet` (which already fills it with its slide). `Menu` (Priority, Repeat, Project) and `Scheduler` (quick dates, a day picked without a time, No date) close after a pick through `closer.current ?? onClose`, so the sheet slides and `onClose` runs once after it; the placed popover closes as before.
- Tests: `PickerFrame.test.tsx` / `pickers.test.tsx`: in a sheet a pick leaves the sheet in place with `transform: translateY(100%)` and `onClose` runs after `SETTLE_S`; under Reduce Motion (`stubMedia`) it closes at once; placed, it closes at once.

## Task C2 — Tab stays in a sheet

- `web/src/sheets/tabTrap.ts`: `nextTabStop(stops, current, back)` gives the element Tab (or Shift+Tab) should move to when it would leave the sheet (wrap first ↔ last; `null` to let the browser move inside). `Sheet` lists its focusable elements on `keydown` Tab and applies it.
- Tests: `tabTrap.test.ts` (wrap forward and back, focus on the sheet itself, one stop, none); `Sheet.test.tsx` (Tab from Done goes to the first stop, Shift+Tab from the first goes to Done).

## Task D1 — the editor view carries the all-day time

- keel-core: `editor_view` takes `all_day_time: Option<&str>` (the setting; `None` = off). `EditorView.all_day_time: Option<String>` is that time when the shown values have a due without a time, else `None`. Rust tests in `editor.rs`. core-wasm passes it; bindings regenerated (`scripts/check-bindings.sh`).
- UI: `web/src/editor/allDayTime.ts` keeps the setting read once (`get_reminder_settings`; unread → `defaultAllDayTime()`), with `useAllDayTime()` and a `setAllDayTime` that Settings calls after saving. `TaskEditor` and `TaskView` pass it to `editorView`; `ReminderPicker` takes the view's `all_day_time` (and whether it's read yet) instead of fetching. Its existing tests keep their assertions.

## Task D2 — device prefs on one helper

- `lists/showSubtasks.ts`, `lists/completion.ts`, `shell/theme.ts` read and write through `devicePref` / `saveDevicePref`, keys (`show-subtasks`, `completion-icon`, `theme`) and defaults unchanged. One test per wrapper: a stored value survives a re-read; existing tests pass.

## Task A1 — the head left out on project pages (Noah's B)

- keel-core: `views::card_shapes` gains `within_project`; `page::draw` passes it for `PageKind::Project`, so the walk to a card's head (and the page's counts) stays inside the project in `Heads` and `Grouped`, as `TopLevel` already does. `views::cards` (wasm, other pages) passes `false`.
- Tests: `page::tests` — a sub-task moved alone heads its own card on its project page, filtered, with sub-tasks shown, and both; on Today its parent from another project still heads the card.
- UI: none (the card is drawn as any task row).
