# HIG design work: how every step runs

Read this, then your step's file. You don't need the other step files or the full critique (`docs/notes/2026-11-13-design-critique-hig.md`); your step file carries the findings it acts on. The index is `docs/superpowers/plans/2026-11-13-hig-design-roadmap.md`.

## Background

On 2026-11-13 the iPhone UI was reviewed against Apple's Human Interface Guidelines in the browser preview (`cd web && pnpm dev`, 375×812, mock backend), light and dark. Nothing was checked on the phone. The findings were split into 15 steps, one file each in this folder.

## Starting a step

1. Open the index and check your step's row: its dependencies must be `done`, and its status `todo` (or `deciding` / `planned` if you're picking it up again).
2. Check out the roadmap's one branch, `design/hig` (every step lands there; never branch off `main`). A session that has to run beside another step works on a scratch branch cut from `design/hig` and is squashed back onto it.
3. Set the step's status in the index row and in your step file's header.
4. Run the loop below. Record decisions, links and results in your step file's **Log** section as you go, not only at the end, so a later session can pick up where you stopped.

Touch only your step's files and the index row for your step. If you find something outside your step, add it to your step file's Log under "Found elsewhere" instead of fixing it.

## The loop

Skip a stage only where the step file says so.

1. **Artifact.** A published Artifact (private claude.ai page) showing the change before any code: real Keel colors, type and spacing taken from `web/src/styles/app.css`, 375 pt wide, light and dark. A step with a decision shows 2–3 options side by side with a recommendation; a step without one shows before / after. Put the link in the step file's header and the index row.
2. **Decision.** Noah picks an option (or approves the before / after). Record the choice and the date in the Log. Set status `deciding` while waiting.
3. **Plan.** A short plan in `docs/superpowers/plans/` in the usual format (goal, global constraints, review focus, tasks), naming each file it touches and which test proves each change. Link it from the step file. Status `planned`.
4. **Tests first.** Failing tests before code:
   - data rules: Rust tests in `keel-core`;
   - screen rules: Vitest next to the module (`*.test.ts`), with logic in plain `.ts` modules and components wired through hooks;
   - styles: a Vitest check that reads `app.css` where a rule can be stated (contrast in `web/src/styles/contrast.test.ts`, sizes in `rem`, no `scale(>1)` on `:active`);
   - device behavior: a `scripts/sim-checks/<name>.js` scenario with `[check]` lines and screenshots (`scripts/sim-check.sh <udid> scripts/sim-checks/<name>.js label@secs …`).
5. **Implement.** Make the tests pass; commit per task. Status `in progress`.
6. **Adversary.** A separate reviewer agent whose only job is to break the change. Give it the plan, the diff and the step's "Adversary focus", plus these defaults: the smallest phone (320 pt), the largest text size, dark and light, Reduce Motion, VoiceOver names, the keyboard up, long titles and names, empty lists, and the desktop layout at 900 px and up (which must not change unless the step says so). It reports failures with steps to reproduce; each becomes a failing test, then a fix. Status `review`.
7. **Design review.** A second reviewer agent compares the built screens (browser preview screenshots at 375 pt, light and dark, plus the simulator screenshots from the scenario) against the chosen artifact and the HIG rule the step cites. It reports differences in spacing, type, color, motion and wording. Fix each, or note why not in the Log.
8. **Verify.** `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `cd web && pnpm check`, the step's sim-check scenario, and the browser preview. List anything only the phone can show under "Phone check" in the Log.
9. **Stop and ask.** Report what was verified where, then ask Noah to approve the step. On his approval, squash the step's commits into one commit on `design/hig` (for example `git reset --soft <the commit the step started from>`, then commit) and set status `done (design/hig, <date>)`. Don't merge `design/hig` into `main` or push it: that waits until the whole roadmap is done and Noah says so.

## Global constraints

- All steps share one branch, `design/hig`, one squashed commit per step. It merges to `main` (`--no-ff`) only when the whole roadmap is done; merging and pushing each need Noah's approval, every time.
- Data rules go in `keel-core` with Rust tests; screen rules stay in the frontend with Vitest. TypeScript never decides anything about a task (dates, grouping, counts, wording that depends on data).
- New text colors pass `contrast.test.ts` (4.5:1) in both themes. Touch targets stay at 44 pt.
- The desktop layout (900 px and up) doesn't change unless the step says so.
- Liquid Glass stays parked: no `plugin:glass|*` calls.
- The floating + stays (Noah's pick, issue #13).
- Artifacts are private claude.ai pages. Link them; never commit screenshots of real data.
- The repo is public: no secrets, no Todoist reverse-engineering material.

## Status values

`todo` · `deciding` (artifact out, waiting on Noah) · `planned` · `in progress` · `review` · `done (design/hig, <date>)` · `skipped (<reason>)`
