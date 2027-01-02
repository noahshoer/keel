//! Pure date helpers shared by the service views and the UI (Todoist-style
//! due chips and grouping). `today` is always injected.

use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

use crate::arrange::{ArrangeNames, PlacedArrangement, ViewPlace};
use crate::calendar::{MONTHS_SHORT, WEEKDAYS_LONG};
use crate::ids::Id;
use crate::model::{contains_name, parse_ymd_prefix, ymd, Due, Label, Task};
use crate::page::{self, PageInput, PageKind};
use crate::streak;

/// Which colored due chip a date gets, relative to today.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum DueBucket {
    /// Before today.
    Overdue,
    /// Today.
    Today,
    /// Tomorrow.
    Tomorrow,
    /// 2–6 days ahead.
    ThisWeek,
    /// A week or more away.
    Later,
}

/// The bucket `due` falls in on `today`, which sets the due chip's color.
pub fn due_bucket(due: NaiveDate, today: NaiveDate) -> DueBucket {
    match (due - today).num_days() {
        n if n < 0 => DueBucket::Overdue,
        0 => DueBucket::Today,
        1 => DueBucket::Tomorrow,
        2..=6 => DueBucket::ThisWeek,
        _ => DueBucket::Later,
    }
}

/// "Moved from Wed 21 Oct" while `day` stands in for the occurrence `from`
/// (off the repeat's own days).
pub fn moved_text(
    from: NaiveDate,
    day: NaiveDate,
    rule: &crate::recurrence::Recurrence,
) -> Option<String> {
    (day != from && !rule.contains(day)).then(|| format!("Moved from {}", from.format("%a %-d %b")))
}

/// [`moved_text`] for a task's due: what a list row says about a moved occurrence.
pub fn moved_note(task: &Task) -> Option<String> {
    let due = task.due.as_ref()?;
    let parse = parse_ymd_prefix;
    moved_text(
        parse(due.moved_from.as_deref()?)?,
        parse(&due.date)?,
        due.recurrence.as_ref()?,
    )
}

/// Todoist-style chip text: Today / Tomorrow / Yesterday / weekday / "3 Nov"
/// (with the year when it differs from today's).
pub fn due_label(due: NaiveDate, today: NaiveDate) -> String {
    match (due - today).num_days() {
        0 => "Today".to_string(),
        1 => "Tomorrow".to_string(),
        -1 => "Yesterday".to_string(),
        2..=6 => WEEKDAYS_LONG[due.weekday().num_days_from_monday() as usize].to_string(),
        _ => {
            let month = MONTHS_SHORT[due.month0() as usize];
            if due.year() == today.year() {
                format!("{} {}", due.day(), month)
            } else {
                format!("{} {} {}", due.day(), month, due.year())
            }
        }
    }
}

/// Sub-task completion counts for one parent.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Progress {
    /// How many counted sub-tasks are done.
    pub done: usize,
    /// How many sub-tasks count.
    pub total: usize,
}

impl Progress {
    /// True when there is at least one counted sub-task and all are checked.
    pub fn all_done(&self) -> bool {
        self.total > 0 && self.done == self.total
    }

    /// Spelled-out count for the task view header: "2 of 5".
    pub fn long(&self) -> String {
        format!("{} of {}", self.done, self.total)
    }
}

/// `id` and its live ancestors, top-level first, so Back walks up to the
/// parent. The walk follows `parent_id` through live tasks in `all` and stops
/// at a missing or deleted parent, or at a cycle.
pub fn chain(id: &Id, all: &[Task]) -> Vec<Id> {
    let mut chain = vec![id.clone()];
    loop {
        let cur = chain.last().expect("chain starts non-empty");
        let parent = all
            .iter()
            .find(|t| &t.id == cur)
            .and_then(|t| t.parent_id.as_ref())
            .and_then(|p| all.iter().find(|t| !t.is_deleted && &t.id == p));
        match parent {
            Some(p) if !chain.contains(&p.id) => chain.push(p.id.clone()),
            _ => break,
        }
    }
    chain.reverse();
    chain
}

/// Whether a task repeats.
pub fn repeats(t: &Task) -> bool {
    t.due.as_ref().is_some_and(|d| d.is_recurring)
}

/// A repeating sub-task is done from its completion until its next date comes,
/// though it never stays checked. It's left out of lists, like a checked task.
fn repeating_done(t: &Task, today: NaiveDate) -> bool {
    t.parent_id.is_some()
        && repeats(t)
        && due_date_of(t).is_some_and(|d| d > today)
        && streak::undoable_completion(t, today).is_some()
}

/// Whether a task shows as completed (a repeating task counts as done until its next date).
pub fn is_done(t: &Task, today: NaiveDate) -> bool {
    t.checked || repeating_done(t, today)
}

/// Whether a task is done for now: checked, or a repeating task completed
/// for the occurrence before its next date (top-level too, unlike [`is_done`]).
pub fn done_for_now(t: &Task, today: NaiveDate) -> bool {
    t.checked
        || (repeats(t)
            && due_date_of(t).is_some_and(|d| d > today)
            && streak::undoable_completion(t, today).is_some())
}

/// Whether a task was done today: checked, or a repeating task whose saved
/// completion was made today (an earlier day's completion stands).
pub fn done_today(t: &Task, today: NaiveDate) -> bool {
    t.checked
        || (done_for_now(t, today)
            && streak::undoable_completion(t, today)
                .is_some_and(|u| u.completed_on.as_deref() == Some(ymd(today).as_str())))
}

/// Whether every sub-task its "x of y" counts is done (false with none).
pub fn all_done(parent: &Id, all: &[Task], today: NaiveDate) -> bool {
    progress(parent, all, today).is_some_and(|p| p.done == p.total)
}

/// Counts a task's direct, non-deleted sub-tasks. Repeating sub-tasks count
/// only under a repeating parent. `None` when nothing is counted.
pub fn progress(parent: &Id, all: &[Task], today: NaiveDate) -> Option<Progress> {
    let parent_repeats = all.iter().any(|t| &t.id == parent && repeats(t));
    let mut p = Progress { done: 0, total: 0 };
    for t in all
        .iter()
        .filter(|t| !t.is_deleted && t.parent_id.as_ref() == Some(parent))
    {
        if repeats(t) && !parent_repeats {
            continue;
        }
        p.total += 1;
        if is_done(t, today) {
            p.done += 1;
        }
    }
    (p.total > 0).then_some(p)
}

/// A priority level's name, 1 to 4 (4 is none): "Priority 1", "No priority".
pub fn priority_name(level: u8) -> String {
    match level {
        1..=3 => format!("Priority {level}"),
        _ => "No priority".into(),
    }
}

/// A task's direct, non-deleted sub-tasks ordered by `child_order`, then `added_at`.
pub fn children<'a>(parent: &Id, all: &'a [Task]) -> Vec<&'a Task> {
    let mut kids: Vec<&Task> = all
        .iter()
        .filter(|t| !t.is_deleted && t.parent_id.as_ref() == Some(parent))
        .collect();
    kids.sort_by(|a, b| {
        a.child_order
            .cmp(&b.child_order)
            .then(a.added_at.cmp(&b.added_at))
    });
    kids
}

/// One task in a card, with its sub-task counts.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CardRow {
    /// The task.
    pub task: Task,
    /// Its sub-task counts, when it has counted sub-tasks.
    pub progress: Option<Progress>,
}

/// One project's row count in the sidebar.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ProjectCount {
    /// The project.
    pub project_id: Id,
    /// Its count.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub count: usize,
}

/// The numbers beside the sidebar's rows: how many tasks each view lists.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SidebarCounts {
    /// Today's count.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub today: usize,
    /// Upcoming's count.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub upcoming: usize,
    /// The Inbox is a project, so it's here too. A project with none is absent.
    pub projects: Vec<ProjectCount>,
}

/// What [`sidebar_counts`] reads besides the tasks: the names a page's
/// filter and headings read, and every page's saved arrangement.
#[derive(Default)]
pub struct CountPages<'a> {
    /// The names pages read.
    pub names: ArrangeNames<'a>,
    /// Every page's saved arrangement.
    pub arrangements: &'a [PlacedArrangement],
}

/// The numbers beside the sidebar's rows: how many cards each page draws.
/// Each page is read as it is drawn ([`crate::page`]): its tasks (open ones
/// due by today; also the next `upcoming_days` days; a project's open tasks),
/// its saved arrangement, its groups and their cards. With `show_subtasks` on,
/// every listed task counts.
pub fn sidebar_counts(
    all: &[Task],
    pages: &CountPages,
    today: NaiveDate,
    upcoming_days: i64,
    show_subtasks: bool,
) -> SidebarCounts {
    let open: Vec<&Task> = all.iter().filter(|t| !t.is_deleted && !t.checked).collect();
    // Open tasks due before `limit`, in date order (date groups run by day).
    let due_before = |limit: NaiveDate| {
        let mut tasks: Vec<(NaiveDate, &Task)> = open
            .iter()
            .filter_map(|t| due_date_of(t).map(|d| (d, *t)))
            .filter(|(d, _)| *d < limit)
            .collect();
        tasks.sort_by_key(|(d, _)| *d);
        tasks.into_iter().map(|(_, t)| t.clone()).collect()
    };
    let count = |kind: PageKind, place: ViewPlace, tasks: Vec<Task>| -> usize {
        let arrangement = pages
            .arrangements
            .iter()
            .find(|p| p.place == place)
            .map(|p| p.arrangement.clone());
        let input = PageInput {
            kind,
            tasks,
            filter_groups: Vec::new(),
            arrangement,
            show_subtasks,
        };
        let page = page::draw(input, all, &pages.names, today, &|_| ());
        page.groups
            .iter()
            .map(|g| page::drawn(&g.cards, page.mode))
            .sum()
    };
    // Each project's open tasks, projects in first-seen order.
    let mut by_project: Vec<(&Id, Vec<Task>)> = Vec::new();
    for t in &open {
        match by_project.iter_mut().find(|(id, _)| *id == &t.project_id) {
            Some((_, tasks)) => tasks.push((*t).clone()),
            None => by_project.push((&t.project_id, vec![(*t).clone()])),
        }
    }
    let projects = by_project
        .into_iter()
        .map(|(id, tasks)| ProjectCount {
            project_id: id.clone(),
            count: count(
                PageKind::Project { id: id.clone() },
                ViewPlace::Project { id: id.clone() },
                tasks,
            ),
        })
        .filter(|c| c.count > 0)
        .collect();
    SidebarCounts {
        today: count(
            PageKind::Today,
            ViewPlace::Today,
            due_before(today + chrono::Duration::days(1)),
        ),
        upcoming: count(
            PageKind::Upcoming,
            ViewPlace::Upcoming,
            due_before(today + chrono::Duration::days(upcoming_days)),
        ),
        projects,
    }
}

