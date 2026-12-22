# Changelog

All notable changes to Keel are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Keel has not had a tagged release yet, so everything so far is under **Unreleased**. Versions and dates are added when the first release is cut; none are invented here.

Entries are grouped as **Added**, **Changed**, **Deprecated**, **Removed**, **Fixed** and **Security**. A breaking change, or one that needs the user to do something, is prefixed with **Breaking:** and says what to do. See [CONTRIBUTING.md](CONTRIBUTING.md#changelog) for when to add an entry and how a release is finalized.

## [Unreleased]

### Added

- Tasks with projects, sections, sub-tasks, labels, priorities, due dates and times, and deadlines
- Recurrence, including intervals, yearly, last day or workday, and nth weekday
- Streaks on repeating tasks, including in sub-tasks; a parent can complete itself once its sub-tasks are done ("Done with sub-tasks")
- Natural-language quick add with live highlighting, sharing one phrase vocabulary with filters
- Filters with their own query language, and filter support in search
- Filter and sort on list pages, remembered per page
- Task view: a sheet on the phone and a side panel on wide windows, with in-place editing and sub-tasks
- Completed-task view and search
- Local notifications: a global reminder rule, per-task reminders, and a daily summary
- Todoist CSV import (Settings → Import)
- Dark mode, a responsive layout, and swipe gestures on the phone
- iOS support (iOS 26 and later), running in the simulator and on a device

### Changed

- The UI is React + TypeScript, replacing the earlier Dioxus UI
- Lists are cards: sub-tasks sit under their parent's "x of y" count by default, with a setting to show them in lists
- Lists close up smoothly when a task leaves them, whether it was completed, deleted or moved, and open for one that arrives

### Fixed

- Completing the last overdue task no longer makes the rest of the list jump, and completing the first search result no longer hides the others while it goes
- A parent already shown in one group is no longer repeated as a one-line head in another
- The keyboard opens tasks and sidebar pages on desktop: Tab reaches them and Enter or Space opens them, and screen readers announce them as buttons
- The sidebar search field shows when it has focus

[Unreleased]: https://github.com/noahshoer/keel/commits/main
