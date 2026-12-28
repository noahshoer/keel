# Quick add

When you type a task's title, Keel reads it as you go. Words it recognizes are highlighted, and the matching pill below the title fills in. When you save, those words set the task's fields and drop out of its name.

> Water plants every 3 days at 8am p2 #Home @garden

saves a task named "Water plants" that repeats every three days at 8:00, with priority 2, in the Home project, labeled `garden`.

Quick add works in the add card, in **+ Add sub-task**, and in the title of the [task view](tasks-projects-labels.md#the-task-view).

## What you can type

| Type | To set | Examples |
|---|---|---|
| A date | The due date | `today`, `tomorrow`, `friday`, `next week`, `oct 25`, `in 3 days` |
| A time | The time of day | `5pm`, `at 9:30am`, `17:00`, `noon` |
| A repeat | How it repeats | `every day`, `every monday`, `every 2 weeks`, `every 15th` |
| `p1`, `p2`, `p3`, `p4` | Priority (`p4` is no priority) | `Pay rent p1` |
| `#` and a name | The project | `#Work`, `#Side Project` |
| `/` and a name | A section | `#Work /Next` |
| `@` and a name | A label | `@errands @home` |
| A date in braces | The deadline | `{oct 30}`, `{friday}` |
| `streak` beside a repeat | Track a streak | `Run every day streak` |

The full lists of date, time and repeat phrases are in [Dates, deadlines and repeats](dates-and-repeats.md).

Some things to know:

- Keel matches whole words, ignoring a comma or full stop at the end. "today's" stays text.
- Upper or lower case doesn't matter.
- The first date, the first time and the first repeat win. In "Call Sam today tomorrow", the date is today and "tomorrow" stays in the name.
- A time on its own puts the task on today.
- Reminders aren't typed in the title; use the Reminders pill (see [Reminders](reminders.md)).

## Projects, sections and labels

- `#Name` puts the task in that project. A project name can be several words (`#Side Project`).
- `/Name` puts the task in a section of the project named with `#`, or of the Inbox if there's no `#`. If no section has that name, it stays text.
- `@name` adds a label. You can add several. A label name is one word.
- Numbers alone aren't names: `#123` and `@1` stay text.

### Suggestions while you type

Type `#` or `@` and a list of matching projects or labels opens under the field. Names that start with what you typed come first, then names with a later word that does. Use the arrow keys or tap to choose one. **Enter** or **Tab** picks the highlighted row. When what you've typed is already a full name, no row is highlighted, so Enter still saves the task.

### New names

If you type `#name` or `@name` and no project or label has that name, Keel takes it as a new one and shows it in yellow. When you save, Keel asks first: "Create these with the task?" Each new name is listed with a tick. Untick any you don't want, and they stay as plain text in the title. **Back to editing** returns to the card.

## Streaks

Add `streak` right before or after the repeat to track a [streak](streaks.md) on the task. Add a number after it to set a goal:

| You type | What you get |
|---|---|
| `Run every day streak` | Repeats daily, with a streak |
| `Run streak every day` | The same |
| `Run every day 5pm streak` | Other phrases can sit in between |
| `Run every day streak 30` | A streak with a goal of 30 |
| `Keep my streak` | No repeat, so "streak" is just a word |

While you're adding a repeating task, a **Streak** pill appears too. Tapping it turns the streak on and opens its goal.

## From Shortcuts and Siri

On iPhone, say "Add a task in Keel" to Siri, or use the **Add Task** action in Apple's Shortcuts app, where you can combine it with other actions. Keel doesn't have to be open. The text is read the way the add card reads it, with these differences (Keel has [more actions](shortcuts.md) too):

- A `#name` or `@name` that doesn't exist stays in the title, since there's no card to ask on.
- If the text has several lines, the first is the title and the rest become the description.

## Turning a highlight back into text

Sometimes a word you meant literally gets highlighted, like "Friday" in "Read Friday Night Lights". With the cursor right at the end of the highlighted phrase, press **Backspace**: instead of deleting a letter, it turns the phrase back into plain text, and it stays text as you keep typing.

## Phrases that stay text

- An `every …` phrase Keel can't read stays text as a whole, so nothing in it is half-read. For example, "every 5th monday" isn't a repeat Keel knows, so the whole phrase stays in the name and "monday" doesn't become a due date.
- A task needs a name besides its phrases. If the title is only "tomorrow", it highlights, but Keel won't save until you type something else too.
