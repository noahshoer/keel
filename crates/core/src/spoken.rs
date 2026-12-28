//! Tasks that come from outside Keel's own screens (Apple's Shortcuts and
//! Siri): one piece of text in, read as quick add, and one sentence back.
//!
//! There is no screen to ask on, so a `#project` or `@label` that doesn't
//! exist stays text instead of being created.

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::commands::Action;
use crate::editor::{self, AddPlan, EditorValues};
use crate::ids::Id;
use crate::model::{Label, Project, Section, Task};
use crate::views;
use crate::widget::WidgetTask;

/// Said when there's nothing to name the task by (empty, or only "tomorrow").
pub const NO_NAME: &str = "Say what the task is, not only when.";

/// What adding `text` as a task sends: the first line that isn't empty is the
/// title, read as quick add, and what follows is the description. It goes to
/// the Inbox unless the title names an existing project. `None` when the title
/// has no name besides its phrases.
pub fn add_plan(
    text: &str,
    inbox: &Id,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
    today: NaiveDate,
) -> Option<AddPlan> {
    let text = text.trim();
    let (title, rest) = text.split_once('\n').unwrap_or((text, ""));
    let mut v = EditorValues::blank(inbox.clone(), None, String::new(), Vec::new());
    v.content = title.trim().to_string();
    v.description = rest.trim().to_string();
    let unknown = editor::new_names(&v, projects, sections, labels, today);
    let v = editor::keep_as_text(&v, &unknown, projects, sections, today);
    editor::has_name(&v, true, projects, sections, today)
        .then(|| editor::add_plan(&v, projects, sections, labels, today))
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
