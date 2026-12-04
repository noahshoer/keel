# Settings Footers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Settings' explanations move out of the rows into iOS-style section footers under each card; "Task reminders" loses its On / Off subtitle; "Tasks without a time" gets an ⓘ that opens a short popup (artifact v2, approved by Noah 2026-11-20).

**Architecture:** Screen rules only, no Rust (none of this wording comes from `keel_core` today). `Settings.tsx`: `SettingRow` takes a name and its control, no hint; a new `SettingFoot` (`<p class="setting-foot">`) follows a card. Notifications becomes: the switch card and its footer (the delivery note, or the blocked line when the system denies notifications, from `remindersFoot` in `rules.ts`); the three menus' card and its one-line footer; then a "Coming up" section (heading, card with "Test notification · Send" and the list). The disabled `setting-group` wraps the menus, their footer and Coming up. Appearance stays one card; the completion mark loses its hint, the sub-tasks switch's explanation is the footer. Import and Diagnostics each get a footer. The page-bottom `.modal-foot` goes. The ⓘ is `InfoTip` in `web/src/settings/InfoTip.tsx`: a 44 pt button (an 18 pt circle drawn inside) with `aria-expanded`, opening a `.popover.info-tip` placed by `usePlacedPopover`, through the shared `Pop` state (new id `"allday-info"`), so Escape and the backdrop close it as they close the menus.

**Tech Stack:** React + TypeScript, Vitest + Testing Library, `app.css`.

**Spec:** `docs/superpowers/plans/hig-design/07-settings-footers.md` and the artifact https://claude.ai/artifact/QB2PEdVYJE2mLszyFFqufM (v2).

## Global Constraints

- Branch `design/hig`; the step starts from `e6e30db`. Commit per task; squash on Noah's approval. No merge, no push.
- Sizes in `rem` (today's px over 17); `px-baseline.json` renamed by hand (`.modal-foot` → `.setting-foot`), Biome's format kept; `fontSizes.test.ts`, `contrast.test.ts` pass. Footers use `--secondary` (already passes in both themes).
- Touch targets stay 44 pt: the ⓘ button is 44 × 44 with negative block margins, so its row stays 44 pt tall.
- Desktop (900 px and up): the dialog shows the same footers at its own sizes (13 px, 12 px inset, like `.modal-section`). Width unchanged (560 px). Said in the artifact.
- Layout: baseline `diag-logs/step7-before-layout.log`. Expected movers: the `settings` screen only (rows lose hints and shrink, footers and the Coming up heading appear, the page-bottom note goes). `today`, `taskview`, `description`, `addcard` must not move.

## Review Focus

1. **Largest text size:** footers wrap, nothing clips; the ⓘ stays beside its name (the AX rule puts menu values under the name).
2. **ⓘ popup:** one open at a time with the menus; Escape closes it before Settings; VoiceOver name "About tasks without a time"; disabled with the group when reminders are off.
3. **Blocked notifications:** the switch's footer says so; turning on still shows the warning.

---

### Task 1: Footers, the ⓘ and the focus guard

**Files:** `web/src/settings/Settings.tsx`, `rules.ts`, new `InfoTip.tsx`; `web/src/editor/pop.ts` (`"allday-info"`); tests `settings.test.tsx`, `rules.test.ts`.

- [ ] Failing tests: no `.setting-hint` in any row; the footers' text in order under their cards; no "On" text; `remindersFoot` (denied → blocked line, else delivery note, `null` while unknown); headings Notifications / Coming up / Appearance / Import / Diagnostics; the ⓘ toggles its popup with `aria-expanded`, Escape closes the popup and leaves Settings open, a menu opening closes it; focus stays on the dismiss button when × becomes Back (step 4's open item; it doesn't reproduce today, so this guards it).
- [ ] Implement; commit.

### Task 2: Styles

**Files:** `web/src/styles/app.css`, `px-baseline.json`, new `web/src/styles/settingsFoot.test.ts`.

- [ ] Failing tests (reading `app.css` with `readDecls`): `.setting-foot` is `calc(13rem / 17)`, `--secondary`, 16 px inset on the phone, 12 px from 900 px; `.info-btn` is 44 × 44; no `.modal-foot` rule left.
- [ ] Implement; commit.

### Task 3: Scenario and layout

**Files:** `scripts/sim-checks/settings.js`.

- [ ] `[check]` the footers' text, the headings, the ⓘ's box and its popup's text; screenshots; `layout-snapshot.js` after and `layout-diff.sh` against the baseline; movers in the Log.
