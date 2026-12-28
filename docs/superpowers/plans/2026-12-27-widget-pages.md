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
- iOS animates a widget's list from one timeline to the next only when it holds the same rows before and after; with a row more or less, the whole list fades. So the list always draws the 12 rows Keel hands over, those just completed included, at no height (`TasksEntry.done`), and a completion changes only heights. Keel leaves the pages as they were in `completed.json` for that (`Completed.swift`). Tasks completed within 10 seconds of each other are kept together, up to 8, for the same reason. Before that they were forgotten one by one, and a ticked row could drop below the next one.
- iOS moves to a timeline's next entry only on whole seconds. Leaving with the second entry took 1.7 s on average from tap to settled, whatever the wait asked for, and under 0.3 s iOS skipped the first entry and faded the list. Noah wanted it a third faster (Dec 27), so the row's exit is now in the toggle, which iOS plays at the tap (`SwitchOff`), and the redraw only closes the gap: 1.2 s on average with one Keel widget on the page, 1.3 s with two (iPhone 17 simulator, iOS 26.1). A shorter rise measured no faster, as iOS seems to ignore how long it's asked to take. Under Reduce Motion the row fades instead, but the rows below still slide; giving that list no animation, or leaving the completed rows out, changed nothing.
- In a toggle iOS ignores the delay of a `scaleEffect` on the row, and blurs the other titles; masks keep theirs. Two scales on one view play as one, so each step has a mask of its own. When another row is tapped within about half a second, the first only narrows.
- A row at no height still took the taps of the rows beside it, so its content has no height either and it doesn't take taps.
- `AccessoryWidgetBackground` inside a button takes the tap, so it sits behind the button.
- An already placed Today widget survives the update, and says "Open Keel to see your tasks" until Keel has run once.
- Spacing follows Apple's widget guidelines: 16 pt margins, and equal space between the circles. Four tasks under the name didn't fit with that, so Noah chose (Dec 27) the medium widget with the name and a large count on the left and four tasks on the right. The small one shows three.
