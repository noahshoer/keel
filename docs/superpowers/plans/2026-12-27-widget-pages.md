# Widgets: choose the page, complete tasks, add tasks

Issue #51, after the Today widget (`2026-12-24-today-widget.md`). Noah asked for a widget where you choose the project or filter it shows, circles that complete a task, and a widget for adding one.

**Decisions**
- One widget for every page, chosen in Edit Widget; it starts on Today. Keel prepares all pages, so a page just picked has its tasks at once.
- Circles run in Keel's own process, started in the background, so repeats, streaks, sub-tasks and reminders follow the app's rules. The widget sends the date it showed: a second tap, or an old widget, can't complete the next occurrence.
- iOS has no typing in widgets, so Add Task opens Keel with the add card and keyboard up. It adds to the Inbox unless another place is chosen.
- Tapping elsewhere opens the widget's page.
- Opening goes through an App Intent, not a URL: tao 0.37 doesn't pass on a URL that starts the app.

**Steps**
- [x] `keel-core`: `widget::pages_ahead`, `can_complete`; `filter::run` shared with the filter view. `keel-service`: `widget_pages`, `complete_from_widget`.
- [x] `keel`: `keel_complete_task`, `keel_open_page`, `take_open_request`. Changes in the app write the file off the command's thread.
- [x] UI: `openRequest.ts` opens the page, closes an open task or Settings, and opens the add card.
- [x] Swift: `TasksWidget`, `AddTaskWidget`, `WidgetActions.swift`.
- [ ] Try it in the simulator.

**To check on an iPhone**
- [ ] The widget already on the Home Screen still works after updating, on Today.
- [ ] Completing with Keel closed: how long until the task leaves the widget.
- [ ] Add Task raises the keyboard, with Keel closed and open.

## Found in the simulator (iOS 26.1 and 27.0)

- The circle is a `Toggle`, so it fills at the tap, before Keel has saved anything. In the iOS 27.0 and 27.1 simulators a tapped toggle only fades, and the widget keeps the old list until its Home Screen page is redrawn. Apple's Reminders widget does the same there, so it's the simulator: judge the motion on 26.1 or on a phone.
- `LiveActivityIntent` made iOS wait 3 seconds after a completion for a Live Activity that never came. `supportedModes` with `.foreground(.dynamic)` runs the action in Keel's process without that.
- A widget plays only SwiftUI's own transitions (any other becomes a fade), and only between two entries of one timeline that both hold the row; a row missing from a new timeline fades the whole list. So the new timeline starts with the completed row still there, and the next entry has it at no height (`TasksEntry.done`, `SwitchOff`). Keel leaves the pages as they were in `completed.json` for that (`Completed.swift`).
- iOS moves to the next entry on whole seconds, so the row stays filled for a varying time, up to a second longer than asked. Noah wanted completing a third faster (Dec 27): the wait asked for went from 0.5 to 0.15 s and the motion to two thirds of the app's. Two steps can't be two entries: the second came up to a second late.
- `AccessoryWidgetBackground` inside a button takes the tap, so it sits behind the button.
- An already placed Today widget survives the update, and says "Open Keel to see your tasks" until Keel has run once.
- Spacing follows Apple's widget guidelines: 16 pt margins, and equal space between the circles. Four tasks under the name didn't fit with that, so Noah chose (Dec 27) the medium widget with the name and a large count on the left and four tasks on the right. The small one shows three.
