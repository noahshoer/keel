//! What the task view shows, as data: the fields card's layout, the data one
//! level renders, for the React UI.

use chrono::NaiveDate;
use serde::Serialize;

use crate::editor::{location_text, EditorValues};
use crate::ids::Id;
use crate::model::{Project, Section, Task};
use crate::search;
use crate::views::{self, Progress};

/// The fields card's rows, in their fixed order. Repeat lives in Date's row.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum Field {
    /// The description.
    Description,
    /// The due date, with its repeat.
    Date,
    /// The deadline.
    Deadline,
    /// The priority.
    Priority,
    /// The labels.
    Labels,
    /// The reminders.
    Reminders,
    /// The project, and section if any.
    Location,
}

const ORDER: [Field; 7] = [
    Field::Description,
    Field::Date,
    Field::Reminders,
    Field::Deadline,
    Field::Priority,
    Field::Location,
    Field::Labels,
];

/// A dotted pill for something without a value.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(tag = "kind", content = "field")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub enum Missing {
    /// A field with no value.
    Field(Field),
    /// Only while the task doesn't repeat; a rule shows in Date's row.
    Repeat,
    /// Only while the task repeats and keeps no streak.
    Streak,
}

impl Missing {
    /// The pill's text, for example `+ Description`.
    pub fn label(&self) -> &'static str {
        match self {
            Missing::Field(Field::Description) => "+ Description",
            Missing::Field(Field::Date) => "+ Date",
            Missing::Field(Field::Deadline) => "+ Deadline",
            Missing::Field(Field::Priority) => "+ Priority",
            Missing::Field(Field::Labels) => "+ Labels",
            Missing::Field(Field::Reminders) => "+ Reminders",
            Missing::Field(Field::Location) => "+ Project",
            Missing::Repeat => "+ Repeat",
            Missing::Streak => "+ Streak",
        }
    }
}

fn is_set(f: Field, v: &EditorValues, inbox_id: &Id) -> bool {
    match f {
        Field::Description => !v.description.trim().is_empty(),
        // A repeat with no date yet still belongs to the date row.
        Field::Date => !v.date.is_empty() || !v.time.is_empty() || v.repeat != "none",
        Field::Deadline => !v.deadline.is_empty(),
        Field::Priority => v.priority != "4",
        Field::Labels => !v.labels.is_empty(),
        Field::Reminders => !v.reminders.is_empty(),
        // An Inbox task with no section has nowhere to show; anywhere else does.
        Field::Location => &v.project_id != inbox_id || v.section_id.is_some(),
    }
}

/// A missing field's pill: what it adds and the text it shows.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct MissingPill {
    /// What the pill adds.
    pub missing: Missing,
    /// The pill's text.
    pub label: String,
}

/// The fields card: set fields as rows, missing ones as pills.
#[derive(Clone, PartialEq, Eq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FieldLayout {
    /// The fields that have a value, in the card's order.
    pub fields: Vec<Field>,
    /// The fields without one, as pills, in the same order.
    pub missing: Vec<MissingPill>,
}

/// The set fields in order, then the missing ones in the same order, with
/// Repeat right after Date, or Streak there once the task repeats. `streak`
/// is whether it keeps one already (its row isn't one of the fields).
pub fn field_layout(v: &EditorValues, streak: bool, inbox_id: &Id) -> FieldLayout {
    let mut fields = Vec::new();
    let mut missing = Vec::new();
    let mut pill = |m: Missing| {
        missing.push(MissingPill {
            missing: m,
            label: m.label().to_string(),
        })
    };
    for f in ORDER {
        if is_set(f, v, inbox_id) {
            fields.push(f);
        } else {
            pill(Missing::Field(f));
        }
        if f == Field::Date {
            if v.repeat == "none" {
                pill(Missing::Repeat);
            } else if !streak {
                pill(Missing::Streak);
            }
        }
    }
    FieldLayout { fields, missing }
}

/// A direct sub-task in the view.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SubtaskLine {
    /// The sub-task.
    pub task: Task,
    /// Its own sub-task counts, if it has counted sub-tasks.
    pub progress: Option<Progress>,
    /// See [`views::is_done`].
    pub done: bool,
}