/// A row of the labels picker.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct LabelChoice {
    /// The label.
    pub label: Label,
    /// Whether it is chosen.
    pub on: bool,
}

/// Whether `name` is among the chosen labels, matching as `label_groups` does.
pub fn label_chosen(selected: &[String], name: &str) -> bool {
    let name = name.trim();
    contains_name(selected, name)
}

/// The labels whose names contain `query` (any case), each marked if chosen.
pub fn label_choices(labels: &[Label], selected: &[String], query: &str) -> Vec<LabelChoice> {
    let query = query.trim().to_lowercase();
    labels
        .iter()
        .filter(|l| l.name.to_lowercase().contains(&query))
        .map(|l| LabelChoice {
            label: l.clone(),
            on: label_chosen(selected, &l.name),
        })
        .collect()
}

/// A task's labels of one color, for the row's one tag per color.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct LabelGroup {
    /// The color's name.
    pub color: String,
    /// The label names with this color.
    pub names: Vec<String>,
}

/// The color of a label with no record (deleted, or never created).
const DEFAULT_LABEL_COLOR: &str = "charcoal";

/// A task's labels grouped by color. Groups come in the order their first
/// label was added, and names keep their added order and the task's spelling.
pub fn label_groups(task_labels: &[String], labels: &[Label]) -> Vec<LabelGroup> {
    let mut groups: Vec<LabelGroup> = Vec::new();
    for name in task_labels {
        let color = labels
            .iter()
            .find(|l| !l.is_deleted && l.name.eq_ignore_ascii_case(name))
            .map_or(DEFAULT_LABEL_COLOR, |l| l.color.as_str());
        match groups.iter_mut().find(|g| g.color == color) {
            Some(group) => group.names.push(name.clone()),
            None => groups.push(LabelGroup {
                color: color.to_string(),
                names: vec![name.clone()],
            }),
        }
    }
    groups
}

/// A head task and the matched rows grouped under it. `head_matches == false`
/// means the head is context only (no circle; tapping it opens the head task).
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Card {
    /// The task the card is headed by.
    pub head: CardRow,
    /// Whether the head matches too, rather than only showing for context.
    pub head_matches: bool,
    /// The matched rows under the head.
    pub rows: Vec<CardRow>,
}

/// How [`cards`] groups a view's matches.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum CardMode {
    /// Only top-level matches, one card each. A task whose parent is in
    /// another project counts as top-level here.
    TopLevel,
    /// Every match, grouped under its top-level ancestor.
    Grouped,
    /// Like `Grouped` without the rows: one card per top-level ancestor, whose
    /// count stands for its sub-tasks.
    Heads,
}

/// The top-level ancestor of `task`. The walk stops at a parent that is
/// missing or deleted, and a `parent_id` cycle makes the task its own root.
pub fn root<'a>(task: &'a Task, all: &'a [Task]) -> &'a Task {
    root_where(task, all, |_| true)
}

/// [`root`], walking only through parents that pass `keep`.
fn root_where<'a>(task: &'a Task, all: &'a [Task], keep: impl Fn(&Task) -> bool) -> &'a Task {
    let mut cur = task;
    let mut seen = vec![&task.id];
    while let Some(pid) = cur.parent_id.as_ref() {
        let Some(parent) = all
            .iter()
            .find(|t| !t.is_deleted && &t.id == pid && keep(t))
        else {
            break;
        };
        if seen.contains(&&parent.id) {
            return task;
        }
        seen.push(&parent.id);
        cur = parent;
    }
    cur
}

/// Groups a view's matched tasks into cards (see `CardMode`). Cards keep the
/// order of their first matched member; rows keep the input order.
pub fn cards(matched: Vec<Task>, all: &[Task], mode: CardMode, today: NaiveDate) -> Vec<Card> {
    let row = |task: Task| {
        let progress = progress(&task.id, all, today);
        CardRow { task, progress }
    };
    card_shapes(matched, all, mode, false, today, row)
        .into_iter()
        .map(Card::from)
        .collect()
}

/// A card built from rows of any kind: [`cards`] makes `CardRow`s, and the
/// sidebar counts cards without working out each row's progress.
pub(crate) struct Shaped<R> {
    pub head: R,
    pub head_matches: bool,
    pub rows: Vec<R>,
}

impl From<Shaped<CardRow>> for Card {
    fn from(c: Shaped<CardRow>) -> Card {
        Card {
            head: c.head,
            head_matches: c.head_matches,
            rows: c.rows,
        }
    }
}

/// [`cards`]' grouping, with `row` making each row. `within_project` (a
/// project's page) stops every walk to a card's head at the project, as
/// `TopLevel` always does: a sub-task moved alone to this project heads its
/// own card here rather than sitting under a parent from another one.
pub(crate) fn card_shapes<R>(
    mut matched: Vec<Task>,
    all: &[Task],
    mode: CardMode,
    within_project: bool,
    today: NaiveDate,
    row: impl Fn(Task) -> R,
) -> Vec<Shaped<R>> {
    matched.retain(|t| !repeating_done(t, today));
    if mode == CardMode::TopLevel {
        // A sub-task moved alone to another project heads its own card there:
        // the walk goes only through tasks in the same project.
        let tops: Vec<Task> = matched
            .into_iter()
            .filter(|t| root_where(t, all, |p| p.project_id == t.project_id).id == t.id)
            .collect();
        return tops
            .into_iter()
            .map(|t| Shaped {
                head: row(t),
                head_matches: true,
                rows: Vec::new(),
            })
            .collect();
    }
    let mut out: Vec<(Id, Shaped<R>)> = Vec::new();
    for task in matched {
        let root_task = if within_project {
            root_where(&task, all, |p| p.project_id == task.project_id)
        } else {
            root(&task, all)
        };
        let root_id = root_task.id.clone();
        let is_root = root_id == task.id;
        let unmatched_head = (!is_root).then(|| root_task.clone());
        let idx = match out.iter().position(|(id, _)| *id == root_id) {
            Some(i) => i,
            None => {
                let head = unmatched_head.unwrap_or_else(|| task.clone());
                out.push((
                    root_id,
                    Shaped {
                        head: row(head),
                        head_matches: is_root,
                        rows: Vec::new(),
                    },
                ));
                out.len() - 1
            }
        };
        let card = &mut out[idx].1;
        if is_root {
            card.head = row(task);
            card.head_matches = true;
        } else {
            card.rows.push(row(task));
        }
    }
    out.into_iter()
        .map(|(_, mut c)| {
            if mode == CardMode::Heads {
                c.rows.clear();
            }
            c
        })
        .collect()
}

/// The time of day of a task's due, when it has one (`…THH:MM:SS`).
pub fn due_time(task: &Task) -> Option<chrono::NaiveTime> {
    task.due
        .as_ref()
        .and_then(|d| d.date.get(11..16))
        .and_then(|s| chrono::NaiveTime::parse_from_str(s, "%H:%M").ok())
}

/// 12-hour label: "5 PM", "5:30 PM", "12 AM".
pub fn time_label(t: chrono::NaiveTime) -> String {
    use chrono::Timelike;
    let (pm, h12) = t.hour12();
    let suffix = if pm { "PM" } else { "AM" };
    if t.minute() == 0 {
        format!("{h12} {suffix}")
    } else {
        format!("{h12}:{:02} {suffix}", t.minute())
    }
}

/// The calendar date of a task's due (`YYYY-MM-DD` or a datetime string).
pub fn due_date_of(task: &Task) -> Option<NaiveDate> {
    task.due.as_ref().and_then(|d| parse_ymd_prefix(&d.date))
}

/// Whether the task carries the label `name` (any case).
pub fn has_label(task: &Task, name: &str) -> bool {
    task.labels.iter().any(|l| l.eq_ignore_ascii_case(name))
}

/// The open tasks whose date `keep` accepts, by date and then priority (high
/// first): the order Today and Upcoming list them in.
pub fn open_by_date(tasks: Vec<Task>, keep: impl Fn(NaiveDate) -> bool) -> Vec<Task> {
    let mut dated: Vec<(NaiveDate, Task)> = tasks
        .into_iter()
        .filter(|t| !t.checked)
        .filter_map(|t| due_date_of(&t).map(|d| (d, t)))
        .filter(|(d, _)| keep(*d))
        .collect();
    dated.sort_by(|(da, a), (db, b)| {
        da.cmp(db)
            .then(b.priority.to_api().cmp(&a.priority.to_api()))
            .then(a.child_order.cmp(&b.child_order))
    });
    dated.into_iter().map(|(_, t)| t).collect()
}

/// The open tasks, by date ([`open_by_date`]) and then the undated ones in the
/// order they come.
pub fn open_in_order(all: Vec<Task>) -> Vec<Task> {
    let (dated, undated): (Vec<Task>, Vec<Task>) = all
        .into_iter()
        .filter(|t| !t.checked)
        .partition(|t| due_date_of(t).is_some());
    let mut open = open_by_date(dated, |_| true);
    open.extend(undated);
    open
}

/// Whether the task has an occurrence `d` with `from <= d < to`. Its next date
/// always counts (even when moved off the rule); a repeating task then also
/// occurs on every later date the rule contains, up to its end (inclusive).
/// An undated task has none.
pub fn occurs_in(task: &Task, from: NaiveDate, to: NaiveDate) -> bool {
    let Some(first) = due_date_of(task) else {
        return false;
    };
    if first >= from {
        return first < to;
    }
    let due = task.due.as_ref();
    let Some(rule) = due.and_then(|d| d.recurrence.as_ref()) else {
        return false;
    };
    let until = due.and_then(Due::until_date);
    // The first date the rule contains on or after `from` (every later
    // occurrence is a date the rule contains), without walking up to it.
    let day = rule.next_after(from - chrono::Duration::days(1));
    day < to && until.is_none_or(|u| day <= u)
}

/// Whether the task has an occurrence on `day`.
pub fn occurs_on(task: &Task, day: NaiveDate) -> bool {
    occurs_in(task, day, day + chrono::Duration::days(1))
}

/// Whether the task has any occurrence after `day`.
pub fn occurs_after(task: &Task, day: NaiveDate) -> bool {
    let Some(first) = due_date_of(task) else {
        return false;
    };
    if first > day {
        return true;
    }
    let Some(due) = task.due.as_ref() else {
        return false;
    };
    let Some(rule) = due.recurrence.as_ref() else {
        return false;
    };
    let next = rule.next_after(day.max(first));
    match due.until_date() {
        Some(u) => next <= u,
        None => true,
    }
}

