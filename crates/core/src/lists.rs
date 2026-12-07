//! What the sidebar says about its projects, labels and filters, for the React
//! UI: the question Delete asks (what goes with it, from the tasks it has) and
//! whether a label name is taken.

use serde::{Deserialize, Serialize};

use crate::ids::Id;
use crate::model::{contains_name, Label, Section, Task};

/// What is being deleted.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DeleteTarget {
    /// A project and its tasks.
    Project {
        /// The project's id.
        id: Id,
        /// Its name.
        name: String,
    },
    /// A label, which is taken off the tasks that carry it.
    Label {
        /// Its name.
        name: String,
    },
    /// A saved filter.
    Filter {
        /// Its name.
        name: String,
    },
    /// A section, with its tasks.
    Section {
        /// The section's id.
        id: Id,
        /// Its name.
        name: String,
    },
}

/// The question Delete asks first: a bold line and what follows from it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct DeleteQuestion {
    /// The bold line, for example the name of what is being deleted.
    pub title: String,
    /// What goes with it, from the tasks it has.
    pub detail: String,
}

const FINAL: &str = "This can’t be undone.";

/// "1 task", "3 tasks".
fn many(n: usize, one: &str) -> String {
    if n == 1 {
        format!("1 {one}")
    } else {
        format!("{n} {one}s")
    }
}

/// "a", "a and b", "a, b and c".
fn and_list(items: &[String]) -> String {
    match items {
        [] => String::new(),
        [one] => one.clone(),
        [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
    }
}

/// How many of `tasks` are open and how many completed.
fn open_and_done<'a>(tasks: impl Iterator<Item = &'a Task>) -> (usize, usize) {
    tasks.fold(
        (0, 0),
        |(o, d), t| if t.checked { (o, d + 1) } else { (o + 1, d) },
    )
}

/// What goes with a project or section: "Its 3 tasks and 1 section go too.",
/// or "It has no tasks." first when there are none.
fn goes_too(open: usize, done: usize, kept: usize) -> String {
    let parts: Vec<String> = [(open, "task"), (done, "completed task"), (kept, "section")]
        .into_iter()
        .filter(|&(n, _)| n > 0)
        .map(|(n, one)| many(n, one))
        .collect();
    // One part of 1 is the only singular: "Its 1 task goes too."
    let verb = if open + done + kept == 1 {
        "goes"
    } else {
        "go"
    };
    let mut said = Vec::new();
    if open + done == 0 {
        said.push("It has no tasks.".to_string());
    }
    if !parts.is_empty() {
        said.push(format!("Its {} {verb} too.", and_list(&parts)));
    }
    said.join(" ")
}

/// The question for deleting `target`. A project takes its tasks (open and
/// completed, sub-tasks too) and its sections with it, as `ProjectDelete`
/// does; a section takes its tasks, as `SectionDelete` does; a label comes
/// off the tasks that carry it, as `LabelDelete` does.
pub fn delete_question(
    target: &DeleteTarget,
    all: &[Task],
    sections: &[Section],
) -> DeleteQuestion {
    let live = || all.iter().filter(|t| !t.is_deleted);
    let (title, said) = match target {
        DeleteTarget::Project { id, name } => {
            let (open, done) = open_and_done(live().filter(|t| &t.project_id == id));
            let kept = sections
                .iter()
                .filter(|s| &s.project_id == id && !s.is_deleted)
                .count();
            (format!("Delete “{name}”?"), goes_too(open, done, kept))
        }
        DeleteTarget::Section { id, name } => {
            let (open, done) = open_and_done(live().filter(|t| t.section_id.as_ref() == Some(id)));
            (format!("Delete section “{name}”?"), goes_too(open, done, 0))
        }
        DeleteTarget::Label { name } => {
            let n = live().filter(|t| contains_name(&t.labels, name)).count();
            let said = match n {
                0 => "No tasks have it.".to_string(),
                1 => "It comes off 1 task; the task stays.".to_string(),
                n => format!("It comes off {n} tasks; the tasks stay."),
            };
            (format!("Delete label “{name}”?"), said)
        }
        DeleteTarget::Filter { name } => (
            format!("Delete filter “{name}”?"),
            "Your tasks stay.".to_string(),
        ),
    };
    DeleteQuestion {
        title,
        detail: format!("{said} {FINAL}"),
    }
}

