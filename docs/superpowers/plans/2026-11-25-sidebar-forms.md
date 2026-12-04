# Sidebar Forms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The drawer's add-project and add-label forms and its rename get the filter form's anatomy (the row's icon, the field, Cancel and Add / Save under it; Return saves; Escape, Cancel or a tap outside discards). A label name that already exists is named in the form. The delete question for a project, label or filter says what goes and that it can't be undone. The theme button leaves the drawer for Settings → Appearance (option A, Noah 2026-11-25). The drawer's numbers get `tabular-nums` (left over from step 8).

**Architecture:**
- Data rules in `keel-core`, new module `lists` (what the sidebar says about its projects, labels and filters):
  - `delete_question(target, all, sections) -> DeleteQuestion { title, detail }`. A project counts its open and completed tasks (`checked`) and its sections, which `ProjectDelete` takes with it; a label counts the tasks that carry it (case-insensitive, as `LabelDelete` matches); a filter needs no data.
  - `existing_label(labels, name, except) -> Option<String>`: the label a name already belongs to (trimmed, case-insensitive, as `LabelAdd` / `LabelUpdate` match), skipping the one being renamed.
  - wasm: `deleteQuestion`, `existingLabel`; ts-rs bindings for `DeleteTarget` and `DeleteQuestion`.
- Screen rules in `web/src/shell`: one `NameForm` (icon, field, Cancel / submit, Escape, click outside) used by add project, add label and `ManagedRow`'s rename. `listActions` takes the question from `deleteQuestion`; `ActionPopup` shows its title and detail. Sections keep their own one-line question (not in this step; logged under Found elsewhere).
- Theme: `Settings` takes `theme` / `setTheme` and shows a System / Light / Dark segmented row first in Appearance. The brand row keeps the gear only; `nextTheme` / `themeLabel` go.

**Tech Stack:** Rust (`keel-core`, `keel-core-wasm`), React + TypeScript, Vitest, app.css.

**Spec:** `docs/superpowers/plans/hig-design/09-sidebar-forms.md` and the artifact https://claude.ai/artifact/VitWtX76vv1G2vRq26sW67.

## Global Constraints

- Branch `design/hig`; the step starts from `63a56b7`. Commit per task; squash on Noah's approval. No merge, no push.
- TypeScript never counts tasks or decides whether a label exists: it calls the wasm functions with `loaded` and shows what comes back.
- Sizes in `rem` (px / 17); new or renamed font-size rules go in `px-baseline.json`. No new text colors (the label note reuses `.filter-hint`). Buttons at 44 pt on touch.
- Desktop (900 px and up) changes the same way: same forms, delete question, and the theme button leaves the sidebar for the Settings dialog. Nothing else moves.
- Layout baseline `diag-logs/step9-before-layout.log`. Expected movers: the brand row's buttons (theme button gone, gear moves right), the `.nav-item .count` digits (tabular). Settings' Appearance card grows by the Theme row; everything under it moves down.

## Review Focus

1. The keyboard over the form in the drawer (`drawerKeyboard.ts`): the actions row must stay above it.
2. Duplicate names: label in any case and with spaces; renaming a label to another's name (allowed, merges; the note says so); a project may share a name.
3. Empty or spaces-only names: Add / Save disabled; Return does nothing.
4. Deleting a project with sections, sub-tasks, completed tasks only, nothing; a label on no tasks; singular and plural wording.
5. Settings' theme row at the largest text size and 320 pt; VoiceOver names of the segments.

---

### Task 1: Delete question and label check in keel-core

**Files:** `crates/core/src/lists.rs` (new), `crates/core/src/lib.rs`, `crates/core/tests/ts_bindings.rs`, `crates/core-wasm/src/lib.rs`, `web/src/core/index.ts`, regenerated `web/src/bindings`.

- [ ] Failing tests in `lists.rs`: project with 3 open + 1 completed + 1 section → "Its 3 tasks, 1 completed task and 1 section go too. This can't be undone."; 1 open only → "Its 1 task goes too. …"; nothing → "It has no tasks. This can't be undone."; deleted tasks and other projects' tasks not counted; sub-tasks counted; label on 2 tasks (one in another case) → "It comes off 2 tasks; the tasks stay. …"; label on none → "No tasks have it. …"; filter → "Your tasks stay. This can't be undone."; titles `Delete “Home”?`, `Delete label “errand”?`, `Delete filter “Important”?`. `existing_label`: " Errand " finds "errand"; empty → None; except skips itself.
- [ ] Implement, wasm exports, bindings (`scripts/check-bindings.sh`); `cargo test -p keel-core`; commit.

### Task 2: One name form for add and rename

**Files:** `web/src/shell/NameForm.tsx` (new) + `NameForm.test.tsx`, `Sidebar.tsx`, `ManagedRow.tsx`, `app.css`, `web/src/styles/px-baseline.json`, `Sidebar.test.tsx`.

- [ ] Failing Vitest: the project, label and filter forms each render Cancel and a submit button; submit disabled while the name is blank; Return adds and closes; Escape and Cancel close without adding; a click outside closes; the label form names an existing label and disables Add; rename shows the row's icon, Cancel / Save, and a label rename onto another name says it merges and keeps Save on.
- [ ] Implement; `pnpm check`; commit.

### Task 3: The delete question in the popup

**Files:** `listActions.ts`, `ActionPopup.tsx`, `RowMenu.tsx`, `ManagedRow.tsx`, `FilterForm.tsx`, `ViewMenu.tsx`, `MainPane.tsx`, `SectionBlock.tsx`, `Sidebar.tsx`, `app.css`, tests.

- [ ] Failing Vitest: deleting a project from its row and from its page's ••• shows the keel-core title and detail; a label's and a filter's too; a section's question is unchanged.
- [ ] Implement; commit.

### Task 4: Theme in Settings; tabular counts

**Files:** `Settings.tsx`, `settings.test.tsx`, `Sidebar.tsx`, `App.tsx`, `theme.ts` / `theme.test.ts`, `icons.tsx` (drop unused icons), `app.css`, `fontSizes` baseline if needed, `scripts/sim-checks/drawer-buttons.js`.

- [ ] Failing Vitest: the drawer has no theme button; Settings → Appearance has a Theme row whose three buttons are `aria-pressed` for the current theme and set it; `.nav-item .count` has `tabular-nums` (style check).
- [ ] Implement; commit.

### Task 5: Sim checks

**Files:** `scripts/sim-checks/sidebar-forms.js`, `sidebar-form.js`, `sidebar-rename-save.js`, `drawer-buttons.js`.

- [ ] Update the scenarios to the new forms (Cancel / Add buttons, Escape now closes, the question's detail, the gear only); run on the new build and compare screenshots with `diag-logs/step9-before-sidebar-forms/`.