/// A titled run of tasks in the dated views (Today, Upcoming).
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct DateGroup {
    /// "Overdue", "Today" or a short date; `None` for Today's single group.
    pub title: Option<String>,
    /// The grey text after the title ("30 Oct · Friday", "Tomorrow · Saturday").
    pub muted: String,
    /// The tasks in the group.
    pub tasks: Vec<Task>,
}

/// Which dated view [`date_groups`] splits for.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum DateGroupMode {
    /// Overdue, then today (titled only when there is something overdue).
    Today,
    /// Overdue, then one group per day.
    Upcoming,
}

/// "30 Oct".
pub(crate) fn short_date(d: NaiveDate) -> String {
    format!("{} {}", d.day(), MONTHS_SHORT[d.month0() as usize])
}

pub(crate) fn weekday_long(d: NaiveDate) -> &'static str {
    WEEKDAYS_LONG[d.weekday().num_days_from_monday() as usize]
}

/// The Today view's subtitle: "Friday 30 Oct".
pub fn day_subtitle(today: NaiveDate) -> String {
    format!("{} {}", weekday_long(today), short_date(today))
}

/// Splits Today / Upcoming into Todoist-style date groups, keeping the
/// tasks' order within each. Tasks without a date are left out of
/// Upcoming's day groups.
pub fn date_groups(mode: DateGroupMode, tasks: Vec<Task>, today: NaiveDate) -> Vec<DateGroup> {
    let (overdue, rest): (Vec<Task>, Vec<Task>) = tasks
        .into_iter()
        .filter(|t| !repeating_done(t, today))
        .partition(|t| due_date_of(t).is_some_and(|d| d < today));
    let mut out = Vec::new();
    let split = !overdue.is_empty();
    if split {
        out.push(DateGroup {
            title: Some("Overdue".into()),
            muted: String::new(),
            tasks: overdue,
        });
    }
    match mode {
        DateGroupMode::Today => {
            if !rest.is_empty() {
                out.push(DateGroup {
                    title: split.then(|| "Today".to_string()),
                    muted: if split {
                        format!("{} · {}", short_date(today), weekday_long(today))
                    } else {
                        String::new()
                    },
                    tasks: rest,
                });
            }
        }
        DateGroupMode::Upcoming => {
            let mut days: Vec<(NaiveDate, Vec<Task>)> = Vec::new();
            for t in rest {
                let Some(d) = due_date_of(&t) else { continue };
                match days.last_mut() {
                    Some((last, group)) if *last == d => group.push(t),
                    _ => days.push((d, vec![t])),
                }
            }
            out.extend(days.into_iter().map(|(d, tasks)| {
                let rel = match (d - today).num_days() {
                    0 => "Today · ",
                    1 => "Tomorrow · ",
                    _ => "",
                };
                DateGroup {
                    title: Some(short_date(d)),
                    muted: format!("{rel}{}", weekday_long(d)),
                    tasks,
                }
            }));
        }
    }
    out
}

/// The Upcoming view's tasks: what's overdue (from the Today query, which
/// has it) on top, then the upcoming window.
pub fn upcoming_tasks(today_tasks: Vec<Task>, window: Vec<Task>, today: NaiveDate) -> Vec<Task> {
    let mut out: Vec<Task> = today_tasks
        .into_iter()
        .filter(|t| due_date_of(t).is_some_and(|d| d < today))
        .collect();
    out.extend(window);
    out
}

/// What a day's completed list shows (Today's "Show completed", issue #44):
/// what was completed on `day`, whatever its due date, newest first. A
/// checked task counts once, by `completed_at`; a repeating task once per
/// completion that day (from [`Task::day_completions`]), each copy carrying
/// that completion's time as `completed_at`. `local_day` turns a completion
/// time into the person's calendar day.
pub fn completed_on(
    tasks: &[Task],
    day: NaiveDate,
    local_day: impl Fn(&DateTime<Utc>) -> NaiveDate,
) -> Vec<Task> {
    let on = ymd(day);
    let mut out = Vec::new();
    for t in tasks.iter().filter(|t| !t.is_deleted) {
        if t.checked && t.completed_at.as_ref().is_some_and(|c| local_day(c) == day) {
            out.push(t.clone());
        }
        if let Some(d) = t.day_completions.as_ref().filter(|d| d.on == on) {
            for at in &d.at {
                let mut copy = t.clone();
                copy.completed_at = Some(*at);
                out.push(copy);
            }
        }
    }
    out.sort_by_key(|t| std::cmp::Reverse(t.completed_at));
    out
}

/// Whether a task completed on `completed` (the person's calendar day) is
/// inside a project page's completed list on `today` (issue #47): the list
/// holds what was completed in the last week: today and the six days before
/// it, seven calendar days in all. A completion dated after today (a clock
/// that was wrong) is out.
pub fn in_completed_week(completed: NaiveDate, today: NaiveDate) -> bool {
    let first = today - chrono::Duration::days(6);
    completed >= first && completed <= today
}

/// How far back a page's completed list reaches (issue #53), picked from the
/// menu on its Completed heading. A page opens on [`CompletedRange::Week`].
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum CompletedRange {
    /// Today and the six days before ([`in_completed_week`]).
    #[default]
    Week,
    /// Today back to the same day a month ago, that day left out
    /// (19 Dec reaches back to 20 Nov).
    Month,
    /// The same for three months (19 Dec reaches back to 20 Sep).
    ThreeMonths,
    /// Every completion.
    All,
}

impl CompletedRange {
    /// Every range, shortest first: the order the menu lists them in.
    pub const ALL: [CompletedRange; 4] = [
        CompletedRange::Week,
        CompletedRange::Month,
        CompletedRange::ThreeMonths,
        CompletedRange::All,
    ];

    /// Whether a task completed on `completed` (the person's calendar day)
    /// is inside this range on `today`. A completion dated after today (a
    /// clock that was wrong) is in only for [`CompletedRange::All`].
    pub fn contains(self, completed: NaiveDate, today: NaiveDate) -> bool {
        let months = match self {
            CompletedRange::Week => return in_completed_week(completed, today),
            CompletedRange::All => return true,
            CompletedRange::Month => 1,
            CompletedRange::ThreeMonths => 3,
        };
        // A month back from 31 March is the last day of February.
        let before = today
            .checked_sub_months(chrono::Months::new(months))
            .unwrap_or(NaiveDate::MIN);
        completed > before && completed <= today
    }
}

/// The ranges a page's menu offers, given the days its tasks were completed
/// on (issue #53): the week always, then each longer range only when it
/// shows more than the one listed before it. Just the week means there is
/// nothing older, and the page shows no menu.
pub fn completed_ranges(completed: &[NaiveDate], today: NaiveDate) -> Vec<CompletedRange> {
    let count = |r: CompletedRange| completed.iter().filter(|d| r.contains(**d, today)).count();
    let mut out = vec![CompletedRange::Week];
    let mut shown = count(CompletedRange::Week);
    for r in &CompletedRange::ALL[1..] {
        let n = count(*r);
        if n > shown {
            out.push(*r);
            shown = n;
        }
    }
    out
}

/// A page's completed list for one [`CompletedRange`] (issue #53): its tasks,
/// newest first, and the ranges its menu offers ([`completed_ranges`]).
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CompletedList {
    /// The tasks completed inside the range, newest first.
    pub tasks: Vec<Task>,
    /// The ranges the menu offers; just the week hides it.
    pub ranges: Vec<CompletedRange>,
}

/// A deadline chip turns urgent on the day itself and after.
pub fn deadline_urgent(deadline: NaiveDate, today: NaiveDate) -> bool {
    deadline <= today
}

#[cfg(test)]
mod tests {
    use super::{due_bucket, due_date_of, due_label, DueBucket};
    use crate::ids::Id;
    use crate::model::{Due, Task};
    use chrono::NaiveDate;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    #[test]
    fn buckets_around_today() {
        let today = d(2026, 10, 19); // Monday
        assert_eq!(due_bucket(d(2026, 10, 18), today), DueBucket::Overdue);
        assert_eq!(due_bucket(today, today), DueBucket::Today);
        assert_eq!(due_bucket(d(2026, 10, 20), today), DueBucket::Tomorrow);
        assert_eq!(due_bucket(d(2026, 10, 21), today), DueBucket::ThisWeek);
        assert_eq!(due_bucket(d(2026, 10, 25), today), DueBucket::ThisWeek);
        assert_eq!(due_bucket(d(2026, 10, 26), today), DueBucket::Later);
    }

    #[test]
    fn buckets_cross_year_boundary() {
        assert_eq!(
            due_bucket(d(2027, 1, 1), d(2026, 12, 31)),
            DueBucket::Tomorrow
        );
        assert_eq!(
            due_bucket(d(2026, 12, 31), d(2027, 1, 1)),
            DueBucket::Overdue
        );
    }

    #[test]
    fn labels() {
        let today = d(2026, 10, 19);
        assert_eq!(due_label(today, today), "Today");
        assert_eq!(due_label(d(2026, 10, 20), today), "Tomorrow");
        assert_eq!(due_label(d(2026, 10, 18), today), "Yesterday");
        assert_eq!(due_label(d(2026, 10, 23), today), "Friday");
        assert_eq!(due_label(d(2026, 11, 3), today), "3 Nov");
        assert_eq!(due_label(d(2026, 9, 1), today), "1 Sep");
        assert_eq!(due_label(d(2027, 3, 4), today), "4 Mar 2027");
    }

    #[test]
    fn due_date_of_reads_date_and_datetime() {
        let mut t = Task::new("x", Id::new());
        assert_eq!(due_date_of(&t), None);
        t.due = Some(Due::new("2026-10-19T09:30:00", "today at 9:30"));
        assert_eq!(due_date_of(&t), Some(d(2026, 10, 19)));
    }
}

#[cfg(test)]
mod time_tests {
    use super::{due_time, time_label};
    use crate::ids::Id;
    use crate::model::{Due, Task};
    use chrono::NaiveTime;

    fn t(h: u32, m: u32) -> NaiveTime {
        NaiveTime::from_hms_opt(h, m, 0).unwrap()
    }

    #[test]
    fn labels_12_hour() {
        assert_eq!(time_label(t(17, 0)), "5 PM");
        assert_eq!(time_label(t(17, 30)), "5:30 PM");
        assert_eq!(time_label(t(0, 0)), "12 AM");
        assert_eq!(time_label(t(12, 0)), "12 PM");
        assert_eq!(time_label(t(9, 5)), "9:05 AM");
    }

