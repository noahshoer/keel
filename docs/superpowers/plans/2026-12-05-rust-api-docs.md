# Rust API documentation (issue #2)

Branch `docs/rust-api`. Subtask of #1. Goal: every public item in `keel-core`, `keel-storage` and `keel-service` has a doc comment, each crate has an overview, and `cargo doc --no-deps` is clean (the CI-published site at `/api/` is #1's job).

## Where it stands (2026-12-05)

`RUSTDOCFLAGS="-W missing_docs"` reports about 515 undocumented public items in `keel-core`, 3 in `keel-storage` and 25 in `keel-service`. `keel-core` has no crate overview. `cargo doc` already warns 5 times: a link to a private item (`views::is_done`), unclosed `<id>` tags in `arrange.rs`, and an unresolved `[source]` link in `service/src/diag.rs`.

Undocumented items in `keel-core`, by file: model 99, editor 77, commands 67, filter 43, arrange 30, import/todoist 29, views 24, quickadd 21, task_view 19, page 19, recurrence 17, repository 13, settings 12, lists 12, calendar 10, reminders 4, search 3, phrases 1, ids 1.

## Steps (a commit each)

1. **Fix the existing rustdoc warnings** so the baseline is clean.
2. **Crate overviews** (`//!`): `keel-core` (module map, the "no I/O" rule, the command log), then `keel-storage` and `keel-service`.
3. **`keel-core` core types:** `model`, `commands`, `recurrence`, `streak`, `repository`, `ids`. Document invariants (idempotent commands, append-only `Recurrence` and `Action` variants) and errors.
4. **`keel-core` the rest, a few modules per commit:** `views`, `filter`, `quickadd`, `phrases`, `editor`, `arrange`, `task_view`, `page`, `lists`, `settings`, `reminders`, `search`, `calendar`, `import`.
5. **`keel-storage` and `keel-service`.**
6. **Examples:** doctests on the entry points worth showing (parsing a quick-add line, `Recurrence::next_after`, applying a command). They run under `cargo test --doc`.
7. **Enforce:** `#![warn(missing_docs)]` in the three crates, and a CI step `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps`, so it stays clean.

`keel` (src-tauri), `keel-core-wasm` and the plugins are not in scope for the missing-docs lint: their public surface is Tauri commands and wasm bindings, described elsewhere (CLAUDE.md and the generated TypeScript bindings). Their existing doc comments stay.

## Done (2026-12-05)

All seven steps. Every public item in the three crates is documented, `#![warn(missing_docs)]` is on, the `web` CI job builds the docs with `-D warnings`, and three doctests cover recurrence, quick add and replaying a command. `ts-rs` copies doc comments into `web/src/bindings`, so each docs commit also carries the regenerated bindings. What's left is publishing under `/api/` (#1).

## Not in this issue

Publishing the docs (#1), a user guide, TypeDoc.
