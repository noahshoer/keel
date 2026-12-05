# Keel roadmap

The working plan, with what's next, priorities and status, lives in the **[Keel roadmap project](https://github.com/users/noahshoer/projects/2)** on GitHub. Every open issue is on it. This file only gives the overall direction, so it rarely needs to change.

## Where Keel is

Keel is a local-first task app with streaks. Version 1 targets **iOS** (minimum iOS 26) and already runs on a phone. Windows desktop is the development target.

## Direction

1. **v1 polish.** Finish and check on the phone what's already built: parser fixes, list and completion animations, task view and streak improvements.
2. **Sync.** Every change already goes through an idempotent command log. The plan is to move storage from rusqlite to libSQL, add Turso, and design how devices are linked.
3. **Integrations.** Apple Reminders, Microsoft To Do, Google Calendar, Outlook, Notion and GitHub.
4. **Documentation.** A user guide plus Rust and TypeScript API docs published together on GitHub Pages (#1).

Not planned for v1: comments, attachments, location reminders, collaboration, templates, an activity log, backups.

## How the project board works

| Field | Meaning |
|---|---|
| **Status** | Todo, In progress (on a branch), On phone (merged or in a PR, not yet checked on the iPhone), Done |
| **Priority** | P0 next up, P1 soon, P2 later |
| **Area** | The part of the app: Parser, Lists, Editor, Task view, Streaks, Repeats, Platform, Integrations, Docs |
| **Size** | S, M or L, a rough estimate |

New ideas start as issues and are added to the board, which is where they get prioritized.
