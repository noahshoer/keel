# Step 3: VoiceOver names

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-14) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟡 Moderate |
| Decision for Noah | None |
| Artifact | [before / after](https://claude.ai/artifact/JKVL1i8h1sQWUFML6XbJ44) |
| Plan | [2026-11-13-voiceover-names.md](../2026-11-13-voiceover-names.md) |

## Where to start in the code

- `web/src/lists/TaskRow.tsx`, `CompletedRow.tsx` (the `.check` button, `title="Complete task"`)
- `web/src/taskview/SubtaskRow.tsx`, `TaskView.tsx` (sub-task checks, the task view's ••• `MoreMenu.tsx`)
- `web/src/screens/MainPane.tsx`, `ViewMenu.tsx` (the page's •••)

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Findings:** every check circle is named "Complete task" / "Complete sub-task" through `title` only; the page's ••• and the task view's ••• are both "More".
- **Artifact:** before / after of what VoiceOver says (Noah asked for one even though nothing visible changes).
- **Tests:** Vitest with Testing Library queries by role and name (`getByRole("button", { name: "Complete Pack the bag" })`, "Reopen …" when done, "Project options" / "Label options" / "Filter options" / "Task options"); a unit test that no `button` in the rendered app lacks an accessible name.
- **Adversary focus:** very long titles (the label should still be the full title), titles with quotes or emoji, completed rows, sub-task rows in the task view, the add-task row.
- **Phone check:** VoiceOver on, swipe through Today and a task view.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-13: Started on `design/hig`. Artifact published: [before / after](https://claude.ai/artifact/JKVL1i8h1sQWUFML6XbJ44). Proposed names: circles `Complete <title>` / `Reopen <title>` (full title; empty title falls back to "task"), name in `aria-label` with `title` matching it; page ••• "Project options" / "Label options" / "Filter options"; task view ••• "Task options"; section ••• stays "Section actions"; hover-only row actions keep their names. Waiting on Noah's approval.
- 2026-11-13: Noah approved the names as shown. Plan written: [2026-11-13-voiceover-names.md](../2026-11-13-voiceover-names.md). Step starts from `2bfb713`.
- 2026-11-13: Implemented (tasks 1–4): `web/src/lists/checkName.ts`; circles in `TaskRow`, `CompletedRow`, `SubtaskRow`, `TaskView` carry `aria-label` + matching `title`; `PageActions.menuName` names the page •••; `ViewMenu.label` is required. Vitest 1535/1535. Layout baseline taken before any code change: `diag-logs/20261113-155145-layout-snapshot`.
- 2026-11-13: Layout after the change (iPhone 17 simulator, default text size): `scripts/layout-diff.sh` reports 2820 before, 2820 after, 0 differences (Today, task view, description, add card, Settings). Rust: fmt clean, clippy clean, 529 tests pass.
- 2026-11-13: Design review (subagent, browser preview 375×812, mock backend): every name matches the artifact — Today/Inbox/Upcoming circles, Project/Label/Filter options (including an invalid filter), Section actions unchanged, completed rows "Reopen …", task view Close / Task options / title circle, sub-task circles both ways, a pushed sub-task's view. No CSS in the diff. Its note that "Section actions" differs in style from "… options" was kept as approved.
- 2026-11-13: Adversary (subagent; every sidebar view, add card, task view, done task's view, Show completed, Settings, at 1024 and 375 px): no nameless buttons, no done circle named "Complete", no missed circle or •••, quotes / emoji / markup-like / blank titles hold. Findings, none fixed:
  1. During the 350 ms fill after a tap, a second tap cancels, but the circle still says "Complete …". Existed before; a VoiceOver double-tap twice inside 350 ms is unlikely, and a new name for that moment ("Cancel …"?) would be new wording Noah hasn't approved. Left for Noah.
  2. The task view's circle names the saved title, not the draft being typed. Deliberate: the draft can still hold quick-add phrases ("tomorrow p1") that saving strips; the name catches up when the save reloads.
  3. Long titles give long tooltips at 900 px+. Accepted: the plan allows tooltip wording to change on desktop.
  4. Two older buttons whose `title` differs from their name (see Found elsewhere).
- 2026-11-13: Verified. `cargo fmt --all --check` clean; `cargo clippy --all-targets -- -D warnings` clean; `cargo test` 529 passed; `cd web && pnpm check` passes (Vitest 1535/1535; Biome import order fixed in `f03abfc`). Simulator (iPhone 17, light, default text size): layout diff 0 of 2820 boxes; the before / after end screenshots differ only in rows 77–116 (the status-bar clock). Browser preview at 375: Today's circles read "Complete File the taxes" / "Complete Do laundry", with matching tooltips. No dark-mode screenshot was taken: the diff changes no CSS and names don't depend on the theme.
- 2026-11-14: `/simplify` (four cleanup reviewers): circles now spread `checkLabels(title, done)` (`title` + `aria-label` from one call); tests find circles by role and name; a dead "no More" assertion removed. Skipped: moving `menuName` to MainPane, renaming "Section actions", trimming checkName's edge-case tests. Noah approved the step; squashed onto `design/hig`.

### Phone check (open)

- VoiceOver on: swipe through Today (each circle says "Complete <title>"), a completed row ("Reopen …"), a project page's ••• ("Project options"), and a task view (••• "Task options", title circle, sub-task circles).

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.

- Buttons named only by `title`, some badly: the theme toggle reads "Theme: System (click for Light)"; Settings, sidebar Add project / label / filter, hover row actions rely on `title`. Show completed's tooltip ("Completed tasks are hidden by default") differs from its name. The search button's tooltip is "Search (/ or Ctrl+K)" against the name "Search" (adversary). (Design review, 2026-11-13.)
- Sidebar rows (Inbox, Today, Upcoming, projects, labels, filters) are plain `div`s, so VoiceOver doesn't call them buttons or links. Candidate for its own step. (Design review, 2026-11-13.)
- Section ••• is "Section actions" while the others are "… options"; renaming it to "Section options" would make them one style (left as approved). (Design review, 2026-11-13.)
