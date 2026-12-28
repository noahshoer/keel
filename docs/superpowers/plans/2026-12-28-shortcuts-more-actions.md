# More Shortcuts actions: get tasks, complete a task, open a page

Issue #76, step 2, after Add Task (`2026-12-23-shortcuts-add-task.md`) and the widgets (#51).

**Decisions**
- **Get Tasks** gives a page's tasks (Today unless another is picked), as the page lists them: its saved filter and order, sub-tasks under their parents. It hands on all of them, not the 12 a widget gets, and answers with a sentence naming the first five.
- A task is passed on by its id, with its title, date, project and priority for the other actions to use. As text it's the title.
- **Complete Task** follows the app's rules through the command log. A task can be picked ahead, asked for by name, or come from Get Tasks. A repeating task that's done until its next date is left alone, so running a shortcut twice doesn't complete the next occurrence too.
- **Open Page** opens Keel there, the way a widget's tap does.
- Pages are read from the widgets' file (`Pages.swift`, now in `Shared`); tasks come from Rust, so they are never out of date.

**Steps**
- [x] `keel-core`: `widget::page_tasks`, `spoken::listed_line` / `completed_line`. `keel-service`: `shortcut_tasks`, `complete_from_shortcut`.
- [x] `keel`: `keel_tasks` and `keel_finish_task` in `shortcuts.rs`.
- [x] Swift: `TaskActions.swift`, and phrases for Siri.
- [x] CI: the built app must list the actions.

**To check**
- [ ] The three actions in the Shortcuts app, with Keel open and closed; Get Tasks into Complete Task.
- [ ] The widgets' page pickers still work.
- [ ] Siri, on an iPhone.
