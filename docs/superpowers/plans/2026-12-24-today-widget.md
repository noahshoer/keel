# Today widget

Issue #51, after the Add Task shortcut (#76).

**Decisions**
- It shows the Today page: the same tasks, order, saved filter and count, overdue ones first. Sizes: small and medium on the Home Screen; round, wide and one-line on the Lock Screen. Tapping opens Keel.
- `keel.db` stays in the app's private folder. A widget is a separate process, and iOS kills an app that holds a lock on a shared database while suspended, so Keel leaves the widget a small JSON file in an App Group instead. A free Apple account can sign that.
- The file has 7 days, so the widget turns the page at midnight without Keel running. After a week without opening Keel it says "Open Keel to see your tasks".
- Looking ahead works on copies: the app's own Today view saves missed streaks, which must not happen for days that haven't come.
- Keel writes the file after every change, at launch and on coming to the front, and redraws the widget only when the file changed.

**Steps**
- [x] `keel-core`: `widget::days_ahead`. `keel-service`: `widget_days`.
- [x] `keel` and keel-ios: write the file, reload the widget.
- [x] `KeelWidget` target, App Group entitlement on both targets.
- [x] CI: the built app must hold the widget.
- [ ] Look at it in the simulator, light and dark.

**To check on an iPhone**
- [ ] It installs with the free account, and the widget shows the real tasks.
- [ ] Completing a task in Keel, and adding one through Shortcuts, changes the widget.
- [ ] The next morning it shows the new day before Keel is opened.

**Next:** ticking tasks off in the widget; more Shortcuts actions.
