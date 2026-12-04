# Step 1: Typeface

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (decision only: Inter, 2026-11-13) |
| Branch | `design/hig` |
| Depends on | none |
| Severity | — |
| Decision for Noah | Yes: Inter everywhere, or SF on Apple platforms |
| Artifact | https://claude.ai/artifact/LHoc2yAE6Non2atr2YLEqn |
| Plan | — |

## Where to start in the code

- `web/src/styles/app.css` (the `@font-face` rules at the top and the `body` font stack, around line 220)
- `web/src/assets/fonts/` (Inter files)
- `scripts/sim-checks/font-sizes.js`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** Inter replaces San Francisco everywhere. The HIG allows a brand face, but SF brings optical sizes and Dynamic Type metrics for free.
- **Artifact:** the Today list, a task view and Settings set in Inter and in SF (`-apple-system`), same sizes, light and dark, with a note on what changes on Windows (nothing: Inter stays there).
- **Decision:** Inter everywhere / SF on Apple platforms, Inter elsewhere.
- **If SF wins:** a font stack chosen by platform (a `data-platform` attribute set at start, or `@supports (font: -apple-system-body)`), and Inter files load only where used. Tests: a Vitest that the stack starts with `-apple-system` under the Apple flag; `font-sizes.js` updated.
- **Skip:** plan, tests and implementation if Inter stays; record the decision.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

- 2026-11-13: branch `design/01-typeface` cut from `design/hig-critique` (the roadmap files aren't on `main` yet).
- 2026-11-13: artifact published: Today, a task view and Settings in Inter (with Keel's `cv11`, `ss03`, -0.006em) and in San Francisco (`-apple-system`, tracking left to WebKit), light / dark switch, glyph and figure close-ups, trade-off table. Recommends **B, SF on Apple platforms, Inter on Windows**. Waiting on Noah.
- Note for the implementation if B wins: Keel's Inter tuning (`font-feature-settings: "cv11", "ss03"`, `letter-spacing: -0.006em`, the title's -0.02em) must not apply to SF; WebKit applies SF's per-size tracking itself when letter-spacing is `normal`.
- **2026-11-13: Noah chose A, keep Inter everywhere.** Per this step, no plan, tests or implementation. No code changed; the font stack and Inter's tuning stay as they are. Don't propose San Francisco again in later steps.
- What this means for step 2: Dynamic Type must take only the *size* from the system (`-apple-system-body`) and keep the family Inter. The step 2 file says so.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
