//! What the widgets show. A widget can't run Keel's rules or open its
//! database, so Keel works out every page for the days ahead and leaves the
//! result for it; the widget then turns the page at midnight on its own.

use std::collections::HashSet;

use chrono::{Days, NaiveDate};
use serde::{Deserialize, Serialize};

use crate::arrange::{ArrangeNames, PlacedArrangement, ViewPlace};
use crate::filter;
use crate::ids::Id;
use crate::model::{ymd, Filter, Task};
use crate::page::{self, PageInput, PageKind};
use crate::streak;
use crate::views;

/// How many days are worked out ahead, today included.
pub const DAYS: u64 = 7;

/// How many tasks a day lists at most (more than the largest widget fits).
pub const ROWS: usize = 12;

/// How many days Upcoming reaches, as on its page (`UPCOMING_DAYS` in `web/`).
const UPCOMING_DAYS: u64 = 14;

/// Every page a widget can show, in the order it offers them.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetPages {
    /// The pages.
    pub pages: Vec<WidgetPage>,
    /// What a circle fills with when its task is completed.
    pub mark: CompletionMark,
    /// The open tasks the Complete Task control offers, repeating ones first:
    /// a one-off is only good for one tap.
    pub tasks: Vec<ControlTask>,
}

/// A task as the Complete Task control shows it.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct ControlTask {
    /// The task's id.
    pub id: Id,
    /// Its title.
    pub title: String,
    /// Its project's name.
    pub project: Option<String>,
    /// For a repeating task that's done for now, the day (`YYYY-MM-DD`) it's
    /// due again; it shows as done until then.
    pub again: Option<String>,
}

/// The mark in a completed task's circle, chosen in Settings.
#[derive(Clone, Copy, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum CompletionMark {
    /// Keel's waterline.
    #[default]
    Wave,
    /// A pine.
    Pine,
    /// A pine over its reflection.
    Reflection,
}

/// Which list of the widget's page picker a page is in.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PageGroup {
    /// Today, Upcoming and the Inbox.
    Main,
    /// A project.
    Project,
    /// A label.
    Label,
    /// A saved filter.
    Filter,
}

/// One page on each of the next days.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetPage {
    /// Which page: [`ViewPlace::key`].
    pub id: String,
    /// Its name.
    pub name: String,
    /// Where the picker lists it.
    pub group: PageGroup,
    /// Whether it is the Inbox, where the Add Task widget adds unless told otherwise.
    pub inbox: bool,
    /// One entry per day, from today.
    pub days: Vec<WidgetDay>,
}

/// A page on one day.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetDay {
    /// The day, `YYYY-MM-DD`.
    pub date: String,
    /// How many tasks the page has.
    pub count: usize,
    /// The first [`ROWS`] of them, in the page's order.
    pub tasks: Vec<WidgetTask>,
}

/// One task in a widget.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct WidgetTask {
    /// The task's id.
    pub id: Id,
    /// Its title.
    pub title: String,
    /// Its priority as Keel numbers it: 1 is the highest, 4 is none.
    pub priority: u8,
    /// Its date as stored. Completing from the widget sends it back, so a
    /// second tap, or a widget drawn before a change, can't complete the next
    /// occurrence of a repeating task.
    pub due: Option<String>,
    /// Whether its date has passed.
    pub overdue: bool,
    /// "5 PM" for a task with a time that day, otherwise its date ("Yesterday");
    /// Today leaves out its own day.
    pub when: Option<String>,
    /// Its project's name, except on the project's own page.
    pub project: Option<String>,
}

/// A page a widget asks Keel to open.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct OpenRequest {
    /// Tells it from another for the same page, and says which one is done.
    pub id: u32,
    /// The page.
    pub place: ViewPlace,
    /// Whether to open the add card on it.
    pub add: bool,
}

