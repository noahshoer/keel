# Step 7: Settings footers

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | none |
| Severity | 🟢 Minor |
| Decision for Noah | None (approve before / after) |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/settings/Settings.tsx`
- `keel_core::settings` (`reminder_menus`, `pick_setting`, `upcoming_when`, `import_line`) for any wording
- `scripts/sim-checks/settings.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** long explanations sit inside the rows; "Task reminders" has an "On" subtitle that repeats its switch.
- **Artifact:** Settings before / after, both themes.
- **Tests:** Settings Vitest for footer text placement; `settings.js` scenario screenshot. The wording comes from `keel_core::settings` where it does today; any wording change goes there with its Rust test.
- **Adversary focus:** the desktop dialog width; Dynamic Type at the largest size.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
