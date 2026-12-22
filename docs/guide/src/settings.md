# Settings

Open Settings with the gear in the sidebar, or at the top right of Browse on iPhone. On iPhone it fills the screen; swipe right or tap Back to close it. On desktop it opens as a dialog.

Every setting here belongs to the device you change it on. Your phone and your computer can be set up differently.

## Notifications

| Setting | What it does |
|---|---|
| **Task reminders** | Turns reminders on or off. Off until you turn it on; the first time, your device asks for permission |
| **Default reminder** | How long before a task's due time its reminder arrives |
| **Tasks without a time** | When a task with a date but no time reminds you on its day. Deadlines get a reminder at this time too |
| **Daily summary** | A morning notification counting the tasks due that day |

The note under the switch says how reminders reach this device: on iPhone they arrive even when Keel is closed; on desktop only while Keel is open. If the system has blocked Keel's notifications, a warning says so instead.

## Coming up

The reminders planned for the next two weeks, soonest first, and a **Test notification** button that sends one right away. See [Reminders](reminders.md) for all of this in detail.

## Appearance

| Setting | Choices |
|---|---|
| **Theme** | System, Light or Dark. System follows your device |
| **Completion mark** | What fills a task's circle when you complete it: Waterline (the default), Pine, or Pine + reflection |
| **Start week on** | Monday (the default), Sunday, Saturday, or Region, which uses your region's first day and names it |
| **Show sub-tasks in lists** | Off by default: a parent shows its sub-task count, such as "2 of 5". Turn it on to list sub-tasks under their parents everywhere |

## Import from Todoist

Keel can bring in projects you've exported from Todoist. In Todoist, open a project, then ⋯ → Manage data → Export as CSV. In Keel, choose **Choose CSV files** and pick one or more of those files.

Each file becomes a new project, named after the file. Its sections, tasks, sub-tasks, priorities, dates, repeats, deadlines and labels come with it. A task's comments are added to the end of its description. Keel shows one line per file with what it brought in, for example "Home: 24 tasks, 3 sections, 2 new labels".

Keel only takes a Todoist date or deadline it fully understands. Anything else, such as a repeat counted from the completion date (`every!`), goes into the task's description as text ("Todoist date: every! 3 weeks"), and the summary line counts these. A file that isn't a Todoist export creates nothing, and its line says why.

## Diagnostics

**Diagnostics logging** writes a log of what the app is doing, to help track down bugs. It's off by default.

The log stays on your device, in Keel's own app folder; nothing is sent anywhere. It never touches your tasks. Once it reaches about 2 MB, Keel starts a new one and keeps the previous one. On iPhone, switching logging on starts a fresh log.

Logging stays on until you switch it off. While it's off, nothing is written.
