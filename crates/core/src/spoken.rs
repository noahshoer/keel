//! Tasks that come from outside Keel's own screens (Apple's Shortcuts and
//! Siri): one piece of text in, read as quick add, with fields for what a
//! shortcut sets apart from it, and one sentence back.
//!
//! There is no screen to ask on, so a `#project` or `@label` that doesn't
//! exist stays text instead of being created.

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::arrange::ViewPlace;
use crate::commands::Action;
use crate::editor::{self, AddPlan, EditorValues, Pick};
use crate::ids::Id;
use crate::model::{Label, Project, Section, Task};
use crate::quickadd::SpanKind;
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
    /// The labels' [`ViewPlace::key`]s, on top of the ones in the text.
    pub labels: Vec<String>,
    /// `YYYY-MM-DD`.
    pub date: String,
    /// `HH:MM`. Without a date here or in the text it's today's.
    pub time: String,
    /// `YYYY-MM-DD`.
    pub deadline: String,
    /// 1 (highest) to 4 (none).
    pub priority: Option<u8>,
    /// A repeat as the Repeat menu reads it: "every weekday". It starts on the
    /// first day it lands on from the date.
    pub repeat: String,
}

/// What adding `request` sends. The first line of its text that isn't empty is
/// the title, read as quick add, and what follows is the description. It goes to
/// the Inbox unless a project is given or the title names an existing one. The
/// error is a sentence to answer with.
pub fn add_plan(
    request: &AddRequest,
    inbox: &Id,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
    today: NaiveDate,
) -> Result<AddPlan, String> {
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
    for pick in place_picks(request, projects)? {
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
        let on = typed.iter().chain(&v.labels);
        // Toggling one that's on already would take it off.
        if !on.into_iter().any(|n| n.eq_ignore_ascii_case(&name)) {
            editor::toggle_label(&mut v, &name, true, projects, sections, today);
        }
    }
    set_when(&mut v, request, projects, sections, today)?;
    if !editor::has_name(&v, true, projects, sections, today) {
        return Err(NO_NAME.to_string());
    }
    Ok(editor::add_plan(&v, projects, sections, labels, today))
}

/// The project, priority and deadline a request sets, as the add card's picks.
fn place_picks(request: &AddRequest, projects: &[Project]) -> Result<Vec<Pick>, String> {
    let mut picks = Vec::new();
    if !request.project.is_empty() {
        let project_id = match ViewPlace::from_key(&request.project) {
            Some(ViewPlace::Project { id }) if projects.iter().any(|p| p.id == id) => id,
            _ => return Err("That project isn't in Keel anymore.".to_string()),
        };
        picks.push(Pick::Location {
            project_id,
            section_id: None,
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

/// Sets the request's date, time and repeat. What it leaves out stays as the
/// title says: a date alone keeps a typed time and repeat, and a repeat alone
/// keeps a typed date.
fn set_when(
    v: &mut EditorValues,
    request: &AddRequest,
    projects: &[Project],
    sections: &[Section],
    today: NaiveDate,
) -> Result<(), String> {
    let asked = request.repeat.trim();
    if request.date.is_empty() && request.time.is_empty() && asked.is_empty() {
        return Ok(());
    }
    let typed = editor::parse_title(v, projects, sections, today);
    // A picked day takes a typed repeat out of the title, so it's set again after.
    let typed_repeat = typed
        .spans
        .iter()
        .find(|s| s.kind == SpanKind::Repeat)
        .and_then(|s| v.content.get(s.start..s.end))
        .map(str::to_string);
    let (streak, streak_goal) = (typed.streak, typed.streak_goal);
    let date = match (request.date.is_empty(), typed.date) {
        (false, _) => request.date.clone(),
        (true, Some(date)) => date.format("%Y-%m-%d").to_string(),
        (true, None) => today.format("%Y-%m-%d").to_string(),
    };
    let typed_time = typed.time.map(|t| t.format("%H:%M").to_string());
    let time = if request.time.is_empty() {
        typed_time.unwrap_or_default()
    } else {
        request.time.clone()
    };
    let mut pick = |p: Pick| editor::apply_pick(v, &p, true, projects, sections, today);
    pick(Pick::Date { date, time });
    let repeat = if asked.is_empty() {
        typed_repeat
    } else {
        Some(asked.to_string())
    };
    if let Some(text) = repeat {
        if editor::read_repeat(&text, &v.date, today).is_none() {
            return Err(format!(
                "Keel doesn't know the repeat “{text}”. Try one like “every weekday”."
            ));
        }
        editor::apply_pick(
            v,
            &Pick::RepeatText { text },
            true,
            projects,
            sections,
            today,
        );
        // Over a time in the repeat's own text.
        if !request.time.is_empty() {
            v.time = request.time.clone();
        }
        v.streak = v.streak || streak;
        v.streak_goal = v.streak_goal.or(streak_goal);
    }
    Ok(())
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
