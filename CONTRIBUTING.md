# Contributing to Keel

Thanks for helping. This describes how the project already works. Anything still undecided is listed at the end.

## License

Keel is licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option. Unless you explicitly state otherwise, any contribution you intentionally submit is dual licensed the same way, without additional terms.

## Setup

You need:

- **Rust**, stable (`rust-toolchain.toml`)
- **Node 24** (`.nvmrc`) with `corepack enable`
- The [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS
- For iOS only: a Mac with Xcode

```bash
cd web && pnpm install && cd ..
cargo install wasm-bindgen-cli --version 0.2.129 --locked --root .tools   # .tools/ is git-ignored
cargo install tauri-cli --version 2.12.3 --locked   # CI pins this version
```

## Layout

| Crate / folder | What |
|---|---|
| `crates/core` (`keel-core`) | Pure domain rules: recurrence, streaks, filters, quick add, views. No I/O |
| `crates/storage` (`keel-storage`) | SQLite repository and migrations |
| `crates/service` (`keel-service`) | `AppService`: views, dispatch, search, reminders |
| `crates/src-tauri` (`keel`) | Tauri commands and notifications |
| `crates/core-wasm` | `keel-core` as WebAssembly for the UI |
| `crates/plugin-ios`, `crates/plugin-glass` | Swift plugins (the glass one is parked) |
| `web/` | React + TypeScript UI |
| `docs/` | Specs and plans in `docs/superpowers/`, notes in `docs/notes/` |

[CLAUDE.md](CLAUDE.md) has the full architecture notes.

## Where code goes

- **Data rules go in `keel-core`**, with Rust tests: anything true about tasks, dates, recurrence, parsing, filters, grouping, streaks. The UI calls them through IPC or wasm and never re-implements them in TypeScript.
- **Screen rules stay in the web UI**, typed and tested with Vitest: layout, gestures, keyboard timing, navigation, focus.
- If a frontend function starts deciding something about a task, move it to `keel-core`.

## Run it

```bash
cd web && pnpm dev                          # UI in a browser with a mock backend (localhost:5173)
cd crates/src-tauri && cargo tauri dev      # desktop app with hot reload
cd crates/src-tauri && cargo tauri ios dev  # iOS (Mac only)
```

More in [docs/notes/build-and-run.md](docs/notes/build-and-run.md).

## Check your change

CI runs these; run them before asking for review.

```bash
cd web && pnpm build         # the app crate won't compile without web/dist
cd web && pnpm check         # wasm build, tsc, Biome, Vitest, dependency vetting
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test                   # includes the doc examples
RUSTDOCFLAGS="-D warnings" cargo doc --no-deps -p keel-core -p keel-storage -p keel-service
scripts/check-bindings.sh    # if you added or changed a Tauri command
```

New behaviour gets a failing test first (Rust for data rules, Vitest for screen rules). When adding a Tauri command, follow the checklist in CLAUDE.md ("Conventions").

## Docs

The [documentation site](https://noahshoer.github.io/keel/) is built by `.github/workflows/docs.yml` from `main`. Guide pages are Markdown in `docs/guide/src` (the table of contents is `SUMMARY.md`). To build it locally:

```bash
cargo install mdbook --version 0.5.4 --locked --root .tools   # once; the version docs.yml uses
.tools/bin/mdbook build docs/guide        # guide → docs/guide/book (or `serve` to preview)
cargo doc --no-deps -p keel-core -p keel-storage -p keel-service   # Rust API → target/doc
cd web && pnpm run docs:api && ../.tools/bin/mdbook build api-docs   # TypeScript → web/docs-api/site
```

The site puts `target/doc` under `api/` and `web/docs-api/site` under `web/`. The TypeScript reference covers the modules `web/api-docs/entry.ts` re-exports; its pages come from their doc comments.

## Reporting bugs and proposing features

Open an [issue](https://github.com/noahshoer/keel/issues). For a bug include:

- What you did, what you expected, and what happened
- Platform (Windows desktop, iOS simulator, iPhone) and iOS version
- The task text or filter involved, if it's a parser or recurrence problem
- A diagnostics log if relevant: Settings → Diagnostics logging, then see `scripts/diag.sh`. Review it before posting; it can contain task text

For a feature, describe the problem first, then the behaviour you'd like. Accepted ideas are added to the [roadmap board](https://github.com/users/noahshoer/projects/2), which is where priority is set.

## Branches and pull requests

- Work for one issue stays on one branch until the issue is done.
- Open a pull request against `main`. CI (Windows build and tests, iOS build, web checks) must pass; docs-only changes skip it.
- The maintainer merges; nothing is pushed to `main` directly.
- Never commit secrets. The repository is public.

## Changelog

User-visible changes (features, behaviour changes, fixes, security) add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md), in the same pull request. Internal-only changes (refactors, CI, docs) don't need one. When a release is cut, the maintainer renames Unreleased to the version and date and starts a new empty Unreleased.

## Documentation

Every public item in `keel-core`, `keel-storage` and `keel-service` needs a doc comment (`#![warn(missing_docs)]`, and CI builds the docs with warnings denied). Preview the Rust docs with `cargo doc --no-deps --open -p keel-core -p keel-storage -p keel-service`.

Doc comments on types that are exported to TypeScript are copied into `web/src/bindings`, so run `scripts/check-bindings.sh` and commit the result when you change them.

Specs and plans live in `docs/superpowers/`. A user guide and the published API site are planned in [#1](https://github.com/noahshoer/keel/issues/1); until then, update the README or the relevant doc when a change makes it wrong.

## Decisions still needed

- **Outside contributions.** Whether and how pull requests from others are accepted, and any review expectations.
- **Versioning and releases.** No tags exist yet; the version scheme and release process aren't settled.
- **Issue and PR templates.** None exist yet.
- **Docs site.** mdBook versus Astro Starlight is open in [#1](https://github.com/noahshoer/keel/issues/1).
