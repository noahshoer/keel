//! Tasks that come from outside Keel's own screens (Apple's Shortcuts and
//! Siri): one piece of text in, read as quick add, with fields for what a
//! shortcut sets apart from it, and one sentence back.
//!
//! There is no screen to ask on, so a `#project` or `@label` that doesn't
//! exist stays text instead of being created.

use chrono::{NaiveDate, NaiveTime};
use serde::{Deserialize, Serialize};

use crate::arrange::ViewPlace;
use crate::commands::Action;
use crate::editor::{self, AddPlan, EditorValues, Pick};
use crate::ids::Id;
use crate::model::{Label, Project, Section, Task};
use crate::quickadd::{self, SpanKind};
use crate::views;
use crate::widget::WidgetTask;

/// Said when there's nothing to name the task by (empty, or only "tomorrow").
pub const NO_NAME: &str = "Say what the task is, not only when.";

/// What a shortcut adds: the text, and what it sets in fields of its own,
/// which win over the same thing in the text. Swift writes it as JSON
/// (`AddRequest` in `AddTaskIntent.swift`). An empty field counts as not set.
#[derive(Clone, PartialEq, Eq, Debug, Default, Deserialize)]
#[serde(default)]
pub struct AddRequest {
    /// The task, read as quick add; lines after the first are its description.
    pub text: String,
    /// More description, after the text's own.
    pub description: String,
    /// The project's [`ViewPlace::key`].
    pub project: String,
    /// The section's id. It brings its project.
    pub section: String,
    /// The labels' [`ViewPlace::key`]s, on top of the ones in the text.
    pub labels: Vec<String>,
    /// When, in quick add's words: "tomorrow 5pm", "every weekday", or "no
    /// date" for none. It's how someone answers when asked.
    pub due: String,
    /// `YYYY-MM-DD`.
    pub date: String,
    /// `HH:MM`. Without a date here or in the text it's today's.
    pub time: String,
    /// A repeat as the Repeat menu reads it. It starts on the first day it
    /// lands on from the date.
    pub repeat: String,
    /// `YYYY-MM-DD`.
    pub deadline: String,
    /// 1 (highest) to 4 (none).
    pub priority: Option<u8>,
}

/// What to ask for before adding an [`AddRequest`]: what neither its fields nor
/// its text says.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
pub struct AddAsks {
    /// Which project (never when the Inbox is the only one).
    pub project: bool,
    /// When it's due.
    pub due: bool,
    /// Its `due` is there, but can't be read.
    pub due_unread: bool,
    /// Which priority.
    pub priority: bool,
}

/// The lists a request's names are looked up in.
#[derive(Clone, Copy)]
pub struct AddLists<'a> {
    /// Where a task goes without a project.
    pub inbox: &'a Id,
    /// Every project.
    pub projects: &'a [Project],
    /// Every project's sections.
    pub sections: &'a [Section],
    /// Every label.
    pub labels: &'a [Label],
}

/// What is left to ask for. The error is a sentence to answer with, for a
/// request that can't be added whatever the answers.
pub fn add_asks(
    request: &AddRequest,
    lists: AddLists,
    today: NaiveDate,
) -> Result<AddAsks, String> {
    let v = values(request, lists, today)?;
    let typed = editor::parse_title(&v, lists.projects, lists.sections, today);
    if typed.content.trim().is_empty() {
        return Err(NO_NAME.to_string());
    }
    let due = request.due.trim();
    Ok(AddAsks {
        project: request.project.is_empty()
            && request.section.is_empty()
            && typed.project_id.is_none()
            && lists.projects.len() > 1,
        due: due.is_empty()
            && request.date.is_empty()
            && request.time.is_empty()
            && request.repeat.trim().is_empty()
            && typed.date.is_none(),
        due_unread: !due.is_empty() && read_due(due, today).is_none(),
        priority: request.priority.is_none() && typed.priority.is_none(),
    })
}