    #[test]
    fn reads_time_from_due() {
        let mut task = Task::new("x", Id::from("P"));
        assert_eq!(due_time(&task), None);
        let due = |date: &str| Due::new(date, "");
        task.due = Some(due("2026-10-19"));
        assert_eq!(due_time(&task), None, "date-only due has no time");
        task.due = Some(due("2026-10-19T17:30:00"));
        assert_eq!(due_time(&task), Some(t(17, 30)));
    }
}

#[cfg(test)]
mod sidebar_count_mode_tests {
    use super::sidebar_counts;
    use super::CountPages;
    use crate::ids::Id;
    use crate::model::{Due, Task};
    use chrono::NaiveDate;

    fn task(name: &str, parent: Option<&Task>, date: Option<&str>) -> Task {
        let mut t = Task::new(name, Id::from("P"));
        t.parent_id = parent.map(|p| p.id.clone());
        t.due = date.map(|d| Due::new(d, d));
        t
    }

    fn fixture() -> Vec<Task> {
        let parent = task("parent", None, Some("2026-11-03"));
        let child = task("child", Some(&parent), Some("2026-11-03"));
        let other = task("other", Some(&parent), None);
        let lone_parent = task("undated", None, None);
        let lone_child = task("due", Some(&lone_parent), Some("2026-11-03"));
        vec![parent, child, other, lone_parent, lone_child]
    }

    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 11, 3).unwrap()
    }

    #[test]
    fn hidden_subtasks_count_the_rows_a_view_shows() {
        let c = sidebar_counts(&fixture(), &CountPages::default(), today(), 14, false);
        assert_eq!(c.today, 2);
        assert_eq!(c.upcoming, 2);
        assert_eq!(c.projects[0].count, 2);
    }

    #[test]
    fn shown_subtasks_all_count() {
        let c = sidebar_counts(&fixture(), &CountPages::default(), today(), 14, true);
        assert_eq!(c.today, 3);
        assert_eq!(c.upcoming, 3);
        assert_eq!(c.projects[0].count, 5);
    }
}

#[cfg(test)]
mod progress_tests {
    use super::{children, progress, Progress};
    use crate::ids::Id;
    use crate::model::{Due, Task};

    fn t(name: &str, parent: Option<&Task>, checked: bool, recurring: bool) -> Task {
        let mut task = Task::new(name, Id::from("P"));
        task.parent_id = parent.map(|p| p.id.clone());
        task.checked = checked;
        if recurring {
            task.due = Some(Due {
                is_recurring: true,
                ..Due::new("2026-10-23", "every day")
            });
        }
        task
    }

    #[test]
    fn progress_none_without_children() {
        let p = t("p", None, false, false);
        assert_eq!(progress(&p.id, std::slice::from_ref(&p), some_day()), None);
    }

    #[test]
    fn progress_counts_direct_children_only() {
        let p = t("p", None, false, false);
        let a = t("a", Some(&p), true, false);
        let b = t("b", Some(&p), false, false);
        let c = t("c", Some(&p), false, false);
        let a1 = t("a1", Some(&a), false, false);
        let a2 = t("a2", Some(&a), false, false);
        let all = vec![p.clone(), a.clone(), b, c, a1, a2];
        assert_eq!(
            progress(&p.id, &all, some_day()),
            Some(Progress { done: 1, total: 3 })
        );
        assert_eq!(
            progress(&a.id, &all, some_day()),
            Some(Progress { done: 0, total: 2 })
        );
    }

    #[test]
    fn progress_skips_repeating_children() {
        let p = t("p", None, false, false);
        let a = t("a", Some(&p), true, false);
        let h = t("h", Some(&p), false, true);
        let pr = progress(&p.id, &[p.clone(), a, h], some_day()).unwrap();
        assert_eq!(pr, Progress { done: 1, total: 1 });
        assert!(pr.all_done());
    }

    #[test]
    fn progress_none_when_only_repeating_children() {
        let p = t("p", None, false, false);
        let h = t("h", Some(&p), false, true);
        assert_eq!(progress(&p.id, &[p.clone(), h], some_day()), None);
    }

    fn some_day() -> chrono::NaiveDate {
        chrono::NaiveDate::from_ymd_opt(2026, 11, 3).unwrap()
    }

    fn dated(mut task: Task, date: &str) -> Task {
        task.due = Some(Due {
            is_recurring: true,
            ..Due::new(date, "every day")
        });
        task
    }

    fn completed(mut task: Task) -> Task {
        task.last_completion = Some(crate::model::LastCompletion {
            moved_to: task.due.as_ref().unwrap().date.clone(),
            date: "2026-11-03".into(),
            streak_current: 0,
            streak_best: 0,
            streak_last_period: None,
            moved_from: None,
            completed_on: None,
        });
        task
    }

    #[test]
    fn a_repeating_sub_task_counts_as_done_until_its_next_date() {
        let p = dated(t("p", None, false, false), "2026-11-04");
        let open = dated(t("open", Some(&p), false, false), "2026-11-03");
        let done = completed(dated(t("done", Some(&p), false, false), "2026-11-04"));
        let not_due_yet = dated(t("later", Some(&p), false, false), "2026-11-09");
        let plain = t("plain", Some(&p), false, false);
        let all = [p.clone(), open, done, not_due_yet, plain];
        assert_eq!(
            progress(&p.id, &all, some_day()),
            Some(Progress { done: 1, total: 4 })
        );
        let next_day = some_day().succ_opt().unwrap();
        assert_eq!(
            progress(&p.id, &all, next_day),
            Some(Progress { done: 0, total: 4 })
        );
    }

    #[test]
    fn a_repeating_top_level_task_is_never_done() {
        let task = completed(dated(t("p", None, false, false), "2026-11-04"));
        assert!(!super::is_done(&task, some_day()));
    }

    #[test]
    fn progress_skips_deleted_children() {
        let p = t("p", None, false, false);
        let a = t("a", Some(&p), false, false);
        let mut d = t("d", Some(&p), true, false);
        d.is_deleted = true;
        assert_eq!(
            progress(&p.id, &[p.clone(), a, d], some_day()),
            Some(Progress { done: 0, total: 1 })
        );
    }

    #[test]
    fn all_done_needs_every_child() {
        assert!(Progress { done: 5, total: 5 }.all_done());
        assert!(!Progress { done: 4, total: 5 }.all_done());
        assert!(!Progress { done: 0, total: 0 }.all_done());
    }

    #[test]
    fn progress_text() {
        assert_eq!(Progress { done: 5, total: 5 }.long(), "5 of 5");
    }

    #[test]
    fn children_in_child_order() {
        let p = t("p", None, false, false);
        let mut a = t("a", Some(&p), false, false);
        let mut b = t("b", Some(&p), false, false);
        let mut c = t("c", Some(&p), false, false);
        let mut d = t("d", Some(&p), false, false);
        a.child_order = 2;
        b.child_order = 0;
        c.child_order = 1;
        d.child_order = 3;
        d.is_deleted = true;
        let all = vec![p.clone(), a, b, c, d];
        let names: Vec<&str> = children(&p.id, &all)
            .iter()
            .map(|t| t.content.as_str())
            .collect();
        assert_eq!(names, vec!["b", "c", "a"]);
    }
}

#[cfg(test)]
mod card_tests {
    use super::{cards, progress, root, Card, CardMode, Progress};
    fn some_day() -> chrono::NaiveDate {
        chrono::NaiveDate::from_ymd_opt(2026, 11, 3).unwrap()
    }
    use crate::ids::Id;
    use crate::model::{Due, Priority, Task};

    struct Fx {
        pack: Task,
        chargers: Task,
        passport: Task,
        clothes: Task,
        call: Task,
    }

    fn task(name: &str, parent: Option<&Task>) -> Task {
        let mut t = Task::new(name, Id::from("P"));
        t.parent_id = parent.map(|p| p.id.clone());
        t
    }

    fn fx() -> Fx {
        let mut pack = task("Pack", None);
        pack.priority = Priority::P2;
        Fx {
            chargers: task("Chargers", Some(&pack)),
            passport: task("Passport", Some(&pack)),
            clothes: task("Clothes", Some(&pack)),
            call: task("Call", None),
            pack,
        }
    }

    fn all(f: &Fx) -> Vec<Task> {
        vec![
            f.pack.clone(),
            f.chargers.clone(),
            f.passport.clone(),
            f.clothes.clone(),
            f.call.clone(),
        ]
    }

    fn heads(cs: &[Card]) -> Vec<String> {
        cs.iter().map(|c| c.head.task.content.clone()).collect()
    }

    fn rows(c: &Card) -> Vec<String> {
        c.rows.iter().map(|r| r.task.content.clone()).collect()
    }

    #[test]
    fn heads_keep_only_top_level_rows() {
        let f = fx();
        let m = vec![f.pack.clone(), f.chargers.clone(), f.call.clone()];
        let cs = cards(m, &all(&f), CardMode::Heads, some_day());
        assert_eq!(heads(&cs), ["Pack", "Call"]);
        assert!(cs.iter().all(|c| c.rows.is_empty() && c.head_matches));
        assert_eq!(cs[0].head.progress, Some(Progress { done: 0, total: 3 }));
    }

