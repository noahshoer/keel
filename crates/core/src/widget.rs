//! What the Today widget shows. A widget can't run Keel's rules or open its
//! database, so Keel works out Today for the days ahead and leaves the result
//! for it; the widget then turns the page at midnight on its own.

use chrono::{Days, NaiveDate};
use serde::Serialize;

use crate::arrange::{ArrangeNames, PlacedArrangement, ViewPlace};
use crate::ids::Id;
use crate::model::{ymd, Task};
use crate::page::{self, PageInput, PageKind};
use crate::streak;
use crate::views;

/// How many days are worked out ahead, today included.
pub const DAYS: u64 = 7;

/// How many tasks a day lists at most (more than the largest widget fits).
pub const ROWS: usize = 12;

/// The days a widget can show, first to last.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetDays {
    /// One entry per day, from today.
    pub days: Vec<WidgetDay>,
}

/// The Today page on one day.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetDay {
    /// The day, `YYYY-MM-DD`.
    pub date: String,
    /// How many tasks the page has: the number beside Today in the sidebar.
    pub count: usize,
    /// The first [`ROWS`] of them, in the page's order.
    pub tasks: Vec<WidgetTask>,
}

/// One task in the widget.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetTask {
    /// The task's id.
    pub id: Id,
    /// Its title.
    pub title: String,
    /// Its priority as Keel numbers it: 1 is the highest, 4 is none.
    pub priority: u8,
    /// Whether its date has passed.
    pub overdue: bool,
    /// "5 PM" for a task with a time that day, "Yesterday" for an overdue one.
    pub when: Option<String>,
    /// Its project's name.
    pub project: Option<String>,
}

/// Today as it will read on each of the next [`DAYS`] days if nothing changes,
/// drawn as the page is, with its saved filter and order. Nothing is saved:
/// what a day would do to a task (a streak missed, a sub-task reopened)
/// happens to a copy.
pub fn days_ahead(
    all: &[Task],
    names: &ArrangeNames,
    arrangements: &[PlacedArrangement],
    today: NaiveDate,
) -> WidgetDays {
    WidgetDays {
        days: (0..DAYS)
            .filter_map(|n| today.checked_add_days(Days::new(n)))
            .map(|day| read_day(all, names, arrangements, day))
            .collect(),
    }
}

fn read_day(
    all: &[Task],
    names: &ArrangeNames,
    arrangements: &[PlacedArrangement],
    day: NaiveDate,
) -> WidgetDay {
    let all: Vec<Task> = all
        .iter()
        .filter(|t| !t.is_deleted)
        .cloned()
        .map(|mut t| {
            t.reopen_if_due(day);
            streak::recompute_miss(&mut t, day);
            t
        })
        .collect();
    let input = PageInput {
        kind: PageKind::Today,
        tasks: views::open_by_date(all.clone(), |d| d <= day),
        filter_groups: Vec::new(),
        arrangement: arrangements
            .iter()
            .find(|p| p.place == ViewPlace::Today)
            .map(|p| p.arrangement.clone()),
        show_subtasks: false,
    };
    let page = page::page_cards(input, &all, names, day);
    let heads: Vec<Task> = page
        .groups
        .into_iter()
        .flat_map(|g| g.cards)
        .map(|c| c.head.task)
        .collect();
    WidgetDay {
        date: ymd(day),
        count: heads.len(),
        tasks: heads
            .into_iter()
            .take(ROWS)
            .map(|t| row(t, names, day))
            .collect(),
    }
}

fn row(t: Task, names: &ArrangeNames, day: NaiveDate) -> WidgetTask {
    let due = views::due_date_of(&t);
    let overdue = due.is_some_and(|d| d < day);
    let when = match due {
        Some(d) if d < day => Some(views::due_label(d, day)),
        Some(d) if d == day => views::due_time(&t).map(views::time_label),
        _ => None,
    };
    WidgetTask {
        priority: 5 - t.priority.to_api(),
        overdue,
        when,
        project: names
            .projects
            .iter()
            .find(|p| p.id == t.project_id)
            .map(|p| p.name.clone()),
        id: t.id,
        title: t.content,
    }
}
