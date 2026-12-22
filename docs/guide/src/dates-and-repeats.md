# Dates, deadlines and repeats

A task can have two kinds of date:

- A **due date** is when you plan to do it. It can have a time of day, and it can repeat. Due tasks show in Today and Upcoming.
- A **deadline** is when it must be done by. It's separate from the due date: a task can be due on Monday with a deadline on Friday.

You can type either one into a task's title (see [Quick add](quick-add.md)) or pick it from the Date and Deadline pills.

## Typing a date

| You type | The date |
|---|---|
| `today`, `tod` | Today |
| `tomorrow`, `tmr`, `tom`, `tmrw` | Tomorrow |
| `monday`, `mon`, `fri`, … | That day this week, or next week's if it's already past. Today's weekday means today. |
| `next monday`, `next fri` | That day next week |
| `next week` | Next Monday |
| `next month` | The 1st of next month |
| `weekend`, `this weekend` | This Saturday (today, if it's already the weekend) |
| `next weekend` | Saturday of next week |
| `in 3 days`, `in 2 weeks`, `in 1 month` | That far from today |
| `oct 25`, `25 oct`, `October 25th` | That day; next year's if it has already passed this year |
| `oct 25 2027` | That day in that year |
| `dec`, `dec 2028` | The 1st of that month |
| `dec first`, `december thirty-first` | Days can be spelled out after the month |
| `2026-12-31` | That exact date |

An `on` in front is fine: "Call Sam on friday". Since "may" is usually a verb, `may` on its own isn't read as a month; `may 5` is.

## Typing a time

| You type | The time |
|---|---|
| `5pm`, `5 pm`, `5p` | 17:00 |
| `9:30am`, `9:30a` | 9:30 |
| `17:00` | 17:00 (24-hour) |
| `noon` | 12:00 |
| `midnight`, `12am` | 0:00 |

An `at` in front is fine: "tomorrow at 9am". A time with no date puts the task on today.

## The date picker

Tap the Date pill (or a task's Date row) for the date picker. It starts with quick choices:

- **Today**, **Tomorrow**, **This weekend** (Saturday) and **Next week** (Monday), each with its day shown beside it.
- **Pick a date and time** opens a calendar, with wheels to jump to another month or year, a **Time** row and a **Repeat** row.
- **No date** clears the date. It isn't offered while the task repeats, since a repeat always needs a date.

On iPhone the calendar lowers the keyboard while it's open, and it comes back when the calendar closes.

## Deadlines

Type a deadline in braces, with any date phrase inside: `{oct 30}`, `{friday}`, `{next week}`. If what's in the braces isn't a date, like `{someday}`, it stays text.

The Deadline pill opens just the calendar. To clear a deadline, tap its day again.

## Repeats

Type a repeat into the title, or use the Repeat pill.

### Every day or week

| You type | Repeats |
|---|---|
| `every day`, `daily`, `everyday` | Every day |
| `every weekday`, `every workday`, `every week day`, `every work day` | Monday to Friday |
| `every weekend` | Saturday and Sunday |
| `every week`, `weekly` | Every week, on the weekday of the task's date |
| `every monday`, `every mon` | Every Monday |
| `every mon, wed and fri`, `every tue & thu`, `every mondays and fridays` | On each of those days |
| `every 3 days`, `every three days`, `every other day` | Every 3 days, every 2 days |
| `every 2 weeks`, `every other week`, `every second week`, `every fortnight`, `biweekly`, `fortnightly` | Every 2 weeks |
| `every 3 wks` | Every 3 weeks |
| `every 2 weeks on mon and thu`, `every other week on mon and thu` | Those days, every other week |
| `every other friday`, `every 3 tuesdays` | That day, every 2 or 3 weeks |

### Every month or year

| You type | Repeats |
|---|---|
| `every month`, `monthly` | Every month, on the day of the task's date |
| `every 15th`, `every 15th of the month`, `every month on the 15th` | On the 15th |
| `every first`, `every twenty-first` | On the 1st, the 21st |
| `every 2nd day of the month` | On the 2nd |
| `every last day`, `every last day of the month`, `every month on the last day` | On the last day of the month |
| `every first monday`, `every 3rd tuesday`, `every last fri` | On that weekday of the month (first to fourth, or last) |
| `every month on the 2nd monday` | The same, another way |
| `every 2nd week of the month` | The Monday of that week of the month |
| `every second week of the month on fri` | The Friday of that week |
| `every first workday`, `every last workday` | The first or last Monday-to-Friday day of the month |
| `every 3 months`, `every third month` | Every 3 months, on the day of the task's date |
| `every 3 months on the 1st`, `every other month on the 15th` | On that day, every 3 or 2 months |
| `every year`, `yearly`, `annually` | Every year, on the task's date |
| `every jan 5`, `every 5 january`, `every january 5th` | Every year on January 5 |
| `every march on the 3rd` | Every year on March 3 |
| `every january` | Every year on January 1 |
| `every 2 years` | Every 2 years |

A day that a month doesn't have falls on that month's last day: "every 31st" lands on April 30. A repeat on February 29 falls on February 28 in other years.

### Where a repeat starts

A repeat starts from the task's date. "Every week" with "friday" repeats on Fridays. With no date, it starts today, and the task is due on the first day the repeat lands on.

To start later, add `starting`, `from` or `beginning` and a date after the repeat:

> Water plants every 10 days starting nov 1

### When a repeat ends

Add `until` and a date, or `for` and a length, after the repeat:

| You type | Ends |
|---|---|
| `every day until nov 30` | After November 30 |
| `every day for 10 days` | After ten days, counting the first |
| `every mon for two weeks` | After two weeks |
| `every 15th for 3 months` | After three months |

You can combine them: "every 10 days starting nov 1 until dec 31". Without a repeat, "until" and "for" are ordinary words ("wait until friday" is due Friday, with "wait until" as its name).

### Repeats Keel doesn't read

If Keel can't read an `every …` phrase, the whole phrase stays in the task's name, so nothing in it is misread. "every 5th monday" is one example.

## Completing a repeating task

A repeating task doesn't leave the list when you complete it. Its date moves to the next day the repeat lands on, and its time stays the same.

- **On time:** completing it on a day it's due moves it to the next one.
- **Late:** completing an overdue task counts for today and moves it to the next date after today. Missed days aren't filled in.
- **Early:** completing it before its date, on a day it isn't due, counts for that upcoming date and moves past it.
- **The last one:** when the next date would fall after the repeat's end, completing it finishes the task like a one-off.

Streaks count these completions; see [Streaks](streaks.md). For what happens to sub-tasks, see [Completing a parent](tasks-projects-labels.md#completing-a-parent).

## The Repeat menu

The Repeat pill (and the date picker's **Repeat** row) offers:

- **No repeat**, **Every day**, **Every weekday (Mon – Fri)**, **Every week on** the task's weekday, and **Every month on the** task's day.
- The task's own repeat, when it's something else.
- A field where you can type any repeat from the tables above. You can leave off the word "every": "3 tuesdays" works. You can add a start, an end and a time too.

Under the field, a strip shows the next four days the repeat lands on, so you can check it reads the way you meant. Before there's a repeat it says "No repeat yet". The strip follows what you're typing while it reads as a repeat, and the task's current repeat otherwise.

The calendar button beside the strip swaps the field and choices for a scrolling calendar with each day the repeat lands on marked, from the task's date (or today) up to the repeat's end. **Back** returns to the field and choices as you left them.

On a task you already have, once it repeats, a **Track streak** switch sits under the strip. See [Streaks](streaks.md).

The date picker's calendar marks the repeat's days too.
