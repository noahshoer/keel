# Shortcuts and Siri

On iPhone, Keel has actions for Apple's Shortcuts app. Combine them with each other or with other apps' actions, or put one on the Action button. For Control Center, use Keel's own [controls](widget.md#controls). Keel doesn't have to be open.

| Action | What it does | Ask Siri |
|---|---|---|
| **Add Task** | Adds a task from one piece of text, read as [quick add](quick-add.md#from-shortcuts-and-siri), and from [fields](#adding-a-task) you fill in. | "Add a task in Keel" |
| **Get Tasks** | Gives you the tasks on a page, in the page's order. It uses Today unless you choose another page. | "What's due today in Keel" |
| **Complete Task** | Completes a task. Its sub-tasks, repeat and streak follow the same rules as in the app. | "Complete a task in Keel" |
| **Open Page** | Opens Keel on Today, Upcoming, the Inbox, or a project, label or filter. | "Open a page in Keel" |

## Adding a task

Add Task needs only its text, and "Call mom tomorrow 5pm p1 #Family" sets everything at once. To pick things instead, or have the shortcut ask each time, open the action's other fields:

| Field | What to give it |
|---|---|
| **Project** | One of your projects. Empty means the Inbox, or the project named in the text. |
| **Date** and **Time** | A time without a date is today's. |
| **Repeat** | Words, as in Keel's Repeat menu: "every weekday", "every 2 weeks". It starts from the date. |
| **Priority** | 1 to 4. |
| **Deadline** | A date. |
| **Labels** | One or more of your labels, added to any in the text. |
| **Description** | It follows any extra lines in the text. |

A field wins over the same thing in the text. If Keel can't read the repeat, or the project or label is gone, it says so and adds nothing.

To be asked each time, tap a field and choose **Ask Each Time**.

## Using a page's tasks

Get Tasks hands its tasks to the next action. Each one has a title, date, project and priority you can use, and it reads as its title. For example, a shortcut that runs every morning can get today's tasks and show them in a notification.

Get Tasks lists what the page lists: its saved filter and order apply, and sub-tasks are under their parents.

## Completing a task

In Complete Task you can choose one task ahead of time, have the shortcut ask each time, or use a task from Get Tasks.

A repeating task that's already done until its next date stays as it is, so running a shortcut twice doesn't complete the next one too. To undo, open Keel.

Siri can answer while your iPhone is locked. If you don't want that, turn off Siri when locked in the iPhone's Settings.
