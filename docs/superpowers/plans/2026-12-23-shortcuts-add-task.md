# Add a task from Shortcuts and Siri

Issue #76, step 1. Noah chose shortcuts first, then the widget (#51).

**Decisions**
- The action runs in Keel's own process (iOS starts it in the background), so `keel.db` stays in the app's private folder and nothing new is needed from the Apple account.
- One text field, read as quick add. The first line is the title; later lines are the description.
- There's no screen to ask on, so a `#project` or `@label` that doesn't exist stays text. Text with only a date is refused, as in the add card.
- Siri and Shortcuts answer with a sentence: "Added Call mom to Family, due tomorrow 5 PM."

**Steps**
- [x] `keel-core`: `spoken` (what to add, what to say). `keel-service`: `add_from_text`.
- [x] `keel`: `shortcuts.rs`, two C functions. A call waits for `setup`, adds, re-plans reminders and sends `tasks-changed`.
- [x] Swift: `AddTaskIntent` and `KeelShortcuts` in the app target, with a bridging header.
- [x] UI: `outsideChanges.ts` reloads on the event and when the page is shown again.
- [x] CI: the built app must list the action.

**To check on an iPhone**
- [ ] "Add a task in Keel" to Siri, and the action in the Shortcuts app, with Keel open, in the background and closed. Note how long the closed case takes.
- [ ] The same with the phone locked.
- [ ] A task added with a time while Keel is closed gives its reminder.
- [ ] The task is in the list when Keel is opened.

**Next:** more actions (Today's tasks, complete a task, open a page), then the widget.
