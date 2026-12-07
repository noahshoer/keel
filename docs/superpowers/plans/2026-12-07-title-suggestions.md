# Title suggestions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** While a `#project` or `@label` is typed in a task title, offer the matching names (issue #38).

**Architecture:** `keel-core` decides what matches at the caret and what the title becomes for each row; `web/` draws the list, handles keys and dismissal. Quick add learns existing multi-word labels first, so every row it offers reads back as that label.

**Tech Stack:** Rust (`keel-core`, `core-wasm`), React + TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-title-suggestions-design.md`

## Global Constraints

- Matching, ordering and text replacement live in `keel-core`; TypeScript compares no names.
- Existing one-word `@label` and `#project` parsing doesn't change.
- Offsets crossing wasm are UTF-16 units.

## Review Focus

- Emoji or accented text before the sigil: caret and replacement land correctly.
- `#2` / `@1` with no such name: no list.
- Enter on `@home ` when `home depot` also exists: saves, doesn't pick.
- IME composition: Enter and arrows belong to the composition.
- Tapping a row in the task view: the field doesn't blur and commit first.

---

### Task 1: Quick add reads existing multi-word labels

**Files:** `crates/core/src/quickadd.rs`, `crates/core/src/editor.rs`, `crates/core-wasm/src/lib.rs`, callers in `web/src` and tests.

**Produces:** `parse(input, today, projects, sections, labels)`, `parse_keeping(…, labels, plain)`, `parse_title(v, projects, sections, labels, today)`; every editor function that parses takes `labels: &[Label]` after `sections`.

- [ ] Test `a_known_label_may_have_spaces`: with label `waiting on`, `parse("call @Waiting On friday")` gives labels `["waiting on"]`, content `call`; without the label, labels `["Waiting"]`; a deleted label doesn't match.
- [ ] Run `cargo test -p keel-core a_known_label`; fails to compile / fails.
- [ ] In `parse_tokens`, before the one-word `@` branch, take `match_name(&t, i, "@", &label_names)` when it spans more than one word.
- [ ] Thread `labels` through; `cargo test -p keel-core` and `cd web && pnpm check` pass.
- [ ] Commit.

### Task 2: `keel_core::suggest`

**Files:** create `crates/core/src/suggest.rs`; modify `lib.rs`, `core-wasm/src/lib.rs`, `web/src/core/index.ts`.

**Produces:**
```rust
pub struct Suggestions { pub kind: SpanKind, pub at: usize, pub preselect: bool, pub items: Vec<Suggestion> }
pub struct Suggestion { pub name: String, pub color: Option<String>, pub inbox: bool, pub title: String, pub caret: usize }
pub fn suggest(v: &EditorValues, projects, sections, labels, today, caret: usize) -> Option<Suggestions>
fn rank(name: &str, query: &str) -> Option<u8>   // lower first; None: no match
```
wasm/TS: `titleSuggestions(values, projects, sections, labels, today, caret): Suggestions | null`.

- [ ] Tests: bare `@` lists all; prefix narrows, any case; no match → `None`; sole exact match → `None`; multi-word name matches across a space; pick replaces the whole word, adds one space, keeps the rest; caret after emoji; second `#` → `None`; phrase in `plain` → `None`; `a@b` (mid-word) → `None`; `preselect` false when the typed text is a name; `rank` puts exact before prefix.
- [ ] Run `cargo test -p keel-core suggest`; fails.
- [ ] Implement all but `rank`. `rank` is the human's contribution (`TODO(human)`).
- [ ] Tests pass; export through wasm; `pnpm check`. Commit.

### Task 3: Suggestion list in the task card

**Files:** create `web/src/editor/useSuggestions.ts`, `web/src/editor/SuggestList.tsx`, `web/src/editor/suggest.test.tsx`; modify `HighlightedTitle.tsx`, `TaskEditor.tsx`, `web/src/styles/app.css`.

**Produces:** `useSuggestions({ values, projects, sections, labels, today, field, onPick(title) })` → `{ list: ReactNode | null, onCaret(caret: number | null), onKey(e): boolean }`. `HighlightedTitle` gains `onCaret?` and `onKey?`.

- [ ] Tests (render `TaskEditor`): typing `@e` shows rows; Down + Enter puts the second name in the title and doesn't submit; Tab picks; Escape closes the list and leaves the card; it stays closed while the same word grows; a tap on a row picks; Enter on an exact name submits.
- [ ] Run `pnpm vitest run suggest`; fails.
- [ ] Implement; the list is a `.popover` placed by `usePlacedPopover`, a `useLayer` for Escape, rows `preventDefault` on mousedown, and the card gets `.picking` while it's open.
- [ ] Tests and `pnpm check` pass. Commit.

### Task 4: Task view title

**Files:** `web/src/taskview/GrowingText.tsx`, `TaskView.tsx`, `web/src/taskview/taskview.test.tsx`.

- [ ] Test: typing `#Wo` in the task view's title and tapping `Work` leaves `… #Work ` in the field and saves nothing yet.
- [ ] `GrowingText` gains the same `onCaret?` / `onKey?`; `TaskView` uses the hook with `typeTitle`. Tests pass. Commit.

### Task 5: Verify and document

- [ ] `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `pnpm check`, `scripts/check-bindings.sh`.
- [ ] Browser preview at desktop and 375px, both editors.
- [ ] Add a paragraph to `CLAUDE.md`. Commit.