/// Everything one level of the view renders.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct TaskDetail {
    /// The task.
    pub task: Task,
    /// Its parent, if it is a sub-task.
    pub parent: Option<Task>,
    /// Its sub-task counts, if it has counted sub-tasks.
    pub progress: Option<Progress>,
    /// See [`views::is_done`].
    pub done: bool,
    /// Direct sub-tasks in child order; done ones only when `show_completed`.
    pub visible: Vec<SubtaskLine>,
    /// It has a sub-task, done or not.
    pub has_subtasks: bool,
    /// It has a done sub-task, so there is something to show or hide.
    pub has_completed: bool,
}

/// What the view of task `id` renders, from every task in `all`; `None` when the task isn't there. Done sub-tasks are listed only with `show_completed`.
pub fn detail(id: &Id, all: &[Task], show_completed: bool, today: NaiveDate) -> Option<TaskDetail> {
    let task = all.iter().find(|t| &t.id == id)?.clone();
    let parent = task
        .parent_id
        .as_ref()
        .and_then(|p| all.iter().find(|t| &t.id == p))
        .cloned();
    let children = views::children(id, all);
    let has_subtasks = !children.is_empty();
    let has_completed = children.iter().any(|c| views::is_done(c, today));
    let visible = children
        .into_iter()
        .map(|c| SubtaskLine {
            task: c.clone(),
            progress: views::progress(&c.id, all, today),
            done: views::is_done(c, today),
        })
        .filter(|line| show_completed || !line.done)
        .collect();
    Some(TaskDetail {
        progress: views::progress(id, all, today),
        done: views::is_done(&task, today),
        task,
        parent,
        visible,
        has_subtasks,
        has_completed,
    })
}

/// One task the "Make sub-task of…" list offers.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ParentChoice {
    /// The task to go under.
    pub id: Id,
    /// Its title.
    pub content: String,
    /// Where it is: its project and section, then its parent's title when it
    /// is a sub-task itself.
    pub place: String,
}

/// Whether `candidate` is offered as a new parent for `task`: an open task
/// other than its parent, and not the task or anything below it. A completed
/// one is left out, since the task would be tucked inside something finished.
fn offers_parent(task: &Task, candidate: &Task, all: &[Task], today: NaiveDate) -> bool {
    !candidate.is_deleted
        && !views::is_done(candidate, today)
        && task.parent_id.as_ref() != Some(&candidate.id)
        // The candidate and its ancestors: the task among them would be a loop.
        && !views::chain(&candidate.id, all).contains(&task.id)
}

