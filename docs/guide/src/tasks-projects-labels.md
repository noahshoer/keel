# Tasks, projects and labels

## Tasks

A task has a name and, if you like, a description, a date (with a time and a repeat), a deadline, a priority, labels, reminders and a project. Only the name is required.

Every row shows the task's project, so you can tell where it lives even in Today or a label's list. A task's priority shows as the color of its circle.

### Priorities

There are four levels. Priority 1 is the most urgent; Priority 4 means no priority, and it's what a new task starts with. Type `p1`, `p2` or `p3` in the title (see [Quick add](quick-add.md)) or use the Priority pill.

## The task view

Tap a task to open its view. On iPhone it's a sheet from the bottom; in a desktop window at least 900 wide it's a panel on the right.

- **Title and description.** Tap either to edit it in place; Keel saves the change when you're done editing. The title reads [quick add](quick-add.md) phrases here too, so typing `tomorrow` or `#Work` into it sets those fields.
- **Formatting a description.** Select some text and choose Format, then Bold or Italic, from the iPhone's own menu (Ctrl+B and Ctrl+I, or Cmd, with a keyboard). Type `- ` at the start of a line for a bullet: Enter starts the next one, `- ` again nests it, and Enter in an empty one ends the list. Markdown works too: `**bold**` and `*italics*` turn into formatting as you type. For a link, type an address, or `[text](https://example.com)`; tap it in an open task to open it.
- **Field rows.** Each field the task has gets a row: Date (with its repeat), Reminders, Deadline, Priority, Project, Labels. Tap a row to change it. The pickers are the same ones as on the add card, and a change saves at once.
- **+ Field pills.** Fields the task doesn't have yet show as dotted pills, such as **+ Deadline** or **+ Labels**. Tap one to set it. **+ Repeat** appears while the task doesn't repeat, and **+ Streak** takes its place once it does, until the task keeps a [streak](streaks.md).
- **The ••• menu** has:
  - **Streak**, on a repeating task (see [Streaks](streaks.md)).
  - **Done with sub-tasks**, once the task has sub-tasks (see below).
  - **Make sub-task of…**
  - **Delete task**. Deleting a task also deletes its sub-tasks. An **Undo** button shows at the bottom for a few seconds, and brings back the task with its sub-tasks, streak and reminders.

On iPhone, swipe down on the sheet's header or tap outside it to close it.

## Sub-tasks

Any task can have sub-tasks, and sub-tasks can have their own.

- **Adding one.** In the task view, tap **+ Add sub-task** under the sub-task card. You can also long-press a task in a list and choose **Add sub-task**.
- **The sub-task card.** The task view lists the task's direct sub-tasks, each with its own streak if it has one. The head shows how many are done ("2 of 5"); tap **Show completed** to see the finished ones too.
- **Opening a sub-task.** Tap it to open its own view. **Back** returns to the parent. On iPhone you can also swipe in from the left edge to go back.

### Sub-tasks in lists

By default a list shows only the parent, with an "x of y" count of its sub-tasks. If a sub-task matches a list but its parent doesn't (say the sub-task is due today and the parent isn't), the parent still shows above it, so you know what it belongs to.

To see sub-tasks under their parents everywhere, turn on **Settings → Appearance → Show sub-tasks in lists**. This setting is per device.

### Completing a parent

Completing a task completes all its sub-tasks, repeating ones too.

When the parent repeats, completing it moves it to its next date. Its plain sub-tasks are checked off until that date comes, then they're open again. Each repeating sub-task that's due by then has one occurrence completed.

### Done with sub-tasks

Turn on **Done with sub-tasks** in a task's ••• menu, and the task completes itself once all its sub-tasks are done. This works up the tree: finishing the last sub-task can complete its parent, and that can complete the parent above it.

- A repeating parent waits for its date before it completes this way.
- A one-off parent waits while any of its repeating sub-tasks is still open.

If you reopen a sub-task, any parent above it that was completed **today** reopens too, whether or not it has Done with sub-tasks on. A parent completed on an earlier day stays done.

### Make sub-task of…

To move a task under another one, choose **Make sub-task of…** from the long-press menu or the task view's ••• menu. A searchable list of tasks opens. For a task that's already a sub-task, **No parent** at the top makes it a top-level task again.

The list leaves out completed tasks, the task itself, its own sub-tasks, and its current parent. The task (and everything under it) moves into the new parent's project and section.

## Projects and sections

Projects group related tasks. Add one with the **+** next to **My Projects** in the sidebar (on iPhone, in Browse). Tasks without a project live in the Inbox.

Inside a project you can split tasks into **sections**: tap **+ Add section** at the bottom of the project. To put a new task straight into a section, type `/` and the section's name in its title (see [Quick add](quick-add.md)), or choose it from the Project pill, which lists each project with its sections.

To move an existing task, long-press it and choose **Move to…**, or change its Project row in the task view.

## Labels

Labels cut across projects: `@errands` can be on tasks in any project, and each label has its own list.

- **A label name is one word**, with no spaces. Keel won't save a label name with a space in it.
- Add one with the **+** next to **Labels**, or just type `@name` in a task's title.
- **Colors.** Open the Labels pill on a task, then tap the color button beside a label to pick its color.

## Swiping a task

On a touch screen, swipe a task in a list sideways:

- **Right** completes it, the same as tapping its circle.
- **Left** opens the same date choices as the task's own page: Today, Tomorrow, This weekend, Next week, or any date and time. Close it without picking and nothing changes. After a change, an **Undo** button shows at the bottom for a few seconds.

The action shows behind the task and turns solid once you've swiped far enough. Let go before that and nothing happens.

A repeating task also has **Next occurrence**, which skips to the next day it repeats on. A new date moves only this occurrence. If the task has a streak going, Keel asks first, because moving it resets the streak.

On iPhone, a swipe that starts at the very edge of the screen, or anywhere that isn't a task, still goes back or opens Search. Without swiping, **Schedule…** is in the long-press menu below.

## Long-press and right-click menus

On iPhone, long-press a row; on desktop, right-click it.

**On a task:** Schedule…, Add sub-task, Streak (on a repeating task), Move to…, Make sub-task of…, and Delete.

**On a project, label, filter or section:** Edit and Delete. Delete asks first, in the same popup. The same Edit and Delete are in the ••• in a project, label or filter page's header, where Edit lets you rename the page in place.