/// What adding `request` sends. The first line of its text that isn't empty is
/// the title, read as quick add, and what follows is the description. It goes to
/// the Inbox unless a project is given or the title names an existing one. The
/// error is a sentence to answer with.
pub fn add_plan(
    request: &AddRequest,
    lists: AddLists,
    today: NaiveDate,
) -> Result<AddPlan, String> {
    let mut v = values(request, lists, today)?;
    if let Some(when) = when(request, today)? {
        set_when(&mut v, when, lists, today);
    }
    if !editor::has_name(&v, true, lists.projects, lists.sections, today) {
        return Err(NO_NAME.to_string());
    }
    Ok(editor::add_plan(
        &v,
        lists.projects,
        lists.sections,
        lists.labels,
        today,
    ))
}

/// The request as the add card would hold it, all but its `due`.
fn values(request: &AddRequest, lists: AddLists, today: NaiveDate) -> Result<EditorValues, String> {
    let AddLists {
        inbox,
        projects,
        sections,
        labels,
    } = lists;
    let text = request.text.trim();
    let (title, rest) = text.split_once('\n').unwrap_or((text, ""));
    let mut v = EditorValues::blank(inbox.clone(), None, String::new(), Vec::new());
    v.content = title.trim().to_string();
    v.description = [rest.trim(), request.description.trim()]
        .into_iter()
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    let unknown = editor::new_names(&v, projects, sections, labels, today);
    let mut v = editor::keep_as_text(&v, &unknown, projects, sections, today);
    for pick in picks(request, projects, sections)? {
        editor::apply_pick(&mut v, &pick, true, projects, sections, today);
    }
    for key in &request.labels {
        let name = match ViewPlace::from_key(key) {
            Some(ViewPlace::Label { id }) => labels.iter().find(|l| l.id == id),
            _ => None,
        }
        .map(|l| l.name.clone())
        .ok_or("That label isn't in Keel anymore.")?;
        let typed = editor::parse_title(&v, projects, sections, today).labels;
        // Toggling one that's on already would take it off.
        let mut on = typed.iter().chain(&v.labels);
        if !on.any(|n| n.eq_ignore_ascii_case(&name)) {
            editor::toggle_label(&mut v, &name, true, projects, sections, today);
        }
    }
    Ok(v)
}

/// The place, priority and deadline a request sets, as the add card's picks.
fn picks(
    request: &AddRequest,
    projects: &[Project],
    sections: &[Section],
) -> Result<Vec<Pick>, String> {
    let mut picks = Vec::new();
    let project = match ViewPlace::from_key(&request.project) {
        _ if request.project.is_empty() => None,
        Some(ViewPlace::Project { id }) if projects.iter().any(|p| p.id == id) => Some(id),
        _ => return Err("That project isn't in Keel anymore.".to_string()),
    };
    if request.section.is_empty() {
        picks.extend(project.map(|project_id| Pick::Location {
            project_id,
            section_id: None,
        }));
    } else {
        let section = sections
            .iter()
            .find(|s| s.id.as_str() == request.section)
            .ok_or("That section isn't in Keel anymore.")?;
        if project.is_some_and(|id| id != section.project_id) {
            return Err(format!(
                "The section {} is in another project.",
                section.name
            ));
        }
        picks.push(Pick::Location {
            project_id: section.project_id.clone(),
            section_id: Some(section.id.clone()),
        });
    }
    if let Some(priority @ 1..=4) = request.priority {
        picks.push(Pick::Priority {
            value: priority.to_string(),
        });
    }
    if !request.deadline.is_empty() {
        picks.push(Pick::Deadline {
            date: request.deadline.clone(),
        });
    }
    Ok(picks)
}

/// When a task is due, as far as a request says.
#[derive(Default)]
struct When {
    date: Option<NaiveDate>,
    time: Option<NaiveTime>,
    /// In words the Repeat menu reads.
    repeat: Option<String>,
}

impl When {
    fn is_empty(&self) -> bool {
        self.date.is_none() && self.time.is_none() && self.repeat.is_none()
    }
}

/// How one says there's no date when asked for it.
const NO_DATE: [&str; 9] = [
    "no date",
    "no due date",
    "no",
    "none",
    "nope",
    "no thanks",
    "never",
    "nothing",
    "skip",
];