    #[test]
    fn heads_show_the_parent_of_a_lone_matching_subtask_as_context() {
        let f = fx();
        let cs = cards(
            vec![f.chargers.clone()],
            &all(&f),
            CardMode::Heads,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Pack"]);
        assert!(!cs[0].head_matches);
        assert!(cs[0].rows.is_empty());
    }

    #[test]
    fn a_repeating_sub_task_done_until_its_next_date_leaves_the_lists() {
        let f = fx();
        let mut done = f.chargers.clone();
        done.due = Some(Due {
            is_recurring: true,
            ..Due::new("2026-11-04", "every day")
        });
        done.last_completion = Some(crate::model::LastCompletion {
            moved_to: "2026-11-04".into(),
            date: "2026-11-03".into(),
            streak_current: 0,
            streak_best: 0,
            streak_last_period: None,
            moved_from: None,
            completed_on: None,
        });
        let cs = cards(
            vec![f.pack.clone(), done.clone()],
            &all(&f),
            CardMode::Grouped,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Pack"]);
        assert!(cs[0].rows.is_empty());
        let next_day = some_day().succ_opt().unwrap();
        let cs = cards(
            vec![f.pack.clone(), done],
            &all(&f),
            CardMode::Grouped,
            next_day,
        );
        assert_eq!(rows(&cs[0]), ["Chargers"]);
    }

    #[test]
    fn toplevel_hides_subtasks() {
        let f = fx();
        let m = vec![
            f.call.clone(),
            f.pack.clone(),
            f.chargers.clone(),
            f.passport.clone(),
            f.clothes.clone(),
        ];
        let cs = cards(m, &all(&f), CardMode::TopLevel, some_day());
        assert_eq!(heads(&cs), ["Call", "Pack"]);
        assert!(cs.iter().all(|c| c.head_matches && c.rows.is_empty()));
    }

    #[test]
    fn toplevel_keeps_orphans() {
        let f = fx();
        let mut orphan = task("Orphan", None);
        orphan.parent_id = Some(Id::from("gone"));
        let mut a = all(&f);
        a.push(orphan.clone());
        let cs = cards(vec![orphan], &a, CardMode::TopLevel, some_day());
        assert_eq!(heads(&cs), ["Orphan"]);
    }

    #[test]
    fn grouped_subtask_under_unmatched_parent() {
        let f = fx();
        let cs = cards(
            vec![f.call.clone(), f.chargers.clone()],
            &all(&f),
            CardMode::Grouped,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Call", "Pack"]);
        assert!(cs[0].head_matches);
        assert!(!cs[1].head_matches);
        assert_eq!(rows(&cs[1]), ["Chargers"]);
    }

    #[test]
    fn grouped_siblings_share_card() {
        let f = fx();
        let m = vec![f.chargers.clone(), f.call.clone(), f.passport.clone()];
        let cs = cards(m, &all(&f), CardMode::Grouped, some_day());
        assert_eq!(heads(&cs), ["Pack", "Call"]);
        assert_eq!(rows(&cs[0]), ["Chargers", "Passport"]);
    }

    #[test]
    fn grouped_parent_also_matches() {
        let f = fx();
        let m = vec![f.chargers.clone(), f.pack.clone(), f.passport.clone()];
        let cs = cards(m, &all(&f), CardMode::Grouped, some_day());
        assert_eq!(cs.len(), 1);
        assert_eq!(cs[0].head.task.content, "Pack");
        assert!(cs[0].head_matches);
        assert_eq!(rows(&cs[0]), ["Chargers", "Passport"]);
    }

    #[test]
    fn grouped_grandchild_goes_to_root() {
        let f = fx();
        let tooth = task("Toothbrush", Some(&f.chargers));
        let mut a = all(&f);
        a.push(tooth.clone());
        let cs = cards(vec![tooth], &a, CardMode::Grouped, some_day());
        assert_eq!(heads(&cs), ["Pack"]);
        assert_eq!(rows(&cs[0]), ["Toothbrush"]);
    }

    #[test]
    fn grouped_completed_parent_is_context() {
        let mut f = fx();
        f.pack.checked = true;
        let mut h = task("H", Some(&f.pack));
        h.due = Some(Due {
            is_recurring: true,
            ..Due::new("2026-10-23", "every day")
        });
        let mut a = all(&f);
        a.push(h.clone());
        let cs = cards(vec![h], &a, CardMode::Grouped, some_day());
        assert_eq!(cs.len(), 1);
        assert_eq!(cs[0].head.task.content, "Pack");
        assert!(!cs[0].head_matches);
        assert_eq!(rows(&cs[0]), ["H"]);
    }

    #[test]
    fn cards_group_across_projects() {
        let mut f = fx();
        f.chargers.project_id = Id::from("other");
        let cs = cards(
            vec![f.chargers.clone()],
            &all(&f),
            CardMode::Grouped,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Pack"]);
        assert_eq!(rows(&cs[0]), ["Chargers"]);
    }

    #[test]
    fn toplevel_shows_subtask_moved_to_other_project() {
        let mut f = fx();
        f.chargers.project_id = Id::from("other");
        let mut tooth = task("Toothbrush", Some(&f.chargers));
        tooth.project_id = Id::from("other");
        let mut a = all(&f);
        a.push(tooth.clone());
        // The other project's list: Chargers heads it, its child stays under it.
        let cs = cards(
            vec![f.chargers.clone(), tooth],
            &a,
            CardMode::TopLevel,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Chargers"]);
        // Pack's own project still hides its same-project sub-tasks.
        let cs = cards(
            vec![f.pack.clone(), f.passport.clone()],
            &a,
            CardMode::TopLevel,
            some_day(),
        );
        assert_eq!(heads(&cs), ["Pack"]);
    }

    #[test]
    fn cycle_does_not_hang() {
        let mut a = task("A", None);
        let mut b = task("B", None);
        a.parent_id = Some(b.id.clone());
        b.parent_id = Some(a.id.clone());
        let all = vec![a.clone(), b.clone()];
        assert_eq!(root(&a, &all).content, "A");
        for mode in [CardMode::TopLevel, CardMode::Grouped] {
            let cs = cards(vec![a.clone(), b.clone()], &all, mode, some_day());
            let mut seen: Vec<String> = Vec::new();
            for c in &cs {
                seen.push(c.head.task.content.clone());
                seen.extend(rows(c));
            }
            seen.sort();
            assert_eq!(seen, ["A", "B"]);
        }
    }

    #[test]
    fn card_rows_carry_progress() {
        let mut f = fx();
        let cs = cards(
            vec![f.pack.clone()],
            &all(&f),
            CardMode::Grouped,
            some_day(),
        );
        assert_eq!(cs[0].head.progress, Some(Progress { done: 0, total: 3 }));
        f.chargers.checked = true;
        f.passport.checked = true;
        let a = all(&f);
        let cs = cards(
            vec![f.pack.clone(), f.clothes.clone()],
            &a,
            CardMode::Grouped,
            some_day(),
        );
        assert_eq!(cs[0].head.progress, Some(Progress { done: 2, total: 3 }));
        assert_eq!(
            cs[0].rows[0].progress,
            progress(&f.clothes.id, &a, some_day())
        );
    }

    #[test]
    fn all_done_head() {
        let mut f = fx();
        f.chargers.checked = true;
        f.passport.checked = true;
        f.clothes.checked = true;
        let cs = cards(
            vec![f.pack.clone()],
            &all(&f),
            CardMode::Grouped,
            some_day(),
        );
        assert!(cs[0].head.progress.unwrap().all_done());
        assert!(cs[0].rows.is_empty());
    }
}

#[cfg(test)]
mod date_group_tests {
    fn some_day() -> chrono::NaiveDate {
        chrono::NaiveDate::from_ymd_opt(2026, 11, 3).unwrap()
    }

    use super::{
        cards, date_groups, deadline_urgent, upcoming_tasks, CardMode, DateGroupMode, Progress,
    };
    use crate::ids::Id;
    use crate::model::{ymd, Due, Task};
    use chrono::{Datelike, NaiveDate};

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    fn task(name: &str, parent: Option<&Task>, due: NaiveDate) -> Task {
        let mut t = Task::new(name, Id::from("proj"));
        t.id = Id::from(name);
        t.parent_id = parent.map(|p| p.id.clone());
        t.due = Some(Due::new(ymd(due), ""));
        t
    }

    fn titles(groups: &[super::DateGroup]) -> Vec<(Option<String>, String)> {
        groups
            .iter()
            .map(|g| (g.title.clone(), g.muted.clone()))
            .collect()
    }

    #[test]
    fn today_splits_overdue_only_when_there_is_some() {
        let today = d(2026, 10, 30);
        let due_today = task("Laundry", None, today);
        let groups = date_groups(DateGroupMode::Today, vec![due_today.clone()], today);
        assert_eq!(titles(&groups), [(None, String::new())]);

        let late = task("Taxes", None, d(2026, 10, 28));
        let groups = date_groups(DateGroupMode::Today, vec![due_today, late], today);
        assert_eq!(
            titles(&groups),
            [
                (Some("Overdue".to_string()), String::new()),
                (Some("Today".to_string()), "30 Oct · Friday".to_string())
            ]
        );
        assert_eq!(groups[0].tasks[0].content, "Taxes");
        assert_eq!(groups[1].tasks[0].content, "Laundry");
    }

    #[test]
    fn upcoming_labels_today_and_tomorrow() {
        let today = d(2026, 10, 30);
        let tasks = vec![
            task("A", None, today),
            task("B", None, d(2026, 10, 31)),
            task("C", None, d(2026, 11, 1)),
        ];
        let groups = date_groups(DateGroupMode::Upcoming, tasks, today);
        assert_eq!(
            titles(&groups),
            [
                (Some("30 Oct".to_string()), "Today · Friday".to_string()),
                (
                    Some("31 Oct".to_string()),
                    "Tomorrow · Saturday".to_string()
                ),
                (Some("1 Nov".to_string()), "Sunday".to_string()),
            ]
        );
    }

    #[test]
    fn upcoming_groups_cards_per_day() {
        let (today, thu, fri) = (d(2026, 10, 19), d(2026, 10, 22), d(2026, 10, 23));
        assert_eq!(thu.weekday(), chrono::Weekday::Thu);
        let parent = task("Pack for Boston", None, fri);
        let sub = task("Chargers", Some(&parent), thu);
        let all = vec![parent.clone(), sub.clone()];
        let groups = date_groups(
            DateGroupMode::Upcoming,
            vec![sub.clone(), parent.clone()],
            today,
        );
        assert_eq!(groups.len(), 2);

        let thursday = cards(groups[0].tasks.clone(), &all, CardMode::Grouped, some_day());
        assert_eq!(groups[0].title.as_deref(), Some("22 Oct"));
        assert_eq!(thursday.len(), 1);
        assert_eq!(thursday[0].head.task.id, parent.id);
        assert!(
            !thursday[0].head_matches,
            "the parent is a context-only head on Thursday"
        );
        let rows: Vec<_> = thursday[0].rows.iter().map(|r| r.task.id.clone()).collect();
        assert_eq!(rows, vec![sub.id.clone()]);
        assert_eq!(
            thursday[0].head.progress,
            Some(Progress { done: 0, total: 1 })
        );

        let friday = cards(groups[1].tasks.clone(), &all, CardMode::Grouped, some_day());
        assert_eq!(groups[1].title.as_deref(), Some("23 Oct"));
        assert_eq!(friday.len(), 1);
        assert_eq!(friday[0].head.task.id, parent.id);
        assert!(
            friday[0].head_matches,
            "on Friday the parent is its own completable card"
        );
        assert!(friday[0].rows.is_empty());
    }

    #[test]
    fn upcoming_tasks_puts_overdue_first_and_drops_today() {
        let today = d(2026, 10, 30);
        let late = task("Late", None, d(2026, 10, 29));
        let due_today = task("Now", None, today);
        let soon = task("Soon", None, d(2026, 11, 2));
        let window = vec![due_today.clone(), soon.clone()];
        let out = upcoming_tasks(vec![due_today, late], window, today);
        let names: Vec<_> = out.iter().map(|t| t.content.as_str()).collect();
        assert_eq!(names, ["Late", "Now", "Soon"]);
    }

    #[test]
    fn deadline_today_is_urgent() {
        let today = d(2026, 10, 30);
        assert!(deadline_urgent(d(2026, 10, 29), today));
        assert!(deadline_urgent(today, today));
        assert!(!deadline_urgent(d(2026, 10, 31), today));
    }
}

#[cfg(test)]
mod subtitle_tests {
    use super::day_subtitle;
    use chrono::NaiveDate;

    #[test]
    fn the_today_subtitle_names_the_weekday_and_date() {
        assert_eq!(
            day_subtitle(NaiveDate::from_ymd_opt(2026, 10, 30).unwrap()),
            "Friday 30 Oct"
        );
        assert_eq!(
            day_subtitle(NaiveDate::from_ymd_opt(2026, 11, 1).unwrap()),
            "Sunday 1 Nov"
        );
    }
}

#[cfg(test)]
mod chain_tests {
    use super::chain;
    use crate::ids::Id;
    use crate::model::Task;

    fn id(s: &str) -> Id {
        Id::from(s)
    }

    fn task(s: &str, parent: Option<&str>) -> Task {
        let mut t = Task::new(s, id("proj"));
        t.id = id(s);
        t.parent_id = parent.map(id);
        t
    }

    #[test]
    fn chain_builds_ancestors() {
        let all = vec![task("P", None), task("C", Some("P")), task("G", Some("C"))];
        assert_eq!(chain(&id("G"), &all), vec![id("P"), id("C"), id("G")]);
    }

    #[test]
    fn chain_top_level_is_single() {
        let all = vec![task("P", None), task("C", Some("P"))];
        assert_eq!(chain(&id("P"), &all), vec![id("P")]);
    }

    #[test]
    fn chain_stops_at_missing_parent() {
        // B is gone (or deleted); C's chain starts at C.
        let mut b = task("B", Some("A"));
        b.is_deleted = true;
        let all = vec![
            task("A", None),
            b,
            task("C", Some("B")),
            task("D", Some("Z")),
        ];
        assert_eq!(chain(&id("C"), &all), vec![id("C")]);
        assert_eq!(chain(&id("D"), &all), vec![id("D")]);
    }

    #[test]
    fn chain_cycle_terminates() {
        let all = vec![task("A", Some("B")), task("B", Some("A"))];
        let c = chain(&id("A"), &all);
        assert_eq!(c.last(), Some(&id("A")));
        assert!(c.len() <= 2);
    }
}

#[cfg(test)]
mod label_group_tests {
    use super::{label_groups, LabelGroup};
    use crate::ids::Id;
    use crate::model::Label;

    fn label(name: &str, color: &str) -> Label {
        Label {
            id: Id::from(name),
            name: name.to_string(),
            color: color.to_string(),
            item_order: 0,
            is_favorite: false,
            is_deleted: false,
        }
    }

    fn all() -> Vec<Label> {
        vec![
            label("a", "red"),
            label("b", "red"),
            label("c", "blue"),
            label("d", "charcoal"),
        ]
    }

    fn groups(names: &[&str], labels: &[Label]) -> Vec<(String, Vec<String>)> {
        let names: Vec<String> = names.iter().map(|n| n.to_string()).collect();
        label_groups(&names, labels)
            .into_iter()
            .map(|LabelGroup { color, names }| (color, names))
            .collect()
    }

    fn g(color: &str, names: &[&str]) -> (String, Vec<String>) {
        (
            color.to_string(),
            names.iter().map(|n| n.to_string()).collect(),
        )
    }

    #[test]
    fn groups_in_the_order_their_first_label_was_added() {
        assert_eq!(
            groups(&["c", "a", "d", "b"], &all()),
            vec![
                g("blue", &["c"]),
                g("red", &["a", "b"]),
                g("charcoal", &["d"])
            ]
        );
    }

    #[test]
    fn removing_a_groups_first_label_keeps_added_order() {
        assert_eq!(
            groups(&["a", "d", "b"], &all()),
            vec![g("red", &["a", "b"]), g("charcoal", &["d"])]
        );
        assert_eq!(
            groups(&["d", "b", "a"], &all()),
            vec![g("charcoal", &["d"]), g("red", &["b", "a"])]
        );
    }

    #[test]
    fn an_unknown_name_groups_as_the_default_keeping_its_spelling() {
        assert_eq!(groups(&["zzz"], &all()), vec![g("charcoal", &["zzz"])]);
        assert_eq!(
            groups(&["zzz", "d"], &all()),
            vec![g("charcoal", &["zzz", "d"])]
        );
    }

    #[test]
    fn a_deleted_label_counts_as_unknown() {
        let mut labels = all();
        labels[0].is_deleted = true;
        assert_eq!(groups(&["a"], &labels), vec![g("charcoal", &["a"])]);
    }

    #[test]
    fn names_match_case_insensitively_keeping_the_tasks_spelling() {
        assert_eq!(groups(&["A"], &all()), vec![g("red", &["A"])]);
    }

    #[test]
    fn no_labels_no_groups() {
        assert_eq!(groups(&[], &all()), vec![]);
    }
}

#[cfg(test)]
mod sidebar_count_tests {
    use super::CountPages;
    use super::{sidebar_counts, ProjectCount};
    use crate::ids::Id;
    use crate::model::{parse_ymd, Due, Task};
    use chrono::NaiveDate;

    const TODAY: &str = "2026-11-01";

    fn today() -> NaiveDate {
        parse_ymd(TODAY).unwrap()
    }

    fn task(name: &str, project: &str, due: Option<&str>) -> Task {
        let mut t = Task::new(name, Id::from(project));
        t.id = Id::from(name);
        t.due = due.map(|d| Due::new(d, d));
        t
    }

    fn of(counts: &[ProjectCount], project: &str) -> usize {
        counts
            .iter()
            .find(|c| c.project_id == Id::from(project))
            .map_or(0, |c| c.count)
    }

    #[test]
    fn today_counts_what_is_due_or_overdue() {
        let all = [
            task("old", "a", Some("2026-10-30")),
            task("now", "a", Some(TODAY)),
            task("next", "a", Some("2026-11-02")),
            task("none", "a", None),
        ];
        assert_eq!(
            sidebar_counts(&all, &CountPages::default(), today(), 7, false).today,
            2
        );
    }

    #[test]
    fn upcoming_counts_overdue_and_its_window() {
        let all = [
            task("old", "a", Some("2026-10-30")),
            task("now", "a", Some(TODAY)),
            task("last", "a", Some("2026-11-07")),
            task("past_window", "a", Some("2026-11-08")),
            task("none", "a", None),
        ];
        assert_eq!(
            sidebar_counts(&all, &CountPages::default(), today(), 7, false).upcoming,
            3
        );
    }

    #[test]
    fn a_projects_count_is_its_open_top_level_tasks_as_its_list_shows() {
        let parent = task("parent", "a", None);
        let mut sub = task("sub", "a", None);
        sub.parent_id = Some(parent.id.clone());
        let mut done = task("done", "a", None);
        done.checked = true;
        let other = task("other", "b", None);
        let counts = sidebar_counts(
            &[parent, sub, done, other],
            &CountPages::default(),
            today(),
            7,
            false,
        );
        assert_eq!(of(&counts.projects, "a"), 1);
        assert_eq!(of(&counts.projects, "b"), 1);
        assert_eq!(of(&counts.projects, "none"), 0);
    }

    #[test]
    fn dated_counts_include_matching_sub_tasks_and_skip_checked_and_deleted() {
        let parent = task("parent", "a", Some(TODAY));
        let mut sub = task("sub", "a", Some(TODAY));
        sub.parent_id = Some(parent.id.clone());
        let mut done = task("done", "a", Some(TODAY));
        done.checked = true;
        let mut gone = task("gone", "a", Some(TODAY));
        gone.is_deleted = true;
        let counts = sidebar_counts(
            &[parent, sub, done, gone],
            &CountPages::default(),
            today(),
            7,
            true,
        );
        assert_eq!(counts.today, 2);
        assert_eq!(counts.upcoming, 2);
        assert_eq!(of(&counts.projects, "a"), 2);
    }
}

#[cfg(test)]
mod label_choice_tests {
    use super::{label_choices, label_chosen};
    use crate::ids::Id;
    use crate::model::Label;

    fn label(name: &str) -> Label {
        Label {
            id: Id::from(name),
            name: name.to_string(),
            color: "red".to_string(),
            item_order: 0,
            is_favorite: false,
            is_deleted: false,
        }
    }

    fn names(selected: &[&str]) -> Vec<String> {
        selected.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn finds_by_any_part_of_the_name_ignoring_case() {
        let all = [label("Errand"), label("Home"), label("Paper")];
        let found: Vec<String> = label_choices(&all, &[], " ER ")
            .into_iter()
            .map(|c| c.label.name)
            .collect();
        assert_eq!(found, vec!["Errand", "Paper"]);
        assert_eq!(label_choices(&all, &[], "").len(), 3);
    }

    #[test]
    fn marks_the_chosen_ones_as_labels_match_everywhere() {
        let all = [label("Home"), label("Work"), label("\u{c9}t\u{e9}")];
        let on: Vec<bool> = label_choices(&all, &names(&["home", "\u{e9}t\u{e9}"]), "")
            .into_iter()
            .map(|c| c.on)
            .collect();
        // Case-insensitive for ASCII only, as `label_groups` and renames are.
        assert_eq!(on, vec![true, false, false]);
    }

    #[test]
    fn says_whether_a_name_is_chosen() {
        assert!(label_chosen(&names(&["Home"]), " home "));
        assert!(!label_chosen(&names(&["Home"]), "Work"));
    }
}

#[cfg(test)]
mod moved_tests {
    use super::moved_note;
    use crate::ids::Id;
    use crate::model::{Due, Task};
    use crate::recurrence::Recurrence;

    fn every_wed(date: &str, moved_from: Option<&str>) -> Task {
        let mut t = Task::new("Swim", Id::from("P"));
        t.due = Some(Due {
            moved_from: moved_from.map(str::to_string),
            ..Due::repeating(date, "", Recurrence::Weekly(vec![2]))
        });
        t
    }

    #[test]
    fn a_moved_occurrence_says_where_it_came_from() {
        assert_eq!(
            moved_note(&every_wed("2026-10-22T09:00:00", Some("2026-10-21"))).as_deref(),
            Some("Moved from Wed 21 Oct")
        );
        assert_eq!(moved_note(&every_wed("2026-10-21", None)), None);
        // On one of the repeat's own days it isn't a move, whatever is stored.
        assert_eq!(
            moved_note(&every_wed("2026-10-28", Some("2026-10-21"))),
            None
        );
        assert_eq!(moved_note(&Task::new("Plain", Id::from("P"))), None);
    }
}

#[cfg(test)]
mod occurrence_tests {
    use super::{occurs_after, occurs_in, occurs_on};
    use crate::ids::Id;
    use crate::model::{Due, Task};
    use crate::recurrence::Recurrence;
    use chrono::NaiveDate;

    fn d(m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, m, day).unwrap()
    }

    fn task(
        date: &str,
        rule: Option<Recurrence>,
        until: Option<&str>,
        moved: Option<&str>,
    ) -> Task {
        let mut t = Task::new("x", Id::new());
        t.due = Some(Due {
            is_recurring: rule.is_some(),
            recurrence: rule,
            until: until.map(String::from),
            moved_from: moved.map(String::from),
            ..Due::new(date, "")
        });
        t
    }

    #[test]
    fn one_off() {
        let t = task("2026-11-11", None, None, None);
        assert!(occurs_on(&t, d(11, 11)));
        assert!(!occurs_on(&t, d(11, 12)));
        assert!(!occurs_on(&Task::new("x", Id::new()), d(11, 11)));
    }

    #[test]
    fn daily_starts_at_next_date() {
        let t = task("2026-11-08", Some(Recurrence::Daily), None, None);
        assert!(occurs_on(&t, d(11, 11)));
        assert!(!occurs_on(&t, d(11, 7)));
    }

    #[test]
    fn weekly_ranges() {
        let t = task("2026-11-09", Some(Recurrence::Weekly(vec![0])), None, None);
        assert!(occurs_on(&t, d(11, 16)));
        assert!(!occurs_on(&t, d(11, 17)));
        assert!(!occurs_in(&t, d(11, 10), d(11, 16)));
        assert!(occurs_in(&t, d(11, 10), d(11, 17)));
    }

    #[test]
    fn old_daily_task_occurs_years_later() {
        let t = task("2020-01-01", Some(Recurrence::Daily), None, None);
        assert!(occurs_on(&t, d(11, 8)));
        assert!(occurs_in(&t, d(11, 8), d(11, 9)));
        let weekly = task("2020-01-06", Some(Recurrence::Weekly(vec![0])), None, None);
        assert!(occurs_on(&weekly, d(11, 9)));
        assert!(!occurs_on(&weekly, d(11, 10)));
        let ended = task(
            "2020-01-01",
            Some(Recurrence::Daily),
            Some("2025-12-31"),
            None,
        );
        assert!(!occurs_on(&ended, d(11, 8)));
    }

    #[test]
    fn stops_at_until() {
        let t = task(
            "2026-11-08",
            Some(Recurrence::Daily),
            Some("2026-11-10"),
            None,
        );
        assert!(!occurs_on(&t, d(11, 11)));
        assert!(occurs_on(&t, d(11, 10)));
    }

    #[test]
    fn moved_date_counts() {
        let t = task(
            "2026-11-11",
            Some(Recurrence::Weekly(vec![0])),
            None,
            Some("2026-11-09"),
        );
        assert!(occurs_on(&t, d(11, 11)));
        assert!(!occurs_on(&t, d(11, 9)));
        assert!(occurs_on(&t, d(11, 16)));
    }

    #[test]
    fn after() {
        let open = task("2026-11-08", Some(Recurrence::Daily), None, None);
        assert!(occurs_after(&open, d(11, 30)));
        let ended = task(
            "2026-11-08",
            Some(Recurrence::Daily),
            Some("2026-11-10"),
            None,
        );
        assert!(!occurs_after(&ended, d(11, 10)));
        assert!(occurs_after(&ended, d(11, 9)));
        assert!(occurs_after(
            &task("2026-11-11", None, None, None),
            d(11, 10)
        ));
        assert!(!occurs_after(
            &task("2026-11-11", None, None, None),
            d(11, 11)
        ));
    }

    #[test]
    fn next_date_past_until_still_counts() {
        let t = task(
            "2026-11-12",
            Some(Recurrence::Daily),
            Some("2026-11-10"),
            None,
        );
        assert!(occurs_on(&t, d(11, 12)));
        assert!(!occurs_on(&t, d(11, 13)));
        assert!(occurs_in(&t, d(11, 1), d(11, 30)));
        assert!(occurs_after(&t, d(11, 11)));
        assert!(!occurs_after(&t, d(11, 12)));
    }

    #[test]
    fn empty_range_has_nothing() {
        let one = task("2026-11-11", None, None, None);
        let daily = task("2026-11-01", Some(Recurrence::Daily), None, None);
        for t in [&one, &daily] {
            assert!(!occurs_in(t, d(11, 11), d(11, 11)));
            assert!(!occurs_in(t, d(11, 12), d(11, 11)));
        }
    }

    #[test]
    fn datetime_due_occurs_on_its_days() {
        let t = task(
            "2026-11-09T09:00:00",
            Some(Recurrence::Weekly(vec![0])),
            None,
            None,
        );
        assert!(occurs_on(&t, d(11, 9)));
        assert!(occurs_on(&t, d(11, 16)));
        assert!(!occurs_on(&t, d(11, 10)));
        assert!(occurs_after(&t, d(11, 10)));
        let one = task("2026-11-09T09:00:00", None, None, None);
        assert!(occurs_on(&one, d(11, 9)) && !occurs_after(&one, d(11, 9)));
    }

    #[test]
    fn recurring_flag_without_a_rule_is_one_off() {
        let mut t = task("2026-11-09", None, None, None);
        t.due.as_mut().unwrap().is_recurring = true;
        assert!(occurs_on(&t, d(11, 9)));
        assert!(!occurs_on(&t, d(11, 10)));
        assert!(!occurs_in(&t, d(11, 10), d(11, 30)));
        assert!(!occurs_after(&t, d(11, 9)));
    }
}

#[cfg(test)]
mod count_page_tests {
    //! The drawer counts the cards each page draws (HIG step 8, option A).
    use super::{sidebar_counts, CountPages, SidebarCounts};
    use crate::arrange::{ArrangeNames, Arrangement, PlacedArrangement, SortField, ViewPlace};
    use crate::ids::Id;
    use crate::model::{Due, Label, LastCompletion, Priority, Project, Section, Task};
    use chrono::NaiveDate;

    const TODAY: &str = "2026-11-20";

    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 11, 20).unwrap()
    }

    fn task(name: &str, project: &str, parent: Option<&str>, due: Option<&str>) -> Task {
        let mut t = Task::new(name, Id::from(project));
        t.id = Id::from(name);
        t.parent_id = parent.map(Id::from);
        t.due = due.map(|d| Due::new(d, d));
        t
    }

    fn counts(all: &[Task], show: bool) -> SidebarCounts {
        sidebar_counts(all, &CountPages::default(), today(), 7, show)
    }

    fn project(c: &SidebarCounts, id: &str) -> usize {
        c.projects
            .iter()
            .find(|p| p.project_id == Id::from(id))
            .map_or(0, |p| p.count)
    }

    /// Counts with saved arrangements and the names their filters read.
    struct Pages {
        projects: Vec<Project>,
        sections: Vec<Section>,
        labels: Vec<Label>,
        placed: Vec<PlacedArrangement>,
    }

    impl Pages {
        fn new() -> Pages {
            let mut a = Project::new("Alpha");
            a.id = Id::from("a");
            Pages {
                projects: vec![a],
                sections: Vec::new(),
                labels: Vec::new(),
                placed: Vec::new(),
            }
        }
        fn place(mut self, place: ViewPlace, filter: &str, groups: Vec<SortField>) -> Pages {
            self.placed.push(PlacedArrangement {
                place,
                arrangement: Arrangement {
                    filter: filter.into(),
                    groups,
                    order: Vec::new(),
                },
            });
            self
        }
        fn counts(&self, all: &[Task], show: bool) -> SidebarCounts {
            let pages = CountPages {
                names: ArrangeNames {
                    projects: &self.projects,
                    sections: &self.sections,
                    labels: &self.labels,
                },
                arrangements: &self.placed,
            };
            sidebar_counts(all, &pages, today(), 7, show)
        }
    }

    #[test]
    fn a_parent_and_its_sub_task_due_today_are_one_card() {
        let all = [
            task("par", "a", None, Some(TODAY)),
            task("sub", "a", Some("par"), Some(TODAY)),
        ];
        assert_eq!(counts(&all, false).today, 1);
        assert_eq!(counts(&all, true).today, 2);
    }

    #[test]
    fn overdue_and_today_are_separate_groups_on_today() {
        let all = [
            task("par", "a", None, Some("2026-11-18")),
            task("sub", "a", Some("par"), Some(TODAY)),
        ];
        assert_eq!(counts(&all, false).today, 2);
        assert_eq!(counts(&all, true).today, 2);
    }

    #[test]
    fn each_upcoming_day_draws_its_own_card() {
        let all = [
            task("par", "a", None, Some("2026-11-21")),
            task("sub", "a", Some("par"), Some(TODAY)),
        ];
        let hidden = counts(&all, false);
        assert_eq!((hidden.today, hidden.upcoming), (1, 2));
        let shown = counts(&all, true);
        assert_eq!((shown.today, shown.upcoming), (1, 2));
    }

    #[test]
    fn a_sub_task_moved_alone_heads_a_card_in_its_new_project() {
        let all = [
            task("par", "a", None, None),
            task("sub", "b", Some("par"), None),
        ];
        let hidden = counts(&all, false);
        assert_eq!((project(&hidden, "a"), project(&hidden, "b")), (1, 1));
        let shown = counts(&all, true);
        assert_eq!((project(&shown, "a"), project(&shown, "b")), (1, 1));
    }

    #[test]
    fn a_section_splitting_parent_from_sub_task() {
        let mut pages = Pages::new();
        let mut s = Section::new(Id::from("a"), "Later", 1);
        s.id = Id::from("s");
        pages.sections.push(s);
        let par = task("par", "a", None, None);
        let mut sub = task("sub", "a", Some("par"), None);
        sub.section_id = Some(Id::from("s"));
        let all = [par, sub];
        // Hidden: only the parent's card (the sub-task folds into its count).
        assert_eq!(project(&pages.counts(&all, false), "a"), 1);
        // Shown: the parent, and the sub-task under a grey head in its section.
        assert_eq!(project(&pages.counts(&all, true), "a"), 2);
    }

    #[test]
    fn a_repeating_sub_task_done_until_its_next_date_is_not_counted() {
        let par = task("par", "a", None, Some("2026-11-22"));
        let mut sub = task("sub", "a", Some("par"), None);
        sub.due = Some(Due {
            is_recurring: true,
            ..Due::new("2026-11-21", "every day")
        });
        sub.last_completion = Some(LastCompletion {
            moved_to: "2026-11-21".into(),
            date: TODAY.into(),
            streak_current: 0,
            streak_best: 0,
            streak_last_period: None,
            moved_from: None,
            completed_on: Some(TODAY.into()),
        });
        let all = [par, sub];
        assert_eq!(counts(&all, false).upcoming, 1);
        assert_eq!(counts(&all, true).upcoming, 1);
    }

    #[test]
    fn completed_tasks_are_not_counted() {
        let mut done = task("done", "a", None, Some(TODAY));
        done.checked = true;
        let all = [done, task("open", "a", None, Some(TODAY))];
        assert_eq!(counts(&all, false).today, 1);
    }

    #[test]
    fn today_follows_its_saved_filter() {
        let pages = Pages::new().place(ViewPlace::Today, "p1", Vec::new());
        let mut urgent = task("urgent", "a", None, Some(TODAY));
        urgent.priority = Priority::P1;
        let all = [urgent, task("calm", "a", None, Some(TODAY))];
        let c = pages.counts(&all, false);
        assert_eq!(c.today, 1);
        // Other pages keep their own (no) arrangement.
        assert_eq!(c.upcoming, 2);
        assert_eq!(project(&c, "a"), 2);
    }

    #[test]
    fn a_filter_matching_nothing_counts_zero() {
        let pages = Pages::new().place(ViewPlace::Today, "p1", Vec::new());
        let all = [task("calm", "a", None, Some(TODAY))];
        assert_eq!(pages.counts(&all, false).today, 0);
    }

    #[test]
    fn a_filter_that_does_not_read_counts_the_whole_page() {
        let pages = Pages::new().place(ViewPlace::Today, "#nowhere", Vec::new());
        let all = [task("calm", "a", None, Some(TODAY))];
        assert_eq!(pages.counts(&all, false).today, 1);
    }

    #[test]
    fn label_headings_draw_a_two_label_task_twice() {
        let mut pages = Pages::new().place(ViewPlace::Upcoming, "", vec![SortField::Label]);
        pages.labels = vec![Label::new("home"), Label::new("errand")];
        let mut both = task("both", "a", None, Some(TODAY));
        both.labels = vec!["home".into(), "errand".into()];
        assert_eq!(pages.counts(&[both], false).upcoming, 2);
    }

    #[test]
    fn a_filtered_project_draws_a_matching_sub_task_under_its_parent() {
        let pages = Pages::new().place(ViewPlace::Project { id: Id::from("a") }, "p1", Vec::new());
        let par = task("par", "a", None, None);
        let mut sub = task("sub", "a", Some("par"), None);
        sub.priority = Priority::P1;
        let all = [par, sub, task("other", "a", None, None)];
        assert_eq!(project(&pages.counts(&all, false), "a"), 1);
    }
}

#[cfg(test)]
mod completed_on_tests {
    use super::completed_on;
    use crate::ids::Id;
    use crate::model::{DayCompletions, Due, Task};
    use chrono::{DateTime, NaiveDate, TimeZone, Utc};

    fn day(d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, d).unwrap()
    }

    fn at(d: u32, h: u32) -> DateTime<Utc> {
        Utc.with_ymd_and_hms(2026, 12, d, h, 0, 0).unwrap()
    }

    /// The calendar day of a time, as if the person lived on UTC.
    fn utc_day(t: &DateTime<Utc>) -> NaiveDate {
        t.date_naive()
    }

    fn done(name: &str, due: Option<&str>, when: DateTime<Utc>) -> Task {
        let mut t = Task::new(name, Id::from("P"));
        t.due = due.map(|d| Due::new(d, ""));
        t.checked = true;
        t.completed_at = Some(when);
        t
    }

    fn repeating(name: &str, on: &str, times: Vec<DateTime<Utc>>) -> Task {
        let mut t = Task::new(name, Id::from("P"));
        t.due = Some(Due {
            is_recurring: true,
            ..Due::new("2026-12-06", "every day")
        });
        t.day_completions = Some(DayCompletions {
            on: on.into(),
            at: times,
        });
        t
    }

    fn names(tasks: &[Task]) -> Vec<&str> {
        tasks.iter().map(|t| t.content.as_str()).collect()
    }

    #[test]
    fn goes_by_completion_day_not_due_day() {
        let tasks = [
            done("overdue", Some("2026-12-01"), at(5, 9)),
            done("undated", None, at(5, 10)),
            done("due today, done yesterday", Some("2026-12-05"), at(4, 20)),
            done("due later", Some("2026-12-20"), at(5, 8)),
        ];
        assert_eq!(
            names(&completed_on(&tasks, day(5), utc_day)),
            vec!["undated", "overdue", "due later"]
        );
    }

    #[test]
    fn an_open_task_is_not_listed() {
        let mut t = done("open", None, at(5, 9));
        t.checked = false;
        assert!(completed_on(&[t], day(5), utc_day).is_empty());
    }

    #[test]
    fn a_repeating_task_shows_once_per_completion_that_day() {
        let tasks = [
            repeating("daily", "2026-12-05", vec![at(5, 7), at(5, 12)]),
            done("one-off", None, at(5, 9)),
        ];
        let got = completed_on(&tasks, day(5), utc_day);
        assert_eq!(names(&got), vec!["daily", "one-off", "daily"]);
        // Each copy carries its own completion time.
        assert_eq!(got[0].completed_at, Some(at(5, 12)));
        assert_eq!(got[2].completed_at, Some(at(5, 7)));
    }

    #[test]
    fn a_repeating_task_done_another_day_is_not_listed() {
        let tasks = [repeating("daily", "2026-12-04", vec![at(4, 7)])];
        assert!(completed_on(&tasks, day(5), utc_day).is_empty());
    }

    #[test]
    fn deleted_tasks_are_not_listed() {
        let mut t = done("gone", None, at(5, 9));
        t.is_deleted = true;
        assert!(completed_on(&[t], day(5), utc_day).is_empty());
    }

    #[test]
    fn day_completions_add_and_take_back() {
        let first = DayCompletions::add(None, day(5), at(5, 7));
        let second = DayCompletions::add(Some(first.clone()), day(5), at(5, 9));
        assert_eq!(second.at, vec![at(5, 7), at(5, 9)]);
        // A new day starts over.
        let next = DayCompletions::add(Some(second.clone()), day(6), at(6, 7));
        assert_eq!(next.on, "2026-12-06");
        assert_eq!(next.at, vec![at(6, 7)]);
        assert_eq!(DayCompletions::take_last(Some(second)), Some(first.clone()));
        assert_eq!(DayCompletions::take_last(Some(first)), None);
    }
}

#[cfg(test)]
mod completed_week_tests {
    use super::in_completed_week;
    use chrono::NaiveDate;

    fn day(d: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, d).unwrap()
    }

    #[test]
    fn today_and_the_days_just_before_are_in() {
        assert!(in_completed_week(day(14), day(14)));
        assert!(in_completed_week(day(13), day(14)));
        assert!(in_completed_week(day(10), day(14)));
    }

    #[test]
    fn older_completions_are_out() {
        assert!(!in_completed_week(day(1), day(14)));
        assert!(!in_completed_week(
            NaiveDate::from_ymd_opt(2026, 11, 14).unwrap(),
            day(14)
        ));
    }

    #[test]
    fn the_window_is_seven_calendar_days() {
        // Monday the 14th: Tuesday the 8th is the first day in, Monday the 7th is out.
        assert!(in_completed_week(day(8), day(14)));
        assert!(!in_completed_week(day(7), day(14)));
    }

    #[test]
    fn a_completion_after_today_is_out() {
        // A clock that moved backwards, or a completion synced from a device ahead of this one.
        assert!(!in_completed_week(day(15), day(14)));
    }
}

#[cfg(test)]
mod completed_range_tests {
    use super::{completed_ranges, CompletedRange};
    use chrono::NaiveDate;