/// Why `name` can't be a new label's name, if it can't: quick add reads one
/// word after `@`, so a name with spaces could never be typed.
pub fn label_name_problem(name: &str) -> Option<&'static str> {
    name.trim()
        .contains(char::is_whitespace)
        .then_some("A label is one word, without spaces.")
}

/// The existing label `name` belongs to (trimmed, any case), other than
/// `except` (the label being renamed). `LabelAdd` folds such a name into it
/// and `LabelUpdate` merges into it.
pub fn existing_label(labels: &[Label], name: &str, except: Option<&Id>) -> Option<String> {
    let name = name.trim();
    if name.is_empty() {
        return None;
    }
    labels
        .iter()
        .find(|l| !l.is_deleted && Some(&l.id) != except && l.name.eq_ignore_ascii_case(name))
        .map(|l| l.name.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project_target(id: &Id) -> DeleteTarget {
        DeleteTarget::Project {
            id: id.clone(),
            name: "Home".into(),
        }
    }

    fn tasks(project: &Id, open: usize, done: usize) -> Vec<Task> {
        let mut out: Vec<Task> = (0..open)
            .map(|i| Task::new(format!("o{i}"), project.clone()))
            .collect();
        for i in 0..done {
            let mut t = Task::new(format!("d{i}"), project.clone());
            t.checked = true;
            out.push(t);
        }
        out
    }

    fn detail(target: &DeleteTarget, all: &[Task], sections: &[Section]) -> String {
        delete_question(target, all, sections).detail
    }

    #[test]
    fn a_project_counts_open_and_completed_tasks_and_sections() {
        let p = Id::from("P");
        let q = delete_question(
            &project_target(&p),
            &tasks(&p, 3, 1),
            &[Section::new(p.clone(), "S", 0)],
        );
        assert_eq!(q.title, "Delete “Home”?");
        assert_eq!(
            q.detail,
            "Its 3 tasks, 1 completed task and 1 section go too. This can’t be undone."
        );
    }

    #[test]
    fn one_thing_goes() {
        let p = Id::from("P");
        assert_eq!(
            detail(&project_target(&p), &tasks(&p, 1, 0), &[]),
            "Its 1 task goes too. This can’t be undone."
        );
        assert_eq!(
            detail(&project_target(&p), &tasks(&p, 0, 2), &[]),
            "Its 2 completed tasks go too. This can’t be undone."
        );
    }

    #[test]
    fn an_empty_project_says_so() {
        let p = Id::from("P");
        assert_eq!(
            detail(&project_target(&p), &[], &[]),
            "It has no tasks. This can’t be undone."
        );
        assert_eq!(
            detail(
                &project_target(&p),
                &[],
                &[
                    Section::new(p.clone(), "S", 0),
                    Section::new(p.clone(), "T", 1)
                ]
            ),
            "It has no tasks. Its 2 sections go too. This can’t be undone."
        );
    }

    #[test]
    fn only_this_projects_live_tasks_and_sections_count() {
        let p = Id::from("P");
        let other = Id::from("O");
        let mut all = tasks(&p, 2, 0);
        let mut sub = Task::new("sub", p.clone());
        sub.parent_id = Some(all[0].id.clone());
        all.push(sub);
        let mut gone = Task::new("gone", p.clone());
        gone.is_deleted = true;
        all.push(gone);
        all.extend(tasks(&other, 4, 4));
        let mut old = Section::new(p.clone(), "old", 1);
        old.is_deleted = true;
        let sections = [old, Section::new(other.clone(), "theirs", 0)];
        assert_eq!(
            detail(&project_target(&p), &all, &sections),
            "Its 3 tasks go too. This can’t be undone."
        );
    }

    #[test]
    fn a_label_comes_off_its_tasks() {
        let p = Id::from("P");
        let mut all = tasks(&p, 3, 1);
        all[0].labels = vec!["errand".into()];
        all[1].labels = vec!["Errand".into(), "home".into()];
        all[3].labels = vec!["errand".into()];
        let label = DeleteTarget::Label {
            name: "errand".into(),
        };
        let q = delete_question(&label, &all, &[]);
        assert_eq!(q.title, "Delete label “errand”?");
        assert_eq!(
            q.detail,
            "It comes off 3 tasks; the tasks stay. This can’t be undone."
        );
        all[1].labels.clear();
        all[3].labels.clear();
        assert_eq!(
            detail(&label, &all, &[]),
            "It comes off 1 task; the task stays. This can’t be undone."
        );
        assert_eq!(
            detail(&label, &[], &[]),
            "No tasks have it. This can’t be undone."
        );
    }

    #[test]
    fn a_filter_leaves_tasks_alone() {
        let q = delete_question(
            &DeleteTarget::Filter {
                name: "Important".into(),
            },
            &[],
            &[],
        );
        assert_eq!(q.title, "Delete filter “Important”?");
        assert_eq!(q.detail, "Your tasks stay. This can’t be undone.");
    }

    #[test]
    fn existing_label_matches_trimmed_any_case() {
        let errand = Label::new("errand");
        let labels = [Label::new("home"), errand.clone()];
        assert_eq!(
            existing_label(&labels, " Errand ", None),
            Some("errand".into())
        );
        assert_eq!(existing_label(&labels, "errands", None), None);
        assert_eq!(existing_label(&labels, "  ", None), None);
        assert_eq!(existing_label(&labels, "ERRAND", Some(&errand.id)), None);
    }

    #[test]
    fn a_label_name_is_one_word() {
        assert_eq!(
            label_name_problem("waiting on"),
            Some("A label is one word, without spaces.")
        );
        assert_eq!(label_name_problem(" home "), None);
        assert_eq!(label_name_problem(""), None);
    }

    #[test]
    fn deleted_labels_are_free() {
        let mut gone = Label::new("errand");
        gone.is_deleted = true;
        assert_eq!(existing_label(&[gone], "errand", None), None);
    }

    fn section_target(s: &Section) -> DeleteTarget {
        DeleteTarget::Section {
            id: s.id.clone(),
            name: "Errands".into(),
        }
    }

    /// `open` and `done` tasks in section `s`.
    fn in_section(s: &Section, open: usize, done: usize) -> Vec<Task> {
        let mut out = tasks(&s.project_id, open, done);
        for t in &mut out {
            t.section_id = Some(s.id.clone());
        }
        out
    }

    #[test]
    fn a_section_counts_its_open_and_completed_tasks() {
        let s = Section::new(Id::from("P"), "Errands", 0);
        let q = delete_question(&section_target(&s), &in_section(&s, 3, 1), &[]);
        assert_eq!(q.title, "Delete section “Errands”?");
        assert_eq!(
            q.detail,
            "Its 3 tasks and 1 completed task go too. This can’t be undone."
        );
    }

    #[test]
    fn a_section_with_one_task() {
        let s = Section::new(Id::from("P"), "Errands", 0);
        assert_eq!(
            detail(&section_target(&s), &in_section(&s, 1, 0), &[]),
            "Its 1 task goes too. This can’t be undone."
        );
    }

    #[test]
    fn an_empty_section_says_so_and_counts_only_its_own_live_tasks() {
        let s = Section::new(Id::from("P"), "Errands", 0);
        let other = Section::new(Id::from("P"), "Errands", 1);
        let mut all = in_section(&other, 2, 1);
        all.extend(tasks(&s.project_id, 2, 0));
        let mut gone = in_section(&s, 1, 0);
        gone[0].is_deleted = true;
        all.extend(gone);
        assert_eq!(
            detail(&section_target(&s), &all, &[s.clone(), other]),
            "It has no tasks. This can’t be undone."
        );
    }
}