/// Reads a `due`: empty for "no date", and `None` when it has anything in it
/// that isn't about when.
fn read_due(text: &str, today: NaiveDate) -> Option<When> {
    // Siri may write "5 p.m.", and end with a period.
    let text = text
        .to_lowercase()
        .replace("a.m.", "am")
        .replace("p.m.", "pm");
    let text = text.trim().trim_end_matches('.');
    if NO_DATE.contains(&text) {
        return Some(When::default());
    }
    let q = quickadd::parse(text, today, &[], &[]);
    let when = [SpanKind::Date, SpanKind::Time, SpanKind::Repeat];
    if !q.content.trim().is_empty() || !q.spans.iter().all(|s| when.contains(&s.kind)) {
        return None;
    }
    if q.recurrence.is_some() {
        return Some(When {
            repeat: Some(text.to_string()),
            ..When::default()
        });
    }
    let dated = q.spans.iter().any(|s| s.kind == SpanKind::Date);
    q.date.map(|date| When {
        // A time alone reads as today's; the title may name another day.
        date: dated.then_some(date),
        time: q.time,
        repeat: None,
    })
}

/// When the request's fields say it's due, or `None` to leave it to the title.
/// The date, time and repeat fields win over `due`.
fn when(request: &AddRequest, today: NaiveDate) -> Result<Option<When>, String> {
    let (due, repeat) = (request.due.trim(), request.repeat.trim());
    let mut when = When::default();
    if !due.is_empty() {
        when = read_due(due, today).ok_or_else(|| {
            format!("Keel doesn't know the date “{due}”. Try one like “tomorrow 5 PM”.")
        })?;
    }
    when.date = NaiveDate::parse_from_str(&request.date, "%Y-%m-%d")
        .ok()
        .or(when.date);
    when.time = NaiveTime::parse_from_str(&request.time, "%H:%M")
        .ok()
        .or(when.time);
    if !repeat.is_empty() {
        if editor::read_repeat(repeat, "", today).is_none() {
            return Err(format!(
                "Keel doesn't know the repeat “{repeat}”. Try one like “every weekday”."
            ));
        }
        when.repeat = Some(repeat.to_string());
    }
    Ok((!due.is_empty() || !when.is_empty()).then_some(when))
}

/// Sets when it's due. What `when` leaves out stays as the title says: a day
/// alone keeps a typed time and repeat, and a repeat keeps a typed start. An
/// empty one takes the title's away.
fn set_when(v: &mut EditorValues, when: When, lists: AddLists, today: NaiveDate) {
    let AddLists {
        projects, sections, ..
    } = lists;
    let clock = |time: NaiveTime| time.format("%H:%M").to_string();
    let typed = editor::parse_title(v, projects, sections, today);
    // A picked day takes a typed repeat out of the title, so it's set again after.
    let typed_repeat = typed
        .spans
        .iter()
        .find(|s| s.kind == SpanKind::Repeat)
        .and_then(|s| v.content.get(s.start..s.end))
        .map(str::to_string);
    if when.is_empty() {
        let none = Pick::Date {
            date: String::new(),
            time: String::new(),
        };
        return editor::apply_pick(v, &none, true, projects, sections, today);
    }
    let date = when.date.or(typed.date).unwrap_or(today);
    let pick = Pick::Date {
        date: date.format("%Y-%m-%d").to_string(),
        time: when.time.or(typed.time).map(clock).unwrap_or_default(),
    };
    editor::apply_pick(v, &pick, true, projects, sections, today);
    if let Some(text) = when.repeat.or(typed_repeat) {
        let pick = Pick::RepeatText { text };
        editor::apply_pick(v, &pick, true, projects, sections, today);
        // Over a time in the repeat's own words.
        if let Some(time) = when.time {
            v.time = clock(time);
        }
        v.streak = v.streak || typed.streak;
        v.streak_goal = v.streak_goal.or(typed.streak_goal);
    }
}

/// A section a shortcut can pick.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct SectionChoice {
    /// Its id.
    pub id: Id,
    /// Its name.
    pub name: String,
    /// Its project's name.
    pub project: String,
}