    fn d(m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, m, day).unwrap()
    }

    #[test]
    fn week_is_the_last_seven_days() {
        assert!(CompletedRange::Week.contains(d(12, 13), d(12, 19)));
        assert!(!CompletedRange::Week.contains(d(12, 12), d(12, 19)));
        assert_eq!(CompletedRange::default(), CompletedRange::Week);
    }

    #[test]
    fn month_reaches_back_to_the_day_after_the_same_date() {
        assert!(CompletedRange::Month.contains(d(12, 19), d(12, 19)));
        assert!(CompletedRange::Month.contains(d(11, 20), d(12, 19)));
        assert!(!CompletedRange::Month.contains(d(11, 19), d(12, 19)));
    }

    #[test]
    fn a_month_back_from_the_31st_is_the_end_of_the_shorter_month() {
        // 31 March: a month back is 28 February, so 1 March is the first day in.
        assert!(CompletedRange::Month.contains(d(3, 1), d(3, 31)));
        assert!(!CompletedRange::Month.contains(d(2, 28), d(3, 31)));
    }

    #[test]
    fn three_months_reaches_back_three_months() {
        assert!(CompletedRange::ThreeMonths.contains(d(9, 20), d(12, 19)));
        assert!(!CompletedRange::ThreeMonths.contains(d(9, 19), d(12, 19)));
    }

