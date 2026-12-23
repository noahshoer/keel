//! Tasks that come from outside Keel's own screens (Apple's Shortcuts and
//! Siri): one piece of text in, read as quick add, and one sentence back.
//!
//! There is no screen to ask on, so a `#project` or `@label` that doesn't
//! exist stays text instead of being created.

use chrono::NaiveDate;

use crate::commands::Action;
use crate::editor::{self, AddPlan, EditorValues};
use crate::ids::Id;
use crate::model::{Label, Project, Section, Task};
use crate::views;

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
        let day = match (date - today).num_days() {
            // Mid-sentence, unlike on a chip.
            -1..=1 => views::due_label(date, today).to_lowercase(),
            _ => views::due_label(date, today),
        };
        line.push_str(&format!(", due {day}"));
        if let Some(time) = views::due_time(task) {
            line.push_str(&format!(" {}", views::time_label(time)));
        }
    }
    line.push('.');
    line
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