/// The sections of the project with this [`ViewPlace::key`], or of every
/// project when it's empty.
pub fn section_choices(
    project: &str,
    projects: &[Project],
    sections: &[Section],
) -> Vec<SectionChoice> {
    let only = ViewPlace::from_key(project);
    let named = sections.iter().filter_map(|s| {
        let of = projects.iter().find(|p| p.id == s.project_id)?;
        let place = ViewPlace::Project { id: of.id.clone() };
        (project.is_empty() || only == Some(place)).then(|| SectionChoice {
            id: s.id.clone(),
            name: s.name.clone(),
            project: of.name.clone(),
        })
    });
    named.collect()
}

/// What to say once `task` is added: "Added Call mom to Family, due tomorrow
/// 5 PM."
pub fn added_line(task: &Task, projects: &[Project], today: NaiveDate) -> String {
    let project = projects
        .iter()
        .find(|p| p.id == task.project_id)
        .map_or("Keel", |p| p.name.as_str());
    let mut line = format!("Added {} to {project}", task.content);
    if let Some(date) = views::due_date_of(task) {
        line.push_str(&format!(", due {}", day_words(date, today)));
        if let Some(time) = views::due_time(task) {
            line.push_str(&format!(" {}", views::time_label(time)));
        }
    }
    line.push('.');
    line
}

/// A date mid-sentence: "tomorrow", "Friday", "4 Jan 2027".
fn day_words(date: NaiveDate, today: NaiveDate) -> String {
    let label = views::due_label(date, today);
    match (date - today).num_days() {
        -1..=1 => label.to_lowercase(),
        _ => label,
    }
}

/// How many tasks [`listed_line`] names.
const NAMED: usize = 5;

/// What a page has: "Today has 2 tasks: Call mom and Pay rent."
pub fn listed_line(page: &str, tasks: &[WidgetTask]) -> String {
    let mut names: Vec<String> = tasks.iter().take(NAMED).map(|t| t.title.clone()).collect();
    if tasks.len() > NAMED {
        names.push(format!("{} more", tasks.len() - NAMED));
    }
    let Some(last) = names.pop() else {
        return format!("{page} has no tasks.");
    };
    let listed = if names.is_empty() {
        last
    } else {
        format!("{} and {last}", names.join(", "))
    };
    let s = if tasks.len() == 1 { "" } else { "s" };
    format!("{page} has {} task{s}: {listed}.", tasks.len())
}

/// What to say once `task` is completed, or when it was `already` done. A
/// repeating task has moved on to its next date.
pub fn completed_line(task: &Task, already: bool, today: NaiveDate) -> String {
    let mut line = if already {
        format!("{} is already done.", task.content)
    } else {
        format!("Completed {}.", task.content)
    };
    if let (false, Some(next)) = (task.checked, views::due_date_of(task)) {
        line.push_str(&format!(" It's due again {}.", day_words(next, today)));
    }
    line
}

/// Which tasks a shortcut asks for. Swift writes it as JSON
/// (`TaskRequest` in `TaskActions.swift`).
#[derive(Clone, PartialEq, Eq, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum TaskRequest {
    /// A page's tasks.
    Page {
        /// [`ViewPlace::key`](crate::arrange::ViewPlace::key).
        page: String,
    },
    /// These tasks, open or done, leaving out the ones that are gone.
    Ids {
        /// Their ids.
        ids: Vec<Id>,
    },
    /// The open tasks with these words, title matches first.
    Matching {
        /// What was typed or said.
        text: String,
    },
    /// Every open task, by date and then the undated ones.
    Open,
}

/// What a shortcut gets back.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
pub struct TaskAnswer {
    /// The sentence to answer with; only a page has one.
    pub line: String,
    /// The tasks.
    pub tasks: Vec<WidgetTask>,
}

/// The actions to send once the task has its id: its streak, if it has one.
pub fn follow_ups(id: &Id, plan: &AddPlan) -> Vec<Action> {
    let mut out = editor::reminder_actions(id, &[], &plan.reminders);
    if plan.streak {
        out.push(Action::TaskSetStreak {
            id: id.clone(),
            enabled: true,
            goal: plan.streak_goal,
        });
    }
    out
}
