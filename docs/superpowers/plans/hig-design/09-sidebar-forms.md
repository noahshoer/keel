# Step 9: Sidebar forms and confirmations

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-27) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | Theme button: move to Settings → Appearance, or label it |
| Artifact | [forms, rename, delete; theme A / B / C](https://claude.ai/artifact/VitWtX76vv1G2vRq26sW67) |
| Plan | [2026-11-25-sidebar-forms.md](../2026-11-25-sidebar-forms.md) |

## Where to start in the code

- `web/src/shell/Sidebar.tsx` (add forms for project, label, filter; the theme button)
- `web/src/shell/clickOutside.ts`, `drawerKeyboard.ts`, `focus.ts`
- `web/src/shell/RowMenu.tsx`, `ActionPopup.tsx`, `listActions.ts` (rename, delete confirm)
- `scripts/sim-checks/sidebar-form.js`, `sidebar-rename-save.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** the new-project field has no Add or Cancel and says "then Enter"; the new-filter form has both; rename drops the row's icon; the delete question doesn't say how many tasks go or that it can't be undone; the drawer's theme button is an unlabeled monitor icon.
- **Artifact:** before / after for the project, label and filter forms, rename, and the delete question.
- **Tests:** Vitest that the three add forms render the same buttons and keyboard behavior (Return saves, Escape and a tap outside discard, as `clickOutside.ts` does now); the delete text's task count comes from data the sidebar already has (if it needs a count it doesn't have, that goes in `keel-core`); `sidebar-form.js` and `sidebar-rename-save.js` updated.
- **Adversary focus:** the keyboard over the form in the drawer (`drawerKeyboard.ts`); a duplicate name; an empty name; deleting a project with sub-projects or sections.
- **Decision folded in:** the theme button moves to Settings → Appearance or gains a label; the artifact shows both.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-25: started from 63a56b7. Layout baseline from a fresh simulator build: `diag-logs/step9-before-layout.log` (iPhone 17 sim, 3159 boxes). Drawer scenario `scripts/sim-checks/sidebar-forms.js` (written by a Sonnet agent; changes no data) run on the baseline: `diag-logs/step9-before-sidebar-forms/` (screenshots drawer, project, label, filter, rename, delete-project, delete-label, end; 19 `[check]` lines). Run: `scripts/sim-check.sh <udid> scripts/sim-checks/sidebar-forms.js drawer@7 project@11 label@16 filter@21 rename@26 delete-project@31 delete-label@36 end@40`. It confirmed Escape does nothing in the add-project / add-label forms, rename drops `.nav-icon`, and the brand buttons have no `aria-label` (title only).
- 2026-11-25: what's there now: the project and label add forms are a bare field ("Project name, then Enter") with no Escape handling, closed only by a tap outside; the filter form has Cancel / Add filter. Rename (`ManagedRow` `RenameForm`) replaces the row with a bare field (icon and count gone). Delete questions are fixed strings in `web/src/shell/listActions.ts` ("Delete “Home” and all its tasks?"). `ProjectDelete` soft-deletes the project and every task in it (open and completed) and leaves its sections orphaned; projects don't nest in the UI. `LabelAdd` folds a case-insensitive duplicate into the existing label (no error); `ProjectAdd` allows duplicates. The theme button cycles System → Light → Dark with only a `title`.
- 2026-11-25: artifact: before / after for the forms (same anatomy as the filter form: icon, field, Cancel / Add; a duplicate label is named and not added), rename (icon stays, Cancel / Save), the delete question (counts and "can't be undone", wording from keel-core); theme button options A (move to Settings → Appearance, recommended), B (keep, with its name), C (icon opens a named menu). Waiting on Noah.
- 2026-11-25: Noah picked **A** (the theme moves to Settings → Appearance as System / Light / Dark) and the forms, rename and delete question as shown.
- 2026-11-25: plan [2026-11-25-sidebar-forms.md](../2026-11-25-sidebar-forms.md). Built: `keel_core::lists` (`delete_question`, `existing_label`; wasm `deleteQuestion`, `existingLabel`); `web/src/shell/NameForm.tsx` for add project / add label / rename (icon, field, Cancel / Add or Save; Return saves once; Escape anywhere in the form, Cancel or a click outside leave); the delete popup shows keel-core's title and detail, computed only when Delete is tapped (`Ask` in `listActions.ts`); the theme is a System / Light / Dark control first in Settings → Appearance (`ThemeSetting`) and the drawer's theme button is gone (`nextTheme`, `themeLabel`, `MonitorIcon`, `MoonIcon` removed); `.nav-item .count` has `tabular-nums` (step 8's leftover, struck there). Additions beyond the artifact: renaming a label onto another label's name says “Saving merges this label into “home”.” and still saves (`LabelUpdate` merges), and the page then opens under the existing label's spelling. Desktop (900 px and up) shows the same forms, question and theme move; nothing else changes there.
- 2026-11-25: adversary (Sonnet). Fixed, each with a failing test first: Return twice fast added two projects (one save per form now); Escape only worked in the field; a label renamed onto another's name in another case kept the typed spelling in the open view; the theme row overflowed 320 pt at XXXL by 3 pt (it wraps under its name now). Held up: the counts match what `ProjectDelete` / `LabelDelete` take (`loaded.all` is the same `is_deleted = 0` set, checked tasks included); `existing_label` matches `LabelAdd` / `LabelUpdate` (ASCII case, trimmed, deleted labels free); blank names; the drawer keyboard reveals the whole form (`closest("form")`); no wasm call per row. Skipped: focus isn't returned to the + after the form closes (it never was; logged under Found elsewhere).
- 2026-11-25: layout. After: `diag-logs/step9-after-layout.log` from a fresh build; diffed against `diag-logs/step9-before-layout-renamed.log` (the baseline with Appearance's row indices shifted by one for the new Theme row): 63 differences, all intended: the brand row loses `.theme-toggle` (the gear stays at x 300); the drawer's counts widen 3.5–4.5 pt with tabular digits (one project name beside a count narrows 3.5 pt); Settings' Appearance card gains the 64 pt Theme row and everything under it moves down 64 pt. No other screen moved.
- 2026-11-25: drawer scenario on the new build: `diag-logs/step9-after-sidebar-forms/` (same screenshots as the baseline). Escape now closes the add-project and add-label forms; the forms show Cancel / Add (disabled while blank); rename keeps `.nav-icon` with Cancel / Save; the delete question reads e.g. “Delete “E2E”? / Its 11 tasks and 3 completed tasks go too. This can’t be undone.”; the brand row has only the gear. `sidebar-form.js`, `drawer-buttons.js` follow the new markup.
- 2026-11-25: design review (Sonnet), from the simulator screenshots and the CSS. Fixed: the chosen theme segment hardly stood off its track in dark (new `--segment-on`, track `--field-fill`); Cancel's grey pill nearly vanished on the drawer's page in light (a card-colored pill on the phone, filter form too); the question's buttons sat 4 pt left of its text; its detail left "undone." alone on a line (`text-wrap: pretty`). Not changed: the buttons are 44 pt on touch already (`.confirm-actions .btn` under `pointer: coarse`); the dark Delete label is about 6.4:1; the rename's actions stay 8 px in from the card's edge (the field is always focused while open, and a tap outside closes it); no funnel icon on the filter form's name (taste).
- 2026-11-25: /simplify (reuse and efficiency on Haiku, simplification and altitude on Sonnet). Applied: the delete question is asked once when it opens, not on each render of the open popup (each ask is a wasm call over every task); `delete_question`'s project arm is one fold and a filtered list (no `(usize, String)` pairs), and the label arm uses `model::contains_name`; one `labelNote` in `Sidebar.tsx` for the add and rename notes; `ManagedRow` holds a boolean and passes `noteFor` straight through; the phone's drawer sets `--btn-cancel` on `.sidebar` instead of overriding `.btn-cancel`. Skipped: a slim task shape for `deleteQuestion`'s input (one call per Delete tap now); one `find_label` for `LabelAdd` / `LabelUpdate` / import / `existing_label` and one shared plural helper in keel-core (outside this step's code); a shared `FormActions` footer (touches `PageEdit` and `ActionPopup`'s other uses); one segmented control for the theme and completion mark (different bodies); dropping the `project-form` class from `NameForm` (sim checks and tests select it); `.setting-row` wrapping by default (moves other rows); `renameLabel` returning the stored name instead of `existingLabel` before `holdName` (a command-result change); the `string | Ask` union (goes once sections ask keel-core, under Found elsewhere).
- 2026-11-25: verified on c911110: `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (558 passed) and `pnpm check` (1659 passed) each exited 0; the `Sidebar.test.tsx > editing and deleting a filter` flake from the Open items didn't recur in either full run (the test now also checks the new question). A fresh simulator build gives the same 63 intended layout differences as above (`diag-logs/step9-layout-diff.txt`); the drawer scenario's 17 `[check]` lines and screenshots (`diag-logs/step9-after-sidebar-forms/`) match the baseline except where the step meant to change them. Browser preview checked at 375 and 320 pt, light and dark, and at XXXL text. Waiting on Noah's approval to squash.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- A section's delete question (`SectionBlock.tsx`) still counts its tasks in TypeScript (`total`) and doesn't say it can't be undone; it belongs in `keel_core::lists::delete_question` (a `Section` target). The section add / rename forms still say "…, then Enter" with no Cancel / Add.
- `ProjectDelete` leaves the project's section rows in the database (invisible under the deleted project). Harmless today; sync will carry them.
- Closing a drawer form (Escape, Cancel) leaves focus on `body`, not the + that opened it (VoiceOver starts over at the top).

### Phone check

- The keyboard over the taller add / rename form in the drawer (`drawerKeyboard.ts` reveals the whole form, actions row included; only the phone shows it).
- The theme control under a real finger, and at the largest text size on a 375 pt phone.
