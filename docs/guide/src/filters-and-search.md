# Filters, sorting and search

Keel has one query language for three things: saved filters in the sidebar, the filter on any list page, and Search. Learn it once and it works in all three.

## The filter language

A query is made of terms. Type them as you would in [Quick add](quick-add.md): dates, priorities and names read the same way. Capital letters don't matter.

### Words and quotes

| Query | Matches |
|---|---|
| `milk` | Tasks with "milk" in the title, description or labels |
| `buy milk` | Tasks containing both words, in any order |
| `"tomorrow"` | The word "tomorrow" as text, not as a date |
| `"a & b"` | The text "a & b", symbols included |

Words that aren't a term are searched as text. Quotes always mean text.

### Dates and times

Any date phrase quick add understands works here, and it matches repeating tasks on every day they repeat, not just their next date. See [Dates, deadlines and repeats](dates-and-repeats.md) for the phrases.

| Query | Matches |
|---|---|
| `today` | Tasks on today |
| `tomorrow` | Tasks on tomorrow |
| `next friday`, `nov 30`, `in 3 days` | Tasks on that day |
| `tomorrow at 5pm`, `5pm tomorrow` | Tasks on that day at that time |
| `5pm` | Tasks today at 5 PM |
| `next 7 days`, `7 days` | Tasks on any day from today through the next 7 days |
| `overdue` | Tasks whose next date is before today |
| `no date` | Tasks with no date |
| `due: +3 days` | Tasks on that day |
| `due before: next friday` | Tasks whose next date is before that day |
| `due after: 2026-10-31` | Tasks that fall after that day |

After `due:`, `due before:` and `due after:` you can write `today`, `tomorrow`, `yesterday`, a count of days such as `+3 days` or `-2 days`, a date such as `2026-10-31`, or any quick add date phrase.

### Deadlines

| Query | Matches |
|---|---|
| `{friday}` | Tasks with a deadline on that day |
| `deadline: tomorrow` | The same, written the long way |
| `deadline before: +7 days` | Tasks with a deadline before that day |
| `deadline after: today` | Tasks with a deadline after that day |
| `no deadline` | Tasks with no deadline |

### Repeats and streaks

| Query | Matches |
|---|---|
| `recurring` | Every repeating task |
| `every day`, `every 2 weeks` | Tasks that repeat that way |
| `streak` | Tasks that keep a [streak](streaks.md) |

An `every …` phrase Keel can't read stays text, so it never matches the wrong thing.

### Projects, sections, labels and priorities

| Query | Matches |
|---|---|
| `#Work` | Tasks in the Work project |
| `/Next Up` | Tasks in a section called Next Up |
| `@home` | Tasks with the home label |
| `no labels` | Tasks with no labels |
| `p1`, `p2`, `p3` | Tasks with that priority |
| `p4` | Tasks with no priority |
| `subtask` | Sub-tasks |
| `all` | Every task |

Names with spaces work as long as the project, section or label exists. `##Work` means the same as `#Work`.

### Combining terms

| Query | Matches |
|---|---|
| `today p1` | Both: words side by side must all match |
| `today & p1` | Both |
| `today \| overdue` | Either one |
| `!@home` | Tasks without the home label |
| `(today \| overdue) & #Work` | Parentheses group terms |
| `today, overdue` | Two separate lists: today's tasks, then overdue tasks |

`!` binds tightest, then `&`, then `|`. A comma splits the query into groups. A filter shows each group as its own list, headed by its query.

Filters show open tasks only.

## Saved filters

A saved filter is a query with a name, listed under **Filters** in the sidebar. Choose **Add filter** next to the Filters heading, give it a name and a query, and save. To change one, long-press it (or right-click on desktop) and choose **Edit**, or use the ••• on its page, where the title becomes the name field and the query appears under it.

As you type a query, Keel highlights each term it recognizes, so you can see how it reads:

- A project, section or label that doesn't exist is shown in red with a note such as "No project named “Wrok”." If there's a close match, a button offers the fix, such as **Use #Work**.
- If the query can't be read at all, the note says why, such as a missing closing parenthesis.
- Press Backspace just after a highlighted term to turn it back into plain text. `tomorrow` becomes `"tomorrow"`, a word to search for.

Keel checks the query when you save it.

## Filter and sort any list page

Today, Upcoming and every project, label and filter page have a **View options** button in the header. It holds **Filter**, **Sort** and **Show completed**. Each page remembers its own settings.

**Filter** narrows the page with a query in the language above. The panel shows how many tasks match as you type. From there you can also:

- choose one of **Your filters** to use its query,
- choose **Save as a filter** to keep the query as a new saved filter,
- choose **Clear** to remove the page's filter.

**Sort** has two parts:

- **Group under headings** puts the page's tasks under headings by one or more fields.
- **Then order tasks by** orders the tasks. The first field comes first, and later ones break its ties.

The fields are Project, Section, Label, Priority, Due date and Deadline. Each can run its usual way or reversed:

| Field | Usual | Reversed |
|---|---|---|
| Project | Sidebar order | Reversed |
| Section | Section order | Reversed |
| Label | Label order | Reversed |
| Priority | Highest first | Lowest first |
| Due date | Soonest first | Latest first |
| Deadline | Soonest first | Latest first |

Tasks without the field (no deadline, say) always come last.

While a page is filtered or sorted, the View options button is tinted and chips under the title say what's set. Tap the × on a chip to clear the filter or reset the sort.

## Search

On desktop, the field at the top of the sidebar is Search. Press `/` (when you're not typing in a field) or Ctrl+K / Cmd+K to jump to it. On iPhone, tap the field in the drawer to open the Search screen.

Search reads your query in the filter language, so `@home tomorrow` finds tomorrow's tasks with the home label. A query that doesn't read as a filter is searched as plain words. Commas work too: Search shows every task that matches any of the groups, in one list.

Results come with the tasks whose title holds every word first, then by date (tasks with no date last), then by priority. Completed tasks that match show under **Completed** when Show completed is on.

When you open Search from a project or label page, it searches only that project or label. A chip such as **#Home** or **@errand** shows this. Remove the chip to search everything.
