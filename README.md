# Keel

A local-first, Todoist-style task app with streaks. Your tasks live in a SQLite database on your device; there is no account and no server.

Keel is a [Tauri v2](https://tauri.app) app with a React + TypeScript UI. The domain rules (dates, recurrence, streaks, filters, quick-add parsing) are written in Rust in `keel-core` and shared with the UI through WebAssembly.

## Status

Pre-release (`0.1.0`, no tagged releases yet). Version 1 targets **iOS 26 and later** and already runs in the simulator and on a phone. Windows desktop is the development target: everything except the iOS build is built and tested there. Sync and integrations (Apple Reminders, Microsoft To Do, Google Calendar, Outlook, Notion, GitHub) are planned after v1; see [ROADMAP.md](ROADMAP.md).

## Features

- Projects, sections, sub-tasks, labels, priorities, and saved filters with their own query language
- Due dates and times, deadlines, and recurrence (intervals, yearly, last day or workday, nth weekday)
- **Streaks** on repeating tasks, including in sub-tasks
- Natural-language quick add with live highlighting (`call mum tomorrow 5pm p1 #Family`)
- Search, a completed-task view, list filter and sort, dark mode, a responsive layout, and phone gestures
- Local notifications: a global reminder rule, per-task reminders, and a daily summary
- Todoist CSV import (Settings → Import)

Not planned for v1: comments, attachments, location reminders, collaboration, templates, an activity log, backups.

## Quick start (desktop)

Prerequisites: [Rust](https://rustup.rs) (stable, pinned by `rust-toolchain.toml`), Node 24 (`.nvmrc`), and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS.

```bash
corepack enable
cd web && pnpm install && cd ..
cargo install wasm-bindgen-cli --version 0.2.129 --locked --root .tools
cargo install tauri-cli --version 2.12.3 --locked   # CI pins this version
cd crates/src-tauri && cargo tauri dev
```

To work on the UI alone, `cd web && pnpm dev` serves it at <http://localhost:5173> with a built-in mock backend.

iOS needs a Mac with Xcode; see [docs/notes/build-and-run.md](docs/notes/build-and-run.md).

## Repository layout

| Path | What |
|---|---|
| `crates/core` | `keel-core`: pure domain rules, no I/O |
| `crates/storage` | `keel-storage`: SQLite repository and migrations |
| `crates/service` | `keel-service`: views, dispatch, search, reminders |
| `crates/src-tauri` | The Tauri app: IPC commands and notifications |
| `crates/core-wasm` | `keel-core` compiled to WebAssembly for the UI |
| `crates/plugin-ios` | The small amount of Swift Keel needs on iOS |
| `web/` | The React + TypeScript UI |
| `docs/` | Design specs, plans and notes |

## Documentation

- [ROADMAP.md](ROADMAP.md): direction, and the [Keel roadmap board](https://github.com/users/noahshoer/projects/2) for what's next
- [CONTRIBUTING.md](CONTRIBUTING.md): setup, workflow and checks
- [CHANGELOG.md](CHANGELOG.md): what changed
- [The Keel guide](https://noahshoer.github.io/keel/): using the app
- [Rust API](https://noahshoer.github.io/keel/api/keel_core/): `keel-core`, `keel-storage` and `keel-service`
- [TypeScript modules](https://noahshoer.github.io/keel/web/): the web UI's gestures, keyboard handling and IPC

## Contributing and issues

Bugs and ideas go in the [issue tracker](https://github.com/noahshoer/keel/issues). See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Licensed under either of [Apache License 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT), at your option.

Unless you explicitly state otherwise, any contribution you intentionally submit for inclusion in Keel, as defined in the Apache-2.0 license, is dual licensed as above, without any additional terms or conditions.
