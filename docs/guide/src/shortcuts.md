# Shortcuts and Siri

On iPhone, Keel has actions for Apple's Shortcuts app. Combine them with each other or with other apps' actions, or put one on the Action button. For Control Center, use Keel's own [controls](widget.md#controls). Keel doesn't have to be open.

| Action | What it does | Ask Siri |
|---|---|---|
| **Add Task** | Adds a task, and [asks for](#adding-a-task) its project, date and priority. The name is read as [quick add](quick-add.md#from-shortcuts-and-siri). | "Add a task in Keel" |
| **Get Tasks** | Gives you the tasks on a page, in the page's order. It uses Today unless you choose another page. | "What's due today in Keel" |
| **Complete Task** | Completes a task. Its sub-tasks, repeat and streak follow the same rules as in the app. | "Complete a task in Keel" |
| **Open Page** | Opens Keel on Today, Upcoming, the Inbox, or a project, label or filter. | "Open a page in Keel" |

## Adding a task

Add Task asks for what it needs: the task, then its project, date and priority. It works the same way through Siri and when you run the shortcut yourself.

It doesn't ask for what the task's name already says. "Call mom tomorrow 5pm p1 #Family" adds the task straight away, and "Call mom tomorrow" only asks for the project and priority.

You can answer the date in your own words: "tomorrow 5 PM", "January 9", "every weekday at 8 AM", or "no date". If Keel can't read it after three tries, it adds the task without a date and tells you.

If you're building a shortcut, you can set these yourself, and what you set isn't asked for:

| Field | What to give it |
|---|---|
| **Project** | One of your projects. |
| **Description** | It follows any extra lines in the task's name. |
| **Section** | A section of the project. It brings its project along. |
| **Date** and **Time** | A time without a date is today's. |
| **Repeat** | Words, as in Keel's Repeat menu: "every weekday", "every 2 weeks". It starts from the date. |
| **Priority** | Priority 1 to 3, or No priority. |
| **Deadline** | A date. |
| **Labels** | One or more of your labels, added to any in the name. |
| **Date in Words** | The date, time and repeat in one, such as "tomorrow 5pm" or "no date". The separate fields win over it. |
| **Ask for What's Missing** | Turn it off for a shortcut that has to run without you, such as an automation. A task without a project then goes to the Inbox. |

A field wins over the same thing in the name. If Keel can't use a field (a repeat it can't read, a project that's gone), it says so and adds nothing.

## Using a page's tasks

Get Tasks hands its tasks to the next action. Each one has a title, date, project and priority you can use, and it reads as its title. For example, a shortcut that runs every morning can get today's tasks and show them in a notification.

Get Tasks lists what the page lists: its saved filter and order apply, and sub-tasks are under their parents.

## Completing a task

In Complete Task you can choose one task ahead of time, have the shortcut ask each time, or use a task from Get Tasks.

A repeating task that's already done until its next date stays as it is, so running a shortcut twice doesn't complete the next one too. To undo, open Keel.

Siri can answer while your iPhone is locked. If you don't want that, turn off Siri when locked in the iPhone's Settings.