/// The tasks task `id` can go under whose title has every word of `query`:
/// those in its own project first, then by project and title.
pub fn parent_choices(
    id: &Id,
    query: &str,
    all: &[Task],
    projects: &[Project],
    sections: &[Section],
    today: NaiveDate,
) -> Vec<ParentChoice> {
    let Some(task) = all.iter().find(|t| &t.id == id) else {
        return Vec::new();
    };
    let words = search::words(query);
    let mut offered: Vec<&Task> = all
        .iter()
        .filter(|c| search::rank(c, &words) == 0 && offers_parent(task, c, all, today))
        .collect();
    offered.sort_by_cached_key(|c| {
        (
            c.project_id != task.project_id,
            projects.iter().position(|p| p.id == c.project_id),
            c.content.to_lowercase(),
        )
    });
    offered
        .into_iter()
        .map(|c| {
            let mut place = location_text(&c.project_id, c.section_id.as_ref(), projects, sections);
            let parent = c.parent_id.as_ref();
            if let Some(p) = parent.and_then(|p| all.iter().find(|t| &t.id == p)) {
                place = format!("{place} · {}", p.content);
            }
            ParentChoice {
                id: c.id.clone(),
                content: c.content.clone(),
                place,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The titles offered as a new parent for `of`.
    fn offered(of: &str, query: &str, all: &[Task]) -> Vec<String> {
        let today = NaiveDate::from_ymd_opt(2026, 12, 7).unwrap();
        parent_choices(&id(of), query, all, &[], &[], today)
            .into_iter()
            .map(|c| c.content)
            .collect()
    }

    #[test]
    fn offers_neither_itself_its_sub_tree_nor_its_parent() {
        let all = [
            task("top", None, 0),
            task("moving", Some("top"), 0),
            task("child", Some("moving"), 0),
            task("grandchild", Some("child"), 0),
            task("sibling", Some("top"), 0),
            task("other", None, 0),
        ];
        assert_eq!(offered("moving", "", &all), ["other", "sibling"]);
    }

    #[test]
    fn offers_no_completed_or_deleted_task() {
        let mut done = task("done", None, 0);
        done.checked = true;
        let mut gone = task("gone", None, 0);
        gone.is_deleted = true;
        let all = [task("moving", None, 0), done, gone, task("open", None, 0)];
        assert_eq!(offered("moving", "", &all), ["open"]);
    }

    #[test]
    fn offers_titles_matching_every_word() {
        let all = [
            task("moving", None, 0),
            task("pack for Boston", None, 0),
            task("pack lunch", None, 0),
        ];
        assert_eq!(offered("moving", "bos pa", &all), ["pack for Boston"]);
    }

    fn id(s: &str) -> Id {
        Id::from(s)
    }

    fn task(s: &str, parent: Option<&str>, order: i64) -> Task {
        let mut t = Task::new(s, id("proj"));
        t.id = id(s);
        t.parent_id = parent.map(id);
        t.child_order = order;
        t
    }

    fn inbox() -> Id {
        Id::from("P-IN")
    }

    fn kinds(pills: &[MissingPill]) -> Vec<Missing> {
        pills.iter().map(|p| p.missing).collect()
    }

    /// Description, date, priority and labels set; an Inbox task with no section.
    fn fixture() -> EditorValues {
        let mut v = EditorValues::blank(inbox(), None, "2026-10-24".into(), vec!["travel".into()]);
        v.content = "Pack for Boston".into();
        v.description = "Leave Friday after work".into();
        v.priority = "2".into();
        v
    }

    #[test]
    fn layout_fixed_order() {
        let FieldLayout { fields, missing } = field_layout(&fixture(), false, &inbox());
        assert_eq!(
            fields,
            vec![
                Field::Description,
                Field::Date,
                Field::Priority,
                Field::Labels
            ]
        );
        assert_eq!(
            kinds(&missing),
            vec![
                Missing::Repeat,
                Missing::Field(Field::Reminders),
                Missing::Field(Field::Deadline),
                Missing::Field(Field::Location),
            ]
        );
    }

    #[test]
    fn layout_runs_date_reminders_deadline_priority_project_labels() {
        let mut v = EditorValues::blank(Id::from("P"), None, "2026-11-01".into(), vec!["a".into()]);
        v.deadline = "2026-11-02".into();
        v.priority = "1".into();
        v.reminders = vec![crate::editor::ReminderDraft {
            id: None,
            minute_offset: Some(0),
            at: None,
        }];
        assert_eq!(
            field_layout(&v, false, &inbox()).fields,
            vec![
                Field::Date,
                Field::Reminders,
                Field::Deadline,
                Field::Priority,
                Field::Location,
                Field::Labels
            ]
        );
    }

    #[test]
    fn a_repeating_task_without_a_streak_offers_one_where_repeat_was() {
        let mut v = fixture();
        v.repeat = "daily".into();
        let layout = field_layout(&v, false, &inbox());
        assert_eq!(layout.missing[0].missing, Missing::Streak);
        assert_eq!(layout.missing[0].label, "+ Streak");
        assert!(!kinds(&layout.missing).contains(&Missing::Repeat));
        // One that's kept already isn't offered again.
        let kept = field_layout(&v, true, &inbox());
        assert!(!kinds(&kept.missing).contains(&Missing::Streak));
    }

    #[test]
    fn no_repeat_offers_no_streak() {
        let layout = field_layout(&fixture(), false, &inbox());
        assert!(!kinds(&layout.missing).contains(&Missing::Streak));
    }

    #[test]
    fn an_inbox_tasks_pill_says_project() {
        let v = EditorValues::blank(inbox(), None, String::new(), vec![]);
        let layout = field_layout(&v, false, &inbox());
        let pill = layout
            .missing
            .iter()
            .find(|p| p.missing == Missing::Field(Field::Location))
            .unwrap();
        assert_eq!(pill.label, "+ Project");
    }

    #[test]
    fn layout_location_row_outside_inbox() {
        let mut v = fixture();
        v.project_id = Id::from("X");
        let FieldLayout { fields, missing } = field_layout(&v, false, &inbox());
        assert!(fields.contains(&Field::Location));
        assert!(!kinds(&missing).contains(&Missing::Field(Field::Location)));
        // A section in the Inbox counts too.
        let mut s = fixture();
        s.section_id = Some(Id::from("S"));
        assert!(field_layout(&s, false, &inbox())
            .fields
            .contains(&Field::Location));
    }

    #[test]
    fn layout_repeat_inside_date() {
        let mut v = fixture();
        v.repeat = "weekly".into();
        let FieldLayout { fields, missing } = field_layout(&v, false, &inbox());
        assert!(fields.contains(&Field::Date));
        assert!(!kinds(&missing).contains(&Missing::Repeat));
    }

    #[test]
    fn layout_repeat_counts_as_date() {
        let mut v = fixture();
        v.date = String::new();
        v.repeat = "weekly".into();
        let FieldLayout { fields, missing } = field_layout(&v, false, &inbox());
        assert!(fields.contains(&Field::Date));
        assert!(!kinds(&missing).contains(&Missing::Field(Field::Date)));
        assert!(!kinds(&missing).contains(&Missing::Repeat));
    }

    #[test]
    fn newly_set_field_lands_in_order() {
        let mut v = fixture();
        v.deadline = "2026-10-30".into();
        let FieldLayout { fields, missing } = field_layout(&v, false, &inbox());
        assert_eq!(
            fields,
            vec![
                Field::Description,
                Field::Date,
                Field::Deadline,
                Field::Priority,
                Field::Labels
            ]
        );
        assert!(!kinds(&missing).contains(&Missing::Field(Field::Deadline)));
    }

    #[test]
    fn empty_description_whitespace_is_missing() {
        let mut v = fixture();
        v.description = "  ".into();
        let FieldLayout { fields, missing } = field_layout(&v, false, &inbox());
        assert!(!fields.contains(&Field::Description));
        assert_eq!(
            kinds(&missing).first(),
            Some(&Missing::Field(Field::Description))
        );
    }

    #[test]
    fn pill_labels() {
        let all = [
            (Missing::Field(Field::Description), "+ Description"),
            (Missing::Field(Field::Date), "+ Date"),
            (Missing::Field(Field::Deadline), "+ Deadline"),
            (Missing::Field(Field::Priority), "+ Priority"),
            (Missing::Field(Field::Labels), "+ Labels"),
            (Missing::Field(Field::Reminders), "+ Reminders"),
            (Missing::Repeat, "+ Repeat"),
            (Missing::Field(Field::Location), "+ Project"),
        ];
        for (m, text) in all {
            assert!(m.label().starts_with("+ "));
            assert_eq!(m.label(), text);
        }
    }

    #[test]
    fn detail_hides_completed_unless_shown() {
        let mut c = task("C", Some("P"), 0);
        c.checked = true;
        let all = vec![task("P", None, 0), task("S", Some("P"), 1), c];
        let hidden = detail(&id("P"), &all, false, some_day()).unwrap();
        let ids: Vec<_> = hidden.visible.iter().map(|r| r.task.id.clone()).collect();
        assert_eq!(ids, vec![id("S")]);
        let shown = detail(&id("P"), &all, true, some_day()).unwrap();
        let ids: Vec<_> = shown.visible.iter().map(|r| r.task.id.clone()).collect();
        assert_eq!(ids, vec![id("C"), id("S")]);
    }

    #[test]
    fn detail_has_subtasks_counts_done_ones_too() {
        let mut c = task("C", Some("P"), 0);
        c.checked = true;
        let all = vec![task("P", None, 0), c, task("L", None, 1)];
        assert!(
            detail(&id("P"), &all, false, some_day())
                .unwrap()
                .has_subtasks
        );
        assert!(
            !detail(&id("L"), &all, false, some_day())
                .unwrap()
                .has_subtasks
        );
    }

    #[test]
    fn detail_has_completed_only_with_a_done_subtask() {
        let has = |all: &[Task]| {
            detail(&id("P"), all, false, some_day())
                .unwrap()
                .has_completed
        };
        let open = vec![task("P", None, 0), task("S", Some("P"), 1)];
        assert!(!has(&open));
        let mut c = task("C", Some("P"), 0);
        c.checked = true;
        assert!(has(&[task("P", None, 0), c]));
    }

    fn some_day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 11, 3).unwrap()
    }

    fn repeats(mut t: Task, date: &str) -> Task {
        t.due = Some(crate::model::Due {
            is_recurring: true,
            ..crate::model::Due::new(date, "every day")
        });
        t
    }

    #[test]
    fn a_repeating_sub_task_completed_today_shows_as_completed() {
        let mut completed = repeats(task("Done", Some("P"), 1), "2026-11-04");
        completed.last_completion = Some(crate::model::LastCompletion {
            moved_to: "2026-11-04".into(),
            date: "2026-11-03".into(),
            streak_current: 0,
            streak_best: 0,
            streak_last_period: None,
            moved_from: None,
            completed_on: None,
        });
        let all = vec![
            repeats(task("P", None, 0), "2026-11-03"),
            repeats(task("Due", Some("P"), 0), "2026-11-03"),
            completed,
        ];
        let hidden = detail(&id("P"), &all, false, some_day()).unwrap();
        let ids: Vec<_> = hidden.visible.iter().map(|r| r.task.id.clone()).collect();
        assert_eq!(ids, vec![id("Due")]);
        assert!(!hidden.visible[0].done);
        let shown = detail(&id("P"), &all, true, some_day()).unwrap();
        let done: Vec<_> = shown
            .visible
            .iter()
            .map(|r| (r.task.id.clone(), r.done))
            .collect();
        assert_eq!(done, vec![(id("Due"), false), (id("Done"), true)]);
        assert_eq!(hidden.progress, Some(Progress { done: 1, total: 2 }));
        assert!(detail(&id("Done"), &all, false, some_day()).unwrap().done);
        assert!(!detail(&id("Due"), &all, false, some_day()).unwrap().done);
    }

    #[test]
    fn a_checked_sub_task_is_done() {
        let mut c = task("C", Some("P"), 0);
        c.checked = true;
        let all = vec![task("P", None, 0), c];
        assert!(detail(&id("P"), &all, true, some_day()).unwrap().visible[0].done);
    }

    #[test]
    fn detail_reflects_reloaded_tasks() {
        let before = vec![
            task("P", None, 0),
            task("C", Some("P"), 0),
            task("S", Some("P"), 1),
        ];
        assert_eq!(
            detail(&id("P"), &before, false, some_day())
                .unwrap()
                .progress,
            Some(Progress { done: 0, total: 2 })
        );
        let mut after = before.clone();
        after[1].checked = true;
        assert_eq!(
            detail(&id("P"), &after, false, some_day())
                .unwrap()
                .progress,
            Some(Progress { done: 1, total: 2 })
        );
    }

    #[test]
    fn detail_none_for_missing() {
        assert!(detail(&id("X"), &[task("A", None, 0)], false, some_day()).is_none());
    }

    #[test]
    fn detail_has_parent() {
        let all = vec![task("P", None, 0), task("C", Some("P"), 0)];
        let d = detail(&id("C"), &all, false, some_day()).unwrap();
        assert_eq!(d.parent.unwrap().id, id("P"));
        assert!(detail(&id("P"), &all, false, some_day())
            .unwrap()
            .parent
            .is_none());
    }

    #[test]
    fn visible_rows_carry_their_own_progress() {
        let all = vec![
            task("P", None, 0),
            task("C", Some("P"), 0),
            task("G", Some("C"), 0),
        ];
        let d = detail(&id("P"), &all, false, some_day()).unwrap();
        assert_eq!(d.visible[0].progress, Some(Progress { done: 0, total: 1 }));
    }

    #[test]
    fn missing_serializes_tagged() {
        assert_eq!(
            serde_json::to_string(&Missing::Repeat).unwrap(),
            r#"{"kind":"Repeat"}"#
        );
        assert_eq!(
            serde_json::to_string(&Missing::Field(Field::Deadline)).unwrap(),
            r#"{"kind":"Field","field":"Deadline"}"#
        );
    }

    #[test]
    fn completed_elsewhere_still_has_detail() {
        let mut a = task("A", None, 0);
        a.checked = true;
        assert!(
            detail(&id("A"), &[a], false, some_day())
                .unwrap()
                .task
                .checked
        );
    }
}