/// Every page as it will read on each of the next [`DAYS`] days if nothing
/// changes, drawn as the app draws it, with its saved filter and order. Nothing
/// is saved: what a day would do to a task (a streak missed, a sub-task
/// reopened) happens to a copy.
pub fn pages_ahead(
    all: &[Task],
    names: &ArrangeNames,
    filters: &[Filter],
    arrangements: &[PlacedArrangement],
    today: NaiveDate,
) -> WidgetPages {
    let days: Vec<(NaiveDate, Vec<Task>)> = (0..DAYS)
        .filter_map(|n| today.checked_add_days(Days::new(n)))
        .map(|day| (day, tasks_on(all, day)))
        .collect();
    let page = |place: ViewPlace, name: &str, group: PageGroup, inbox: bool, source: Source| {
        let arrangement = arrangements.iter().find(|p| p.place == place);
        WidgetPage {
            id: place.key(),
            name: name.to_string(),
            group,
            inbox,
            days: days
                .iter()
                .map(|(day, all)| read_day(&source, all, names, arrangement, *day))
                .collect(),
        }
    };
    let project = |id: &Id| ViewPlace::Project { id: id.clone() };
    let mut pages = vec![
        page(
            ViewPlace::Today,
            "Today",
            PageGroup::Main,
            false,
            Source::Today,
        ),
        page(
            ViewPlace::Upcoming,
            "Upcoming",
            PageGroup::Main,
            false,
            Source::Upcoming,
        ),
    ];
    for p in names.projects.iter().filter(|p| p.is_inbox) {
        let source = Source::Project(&p.id);
        pages.push(page(project(&p.id), &p.name, PageGroup::Main, true, source));
    }
    for p in names.projects.iter().filter(|p| !p.is_inbox) {
        let source = Source::Project(&p.id);
        pages.push(page(
            project(&p.id),
            &p.name,
            PageGroup::Project,
            false,
            source,
        ));
    }
    for l in names.labels {
        let place = ViewPlace::Label { id: l.id.clone() };
        pages.push(page(
            place,
            &l.name,
            PageGroup::Label,
            false,
            Source::Label(&l.name),
        ));
    }
    for f in filters {
        let place = ViewPlace::Filter { id: f.id.clone() };
        pages.push(page(
            place,
            &f.name,
            PageGroup::Filter,
            false,
            Source::Filter(&f.query),
        ));
    }
    WidgetPages {
        pages,
        mark: CompletionMark::default(),
        tasks: control_tasks(all, names, today),
    }
}

fn control_tasks(all: &[Task], names: &ArrangeNames, today: NaiveDate) -> Vec<ControlTask> {
    let mut open = views::open_in_order(tasks_on(all, today));
    open.sort_by_key(|t| !views::repeats(t));
    open.into_iter()
        .map(|t| ControlTask {
            again: views::due_date_of(&t)
                .filter(|_| views::done_for_now(&t, today))
                .map(ymd),
            project: names
                .projects
                .iter()
                .find(|p| p.id == t.project_id)
                .map(|p| p.name.clone()),
            id: t.id,
            title: t.content,
        })
        .collect()
}

/// A page's name and all its tasks today, in the page's order: what the "Get
/// Tasks" shortcut hands on. `None` when the page is gone.
pub fn page_tasks(
    place: &ViewPlace,
    all: &[Task],
    names: &ArrangeNames,
    filters: &[Filter],
    arrangements: &[PlacedArrangement],
    today: NaiveDate,
) -> Option<(String, Vec<WidgetTask>)> {
    let (name, source) = match place {
        ViewPlace::Today => ("Today", Source::Today),
        ViewPlace::Upcoming => ("Upcoming", Source::Upcoming),
        ViewPlace::Project { id } => {
            let p = names.projects.iter().find(|p| &p.id == id)?;
            (p.name.as_str(), Source::Project(&p.id))
        }
        ViewPlace::Label { id } => {
            let l = names.labels.iter().find(|l| &l.id == id)?;
            (l.name.as_str(), Source::Label(&l.name))
        }
        ViewPlace::Filter { id } => {
            let f = filters.iter().find(|f| &f.id == id)?;
            (f.name.as_str(), Source::Filter(&f.query))
        }
    };
    let arrangement = arrangements.iter().find(|p| &p.place == place);
    let all = tasks_on(all, today);
    let heads = page_heads(&source, &all, names, arrangement, today);
    Some((name.to_string(), rows(heads, names, today)))
}

/// `tasks` as a shortcut gets them: away from any page, so each says its date
/// and project.
pub fn rows(tasks: Vec<Task>, names: &ArrangeNames, today: NaiveDate) -> Vec<WidgetTask> {
    tasks
        .into_iter()
        .map(|t| row(t, &Source::Upcoming, names, today))
        .collect()
}