    #[test]
    fn all_holds_everything() {
        assert!(CompletedRange::All.contains(NaiveDate::MIN, d(12, 19)));
        assert!(CompletedRange::All.contains(d(12, 20), d(12, 19)));
    }

    #[test]
    fn after_today_is_out_of_the_dated_ranges() {
        for r in [
            CompletedRange::Week,
            CompletedRange::Month,
            CompletedRange::ThreeMonths,
        ] {
            assert!(!r.contains(d(12, 20), d(12, 19)), "{r:?}");
        }
    }

    #[test]
    fn nothing_older_than_a_week_offers_only_the_week() {
        let today = d(12, 19);
        assert_eq!(completed_ranges(&[], today), vec![CompletedRange::Week]);
        assert_eq!(
            completed_ranges(&[d(12, 18), d(12, 13)], today),
            vec![CompletedRange::Week]
        );
    }

    #[test]
    fn a_range_is_offered_only_when_it_shows_more() {
        let today = d(12, 19);
        use CompletedRange::*;
        // Three weeks ago: the month shows it, so 3 months and all add nothing.
        assert_eq!(completed_ranges(&[d(11, 28)], today), vec![Week, Month]);
        // Last year: only "all" reaches it.
        assert_eq!(
            completed_ranges(
                &[d(12, 18), NaiveDate::from_ymd_opt(2025, 1, 2).unwrap()],
                today
            ),
            vec![Week, All]
        );
        assert_eq!(
            completed_ranges(
                &[
                    d(11, 28),
                    d(10, 1),
                    NaiveDate::from_ymd_opt(2024, 1, 1).unwrap()
                ],
                today
            ),
            vec![Week, Month, ThreeMonths, All]
        );
    }
}