/// Where a page's tasks come from.
enum Source<'a> {
    Today,
    Upcoming,
    Project(&'a Id),
    Label(&'a str),
    Filter(&'a str),
}

/// The tasks as they will be on `day`.
fn tasks_on(all: &[Task], day: NaiveDate) -> Vec<Task> {
    all.iter()
        .filter(|t| !t.is_deleted)
        .cloned()
        .map(|mut t| {
            t.reopen_if_due(day);
            streak::recompute_miss(&mut t, day);
            t
        })
        .collect()
}

fn read_day(
    source: &Source,
    all: &[Task],
    names: &ArrangeNames,
    arrangement: Option<&PlacedArrangement>,
    day: NaiveDate,
) -> WidgetDay {
    let heads = page_heads(source, all, names, arrangement, day);
    WidgetDay {
        date: ymd(day),
        count: heads.len(),
        tasks: heads
            .into_iter()
            .take(ROWS)
            .map(|t| row(t, source, names, day))
            .collect(),
    }
}

/// The tasks a page lists on `day`, in its order; sub-tasks are under theirs.
fn page_heads(
    source: &Source,
    all: &[Task],
    names: &ArrangeNames,
    arrangement: Option<&PlacedArrangement>,
    day: NaiveDate,
) -> Vec<Task> {
    let open = || all.iter().filter(|t| !t.checked);
    let mut filter_groups = Vec::new();
    let (kind, tasks) = match source {
        Source::Today => (
            PageKind::Today,
            views::open_by_date(all.to_vec(), |d| d <= day),
        ),
        Source::Upcoming => (
            PageKind::Upcoming,
            views::open_by_date(all.to_vec(), |d| d < day + Days::new(UPCOMING_DAYS)),
        ),
        Source::Project(id) => (
            PageKind::Project { id: (*id).clone() },
            open().filter(|t| &t.project_id == *id).cloned().collect(),
        ),
        Source::Label(name) => (
            PageKind::Label,
            open()
                .filter(|t| views::has_label(t, name))
                .cloned()
                .collect(),
        ),
        Source::Filter(query) => {
            let open = open().cloned().collect();
            // A filter that no longer reads (its project is gone) shows nothing.
            filter_groups = filter::run(query, open, names, day).unwrap_or_default();
            let tasks = filter_groups.iter().flat_map(|g| g.tasks.clone());
            (PageKind::Filter, tasks.collect())
        }
    };
    let input = PageInput {
        kind,
        tasks,
        filter_groups,
        arrangement: arrangement.map(|p| p.arrangement.clone()),
        show_subtasks: false,
    };
    // A task can be under several headings; the widget has none, so it's listed once.
    let mut seen = HashSet::new();
    page::draw(input, all, names, day, &|t| t)
        .groups
        .into_iter()
        .flat_map(|g| g.cards)
        .map(|c| c.head)
        .filter(|t| seen.insert(t.id.clone()))
        .collect()
}

fn row(t: Task, source: &Source, names: &ArrangeNames, day: NaiveDate) -> WidgetTask {
    let due = views::due_date_of(&t);
    let when = due.and_then(|d| match views::due_time(&t) {
        Some(time) if d == day => Some(views::time_label(time)),
        // A sub-task can bring a parent with a later date to Today; it says so there too.
        _ if d == day && matches!(source, Source::Today) => None,
        _ => Some(views::due_label(d, day)),
    });
    let project = match source {
        Source::Project(_) => None,
        _ => names.projects.iter().find(|p| p.id == t.project_id),
    };
    WidgetTask {
        priority: 5 - t.priority.to_api(),
        overdue: due.is_some_and(|d| d < day),
        when,
        project: project.map(|p| p.name.clone()),
        due: t.due.map(|d| d.date),
        id: t.id,
        title: t.content,
    }
}

/// Whether a widget may still complete `task`: it is open, and its date is the
/// one the widget showed.
pub fn can_complete(task: &Task, shown_due: Option<&str>) -> bool {
    !task.checked && !task.is_deleted && task.due.as_ref().map(|d| d.date.as_str()) == shown_due
}
