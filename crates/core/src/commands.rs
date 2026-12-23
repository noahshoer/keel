//! Everything that changes the data: an [`Action`] in a [`Command`], applied to
//! a [`Repository`] by [`apply_at`], idempotent by `uuid`.

use std::collections::HashMap;

use chrono::{Local, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

use crate::arrange::{Arrangement, PlacedArrangement, ViewPlace};
use crate::ids::Id;
use crate::lists::label_name_problem;
use crate::model::{
    contains_name, parse_ymd, parse_ymd_prefix, ymd, DayCompletions, Due, Filter, Label,
    LastCompletion, Priority, Project, Reminder, Section, Task,
};
use crate::postpone::{self, Postponed};
use crate::recurrence::Recurrence;
use crate::repository::{RepoError, Repository};
use crate::streak;
use crate::views;

/// The result of applying a command: any temp-id → real-id mappings created.
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ApplyResult {
    /// Each `temp_id` a command carried, mapped to the id of what it created.
    pub id_mapping: HashMap<String, Id>,
    /// Parents a sub-task's completion completed with it, nearest first.
    #[serde(default)]
    pub auto_completed: Vec<Id>,
    /// What a `TaskDelete` removed, for `TaskRestore` to bring back; empty
    /// after any other command.
    #[serde(default)]
    pub deleted: Deleted,
    /// What a `TaskPostpone` changed, for `TaskUndoPostpone` to put back;
    /// `None` after any other command, and when nothing moved.
    #[serde(default)]
    pub postponed: Option<Postponed>,
}

/// The rows one `TaskDelete` removed. Anything already deleted before it isn't
/// listed, so an undo doesn't bring that back too.
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Deleted {
    /// The task and its sub-tasks, each parent before its children.
    pub task_ids: Vec<Id>,
    /// Their reminders.
    pub reminder_ids: Vec<Id>,
}

/// A single mutation. Carries a client `uuid` (idempotency) and, for creates,
/// a `temp_id` that later commands/UI can resolve via `ApplyResult`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export, optional_fields = nullable))]
pub struct Command {
    /// A client-generated unique id. The command log applies each `uuid` once.
    pub uuid: String,
    /// For creates: a placeholder the caller uses until [`ApplyResult::id_mapping`] gives the real id.
    #[serde(default)]
    pub temp_id: Option<String>,
    /// What to do.
    pub action: Action,
}

/// A due-date edit. `date` is `YYYY-MM-DD` (or a datetime); with only a
/// `recurrence`, the first occurrence on/after today is used; both `None`
/// clears the due.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export, optional_fields = nullable))]
pub struct DueEdit {
    /// The new date, `YYYY-MM-DD` or a datetime.
    #[serde(default)]
    pub date: Option<String>,
    /// The new repeat rule.
    #[serde(default)]
    pub recurrence: Option<Recurrence>,
    /// The repeat's last day: `None` keeps the task's end while the rule stays
    /// the same, `Some("")` clears it.
    #[serde(default)]
    pub until: Option<String>,
}

/// Everything that can change the data. Serialized into the command log, so
/// variants are only ever added and an existing shape never changes; new fields
/// are `#[serde(default)]`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export, optional_fields = nullable))]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Action {
    /// Add a task. Only `content` and `project_id` are required.
    TaskAdd {
        /// The title.
        content: String,
        /// The project it goes in.
        project_id: Id,
        /// Free text under the title.
        #[serde(default)]
        description: Option<String>,
        /// Its priority; none when omitted.
        #[serde(default)]
        priority: Option<Priority>,
        /// When it is due. With `recurrence` as well, the date is the first occurrence.
        #[serde(default)]
        due: Option<Due>,
        /// Label names (not ids).
        #[serde(default)]
        labels: Option<Vec<String>>,
        /// Makes it a sub-task of this task.
        #[serde(default)]
        parent_id: Option<Id>,
        /// Puts it in this section of the project.
        #[serde(default)]
        section_id: Option<Id>,
        /// Makes the task recurring. With no `due`, the first occurrence is
        /// the first scheduled day on or after today.
        #[serde(default)]
        recurrence: Option<Recurrence>,
        /// "Must be done by" date (`YYYY-MM-DD`), separate from the due.
        #[serde(default)]
        deadline: Option<String>,
    },
    /// Patch a task: every field is optional; omitted fields are unchanged.
    TaskUpdate {
        /// The task to change.
        id: Id,
        /// A new title.
        #[serde(default)]
        content: Option<String>,
        /// A new description.
        #[serde(default)]
        description: Option<String>,
        /// A new priority.
        #[serde(default)]
        priority: Option<Priority>,
        /// Moves the task and its sub-tasks to this project, clearing their section.
        #[serde(default)]
        project_id: Option<Id>,
        /// Replaces the task's labels.
        #[serde(default)]
        labels: Option<Vec<String>>,
        /// `None` keeps the due; `Some(DueEdit { date: None, recurrence: None })` clears it.
        #[serde(default)]
        due: Option<DueEdit>,
        /// Collapse/expand the task's sub-tasks.
        #[serde(default)]
        is_collapsed: Option<bool>,
        /// `None` keeps the deadline; `Some("")` clears it.
        #[serde(default)]
        deadline: Option<String>,
    },
    /// Move a task (and its whole sub-tree) to a project, optionally a section.
    TaskMove {
        /// The task to move; its sub-tasks go with it.
        id: Id,
        /// The project to move it to.
        project_id: Id,
        /// The section to put it in, if any.
        #[serde(default)]
        section_id: Option<Id>,
    },
    /// Complete a task. A repeating task moves to its next date instead of closing, crediting its streak. Its sub-tasks complete with it, and a parent set to complete with its sub-tasks may complete in turn (reported in [`ApplyResult::auto_completed`]).
    TaskComplete {
        /// The task to complete.
        id: Id,
    },
    /// Add a section at the end of a project.
    SectionAdd {
        /// The project it goes in.
        project_id: Id,
        /// Its name, trimmed.
        name: String,
    },
    /// Rename a section. An empty name does nothing.
    SectionUpdate {
        /// The section to rename.
        id: Id,
        /// The new name, trimmed.
        name: String,
    },
    /// Soft-delete a section and the tasks in it.
    SectionDelete {
        /// The section to delete.
        id: Id,
    },
    /// Reopen a completed task.
    TaskUncomplete {
        /// The task to reopen.
        id: Id,
    },
    /// Soft-delete a task and its sub-tasks.
    TaskDelete {
        /// The task to delete.
        id: Id,
    },
    /// Opt a task in/out of streak tracking and set (or clear) its goal.
    TaskSetStreak {
        /// The task to change.
        id: Id,
        /// Whether the task keeps a streak.
        enabled: bool,
        /// The run length to aim for; `None` clears it.
        #[serde(default)]
        #[cfg_attr(feature = "ts", ts(optional = nullable, type = "number | null"))]
        goal: Option<i64>,
    },
    /// Create a label. Names are unique case-insensitively; re-adding an
    /// existing name maps `temp_id` to the existing label.
    LabelAdd {
        /// The label's name.
        name: String,
    },
    /// Rename a label (and on every task). Renaming onto an existing label's
    /// name merges the two.
    LabelUpdate {
        /// The label to rename.
        id: Id,
        /// The new name.
        name: String,
    },
    /// Set a label's color. An unknown id does nothing.
    LabelSetColor {
        /// The label to recolor.
        id: Id,
        /// A color name.
        color: String,
    },
    /// Soft-delete a label and strip its name from every task.
    LabelDelete {
        /// The label to delete.
        id: Id,
    },
    /// Add a project.
    ProjectAdd {
        /// Its name.
        name: String,
    },
    /// Save a filter (name + query; the query is validated by the UI/service).
    FilterAdd {
        /// Its name.
        name: String,
        /// Its query.
        query: String,
    },
    /// Change a filter's name, query or both; omitted fields stay as they are.
    FilterUpdate {
        /// The filter to change.
        id: Id,
        /// A new name.
        #[serde(default)]
        name: Option<String>,
        /// A new query.
        #[serde(default)]
        query: Option<String>,
    },
    /// Soft-delete a filter.
    FilterDelete {
        /// The filter to delete.
        id: Id,
    },
    /// Set how a list page is arranged. The default arrangement removes it.
    ViewArrange {
        /// The page to arrange.
        place: ViewPlace,
        /// How to arrange it.
        arrangement: Arrangement,
    },
    /// Rename a project. No-op for the Inbox.
    ProjectUpdate {
        /// The project to rename.
        id: Id,
        /// The new name.
        name: String,
    },
    /// Soft-delete a project and its tasks. No-op for the Inbox.
    ProjectDelete {
        /// The project to delete.
        id: Id,
    },
    /// A reminder on a task: `minute_offset` before its due time (relative),
    /// or at a fixed local time `at` = `YYYY-MM-DDTHH:MM` (absolute).
    ReminderAdd {
        /// The task it belongs to.
        task_id: Id,
        /// For a relative reminder: minutes before the due time.
        #[serde(default)]
        #[cfg_attr(feature = "ts", ts(optional = nullable, type = "number | null"))]
        minute_offset: Option<i64>,
        /// For an absolute reminder: the local time, `YYYY-MM-DDTHH:MM`.
        #[serde(default)]
        at: Option<String>,
    },
    /// Soft-delete a reminder.
    ReminderDelete {
        /// The reminder to delete.
        id: Id,
    },
    /// Turn on/off completing a task once all its sub-tasks are done.
    TaskSetDoneWithSubtasks {
        /// The task to change.
        id: Id,
        /// Whether it completes itself once its sub-tasks are all done.
        enabled: bool,
    },
    /// Put a task (and its whole sub-tree) under another task, taking that
    /// task's project and section, or back at the top level where it is.
    /// Nothing changes when the parent is missing, deleted, the task itself or
    /// one of its sub-tasks.
    TaskSetParent {
        /// The task to move; its sub-tasks go with it.
        id: Id,
        /// The new parent; `None` makes it a top-level task.
        #[serde(default)]
        parent_id: Option<Id>,
    },
    /// Undo a `TaskDelete`: bring back the tasks and reminders it removed
    /// (`ApplyResult::deleted`) as they were, streaks included. A task whose
    /// project, section or parent has been deleted since comes back in the
    /// Inbox, outside any section, or at the top level.
    TaskRestore {
        /// The deleted tasks, each parent before its children.
        task_ids: Vec<Id>,
        /// The deleted reminders.
        reminder_ids: Vec<Id>,
    },
    /// Move a task's due date on, to the day [`postpone::postponed_date`]
    /// gives, keeping its time. Under a repeat this moves just the one
    /// occurrence, which resets the streak, as a new date does. Nothing
    /// changes when the task is missing, deleted or completed.
    TaskPostpone {
        /// The task to postpone.
        id: Id,
    },
    /// Undo a `TaskPostpone` from what it reported (`ApplyResult::postponed`),
    /// streak included. Nothing changes when the task has been completed,
    /// deleted or given another date since.
    TaskUndoPostpone {
        /// What the postponing changed.
        postponed: Postponed,
    },
}

impl Action {
    fn type_name(&self) -> &'static str {
        match self {
            Action::TaskAdd { .. } => "task_add",
            Action::TaskUpdate { .. } => "task_update",
            Action::TaskComplete { .. } => "task_complete",
            Action::TaskUncomplete { .. } => "task_uncomplete",
            Action::TaskDelete { .. } => "task_delete",
            Action::TaskRestore { .. } => "task_restore",
            Action::TaskPostpone { .. } => "task_postpone",
            Action::TaskUndoPostpone { .. } => "task_undo_postpone",
            Action::TaskMove { .. } => "task_move",
            Action::SectionAdd { .. } => "section_add",
            Action::SectionUpdate { .. } => "section_update",
            Action::SectionDelete { .. } => "section_delete",
            Action::TaskSetStreak { .. } => "task_set_streak",
            Action::TaskSetDoneWithSubtasks { .. } => "task_set_done_with_subtasks",
            Action::TaskSetParent { .. } => "task_set_parent",
            Action::LabelAdd { .. } => "label_add",
            Action::LabelUpdate { .. } => "label_update",
            Action::LabelSetColor { .. } => "label_set_color",
            Action::LabelDelete { .. } => "label_delete",
            Action::ProjectAdd { .. } => "project_add",
            Action::FilterAdd { .. } => "filter_add",
            Action::FilterUpdate { .. } => "filter_update",
            Action::ViewArrange { .. } => "view_arrange",
            Action::FilterDelete { .. } => "filter_delete",
            Action::ProjectUpdate { .. } => "project_update",
            Action::ProjectDelete { .. } => "project_delete",
            Action::ReminderAdd { .. } => "reminder_add",
            Action::ReminderDelete { .. } => "reminder_delete",
        }
    }
}

/// Refuses a name [`label_name_problem`] finds fault with. The forms say why
/// before sending one, so this is the guard behind them.
fn check_label_name(name: &str) -> Result<(), RepoError> {
    match label_name_problem(name) {
        Some(why) => Err(RepoError::Backend(why.to_string())),
        None => Ok(()),
    }
}

/// A local date-time typed as `YYYY-MM-DDTHH:MM` (seconds optional).
fn parse_local_datetime(s: &str) -> Option<chrono::NaiveDateTime> {
    chrono::NaiveDateTime::parse_from_str(s.trim(), "%Y-%m-%dT%H:%M:%S")
        .or_else(|_| chrono::NaiveDateTime::parse_from_str(s.trim(), "%Y-%m-%dT%H:%M"))
        .ok()
}

/// `YYYY-MM-DD` when `s` is a real date (anything else, e.g. "", gives `None`).
fn valid_date(s: &str) -> Option<String> {
    parse_ymd(s.trim()).map(ymd)
}

/// Human text for a rule, stored in `Due.string` (Todoist-style).
fn describe(rule: &Recurrence) -> String {
    rule.describe()
}

/// Builds a `Due` from an optional date and rule. With only a rule, the first
/// occurrence on/after `today` is used; with neither, there is no due. An end
/// (`until`) only goes with a rule.
fn build_due(
    date: Option<String>,
    rule: Option<Recurrence>,
    until: Option<String>,
    today: NaiveDate,
) -> Option<Due> {
    let until = until
        .filter(|_| rule.is_some())
        .as_deref()
        .and_then(valid_date);
    let (date, string) = match (&date, &rule) {
        (None, None) => return None,
        (Some(d), None) => (d.clone(), d.clone()),
        (Some(d), Some(r)) => (d.clone(), describe(r)),
        (None, Some(r)) => {
            let first = if r.contains(today) {
                today
            } else {
                r.next_after(today)
            };
            (ymd(first), describe(r))
        }
    };
    let string = match until.as_deref().and_then(parse_ymd) {
        Some(end) => format!("{string} until {}", end.format("%b %-d")),
        None => string,
    };
    Some(Due {
        is_recurring: rule.is_some(),
        recurrence: rule,
        until,
        ..Due::new(date, string)
    })
}

/// True when the occurrence a completion on `today` is for is the repeat's
/// last: the next one would fall past its end.
fn repeat_ends(due: &Due, rule: &Recurrence, current: NaiveDate, today: NaiveDate) -> bool {
    let Some(end) = due.until_date() else {
        return false;
    };
    let occurrence = moved_from(due).unwrap_or_else(|| completed_occurrence(rule, current, today));
    rule.next_after(occurrence.max(current)) > end
}

/// The occurrence a moved due date stands in for.
fn moved_from(due: &Due) -> Option<NaiveDate> {
    due.moved_from.as_deref().and_then(parse_ymd)
}

/// After an edit that kept the rule: the occurrence the new date stands in
/// for, or `None` when it falls on one of the repeat's own days.
fn moved_occurrence(old: &Due, new: &Due, rule: &Recurrence) -> Option<String> {
    let new_day = due_date(new)?;
    if rule.contains(new_day) {
        return None;
    }
    let old_day = due_date(old).filter(|d| rule.contains(*d));
    moved_from(old).or(old_day).map(ymd)
}

/// After an edit that replaced `old` with `task.due`: a new date under the
/// same rule moves just this occurrence, and a streak can't carry over a move.
fn note_move(task: &mut Task, old: Option<&Due>) {
    let (Some(old), Some(new)) = (old, task.due.as_mut()) else {
        return;
    };
    let Some(rule) = old
        .recurrence
        .as_ref()
        .filter(|r| new.recurrence.as_ref() == Some(*r))
    else {
        return;
    };
    if due_date(old) != due_date(new) {
        new.moved_from = moved_occurrence(old, new, rule);
        task.reset_streak();
    } else {
        new.moved_from = old.moved_from.clone();
    }
}

/// The date part of a Todoist-style due (`YYYY-MM-DD` or `YYYY-MM-DDTHH:MM…`).
fn due_date(due: &Due) -> Option<NaiveDate> {
    parse_ymd_prefix(&due.date)
}

/// Apply a command to the repository using the local date as "today".
pub fn apply<R: Repository>(repo: &R, cmd: Command) -> Result<ApplyResult, RepoError> {
    apply_at(repo, cmd, Local::now().date_naive())
}

/// Apply a command with an explicit `today` (deterministic for tests).
/// Idempotent by `uuid`: re-applying a recorded command is a no-op.
pub fn apply_at<R: Repository>(
    repo: &R,
    cmd: Command,
    today: NaiveDate,
) -> Result<ApplyResult, RepoError> {
    if repo.has_command(&cmd.uuid)? {
        return Ok(ApplyResult::default());
    }

    let mut result = ApplyResult::default();
    let args_json =
        serde_json::to_string(&cmd.action).map_err(|e| RepoError::Backend(e.to_string()))?;
    let type_name = cmd.action.type_name();

    match cmd.action {
        Action::TaskAdd {
            content,
            project_id,
            description,
            priority,
            due,
            labels,
            parent_id,
            section_id,
            recurrence,
            deadline,
        } => {
            let mut task = Task::new(content, project_id);
            task.deadline = deadline.as_deref().and_then(valid_date);
            if let Some(d) = description {
                task.description = d;
            }
            if let Some(p) = priority {
                task.priority = p;
            }
            task.due = match (due, recurrence) {
                (due, None) => due,
                (due, rule) => {
                    let until = due.as_ref().and_then(|d| d.until.clone());
                    build_due(due.map(|d| d.date), rule, until, today)
                }
            };
            if let Some(l) = labels {
                task.labels = l;
            }
            task.parent_id = parent_id;
            task.section_id = section_id;
            repo.upsert_task(&task)?;
            if let Some(temp) = cmd.temp_id {
                result.id_mapping.insert(temp, task.id.clone());
            }
        }
        Action::TaskComplete { id } => {
            if complete_task(repo, &id, today)? {
                result.auto_completed = complete_parents(repo, &id, today)?;
            }
        }
        Action::TaskMove {
            id,
            project_id,
            section_id,
        } => {
            move_subtree(repo, &id, &project_id, section_id.as_ref())?;
        }
        Action::TaskSetParent { id, parent_id } => {
            set_parent(repo, &id, parent_id.as_ref())?;
        }
        Action::SectionAdd { project_id, name } => {
            let order = repo.list_sections(&project_id)?.len() as i64;
            let section = Section::new(project_id, name.trim(), order);
            repo.upsert_section(&section)?;
            if let Some(temp) = cmd.temp_id {
                result.id_mapping.insert(temp, section.id.clone());
            }
        }
        Action::SectionUpdate { id, name } => {
            let name = name.trim().to_string();
            if let (Some(mut section), false) = (repo.get_section(&id)?, name.is_empty()) {
                section.name = name;
                section.updated_at = Utc::now();
                repo.upsert_section(&section)?;
            }
        }
        Action::SectionDelete { id } => {
            if let Some(mut section) = repo.get_section(&id)? {
                for task in repo.list_tasks(&section.project_id)? {
                    if task.section_id.as_ref() == Some(&id) {
                        repo.soft_delete_task(&task.id)?;
                    }
                }
                section.is_deleted = true;
                section.updated_at = Utc::now();
                repo.upsert_section(&section)?;
            }
        }
        Action::TaskUpdate {
            id,
            content,
            description,
            priority,
            project_id,
            labels,
            due,
            is_collapsed,
            deadline,
        } => {
            // A project change is a move: the sub-tree follows and the
            // section (which belongs to the old project) is cleared.
            if let Some(p) = &project_id {
                if repo.get_task(&id)?.is_some_and(|t| &t.project_id != p) {
                    move_subtree(repo, &id, p, None)?;
                }
            }
            if let Some(mut task) = repo.get_task(&id)? {
                if let Some(c) = content {
                    task.content = c;
                }
                if let Some(d) = description {
                    task.description = d;
                }
                if let Some(p) = priority {
                    task.priority = p;
                }
                if let Some(c) = is_collapsed {
                    task.is_collapsed = c;
                }
                if let Some(l) = labels {
                    task.labels = l;
                }
                if let Some(d) = deadline {
                    task.deadline = valid_date(&d);
                }
                if let Some(edit) = due {
                    let old_due = task.due.clone();
                    let old_rule = old_due.as_ref().and_then(|d| d.recurrence.clone());
                    let until = match edit.until {
                        Some(u) => Some(u),
                        None if edit.recurrence == old_rule => {
                            task.due.as_ref().and_then(|d| d.until.clone())
                        }
                        None => None,
                    };
                    task.due = build_due(edit.date, edit.recurrence, until, today);
                    note_move(&mut task, old_due.as_ref());
                    let new_rule = task.due.as_ref().and_then(|d| d.recurrence.clone());
                    // A different schedule invalidates the occurrence history.
                    if new_rule != old_rule {
                        task.reset_streak();
                    }
                }
                task.updated_at = Utc::now();
                repo.upsert_task(&task)?;
            }
        }
        Action::TaskDelete { id } => {
            let mut gone: Vec<Id> = Vec::new();
            if repo.get_task(&id)?.is_some_and(|t| !t.is_deleted) {
                gone.push(id.clone());
            }
            gone.extend(descendants(repo, &id)?.into_iter().map(|t| t.id));
            // The task's reminders (and its sub-tasks') go with it.
            for mut r in repo.list_reminders()? {
                if gone.contains(&r.task_id) {
                    r.is_deleted = true;
                    repo.upsert_reminder(&r)?;
                    result.deleted.reminder_ids.push(r.id);
                }
            }
            result.deleted.task_ids = gone;
            repo.soft_delete_task(&id)?;
        }
        Action::TaskRestore {
            task_ids,
            reminder_ids,
        } => {
            for id in &task_ids {
                restore_task(repo, id)?;
            }
            for id in &reminder_ids {
                let Some(mut r) = repo.get_reminder(id)?.filter(|r| r.is_deleted) else {
                    continue;
                };
                if repo.get_task(&r.task_id)?.is_some_and(|t| !t.is_deleted) {
                    r.is_deleted = false;
                    repo.upsert_reminder(&r)?;
                }
            }
        }
        Action::TaskPostpone { id } => {
            if let Some(mut task) = repo.get_task(&id)?.filter(|t| !t.is_deleted && !t.checked) {
                let old = task.due.clone();
                let due = postpone::postponed_due(old.as_ref(), today);
                result.postponed = Some(Postponed {
                    task_id: id,
                    to: due.date.clone(),
                    due: old.clone(),
                    streak_current: task.streak_current,
                    streak_last_period: task.streak_last_period.clone(),
                    last_completion: task.last_completion.clone(),
                });
                task.due = Some(due);
                note_move(&mut task, old.as_ref());
                task.updated_at = Utc::now();
                repo.upsert_task(&task)?;
            }
        }
        Action::TaskUndoPostpone { postponed: was } => {
            if let Some(mut task) = repo.get_task(&was.task_id)?.filter(|t| {
                !t.is_deleted && !t.checked && t.due.as_ref().is_some_and(|d| d.date == was.to)
            }) {
                task.due = was.due;
                task.streak_current = was.streak_current;
                task.streak_last_period = was.streak_last_period;
                task.last_completion = was.last_completion;
                task.updated_at = Utc::now();
                repo.upsert_task(&task)?;
            }
        }
        Action::ReminderAdd {
            task_id,
            minute_offset,
            at,
        } => {
            let task_exists = repo.get_task(&task_id)?.is_some_and(|t| !t.is_deleted);
            let reminder = match (minute_offset, at.as_deref().and_then(parse_local_datetime)) {
                _ if !task_exists => None,
                (Some(m), _) => Some(Reminder::relative(task_id, m)),
                (None, Some(at)) => Some(Reminder::absolute(task_id, at)),
                (None, None) => None,
            };
            if let Some(r) = reminder {
                repo.upsert_reminder(&r)?;
                if let Some(temp) = cmd.temp_id {
                    result.id_mapping.insert(temp, r.id.clone());
                }
            }
        }
        Action::ReminderDelete { id } => {
            if let Some(mut r) = repo.list_reminders()?.into_iter().find(|r| r.id == id) {
                r.is_deleted = true;
                repo.upsert_reminder(&r)?;
            }
        }
        Action::TaskSetDoneWithSubtasks { id, enabled } => {
            if let Some(mut task) = repo.get_task(&id)? {
                task.done_with_subtasks = enabled;
                task.updated_at = Utc::now();
                repo.upsert_task(&task)?;
            }
        }
        Action::TaskSetStreak { id, enabled, goal } => {
            if let Some(mut task) = repo.get_task(&id)? {
                task.streak_enabled = enabled;
                task.streak_goal = goal;
                task.last_completion = None;
                task.updated_at = Utc::now();
                repo.upsert_task(&task)?;
            }
        }
        Action::LabelAdd { name } => {
            let name = name.trim().to_string();
            let existing = repo
                .list_labels()?
                .into_iter()
                .find(|l| l.name.eq_ignore_ascii_case(&name));
            let id = match existing {
                Some(label) => label.id,
                None => {
                    check_label_name(&name)?;
                    let label = Label::new(name);
                    repo.upsert_label(&label)?;
                    label.id
                }
            };
            if let Some(temp) = cmd.temp_id {
                result.id_mapping.insert(temp, id);
            }
        }
        Action::LabelDelete { id } => {
            if let Some(mut label) = repo.list_labels()?.into_iter().find(|l| l.id == id) {
                for mut task in repo.list_all_tasks()? {
                    let before = task.labels.len();
                    task.labels.retain(|n| !n.eq_ignore_ascii_case(&label.name));
                    if task.labels.len() != before {
                        task.updated_at = Utc::now();
                        repo.upsert_task(&task)?;
                    }
                }
                label.is_deleted = true;
                repo.upsert_label(&label)?;
            }
            repo.delete_arrangement(&ViewPlace::Label { id }.key())?;
        }
        Action::ProjectAdd { name } => {
            let project = Project::new(name);
            repo.upsert_project(&project)?;
            if let Some(temp) = cmd.temp_id {
                result.id_mapping.insert(temp, project.id.clone());
            }
        }
        Action::FilterAdd { name, query } => {
            let order = repo.list_filters()?.len() as i64;
            let filter = Filter::new(name.trim(), query.trim(), order);
            repo.upsert_filter(&filter)?;
            if let Some(temp) = cmd.temp_id {
                result.id_mapping.insert(temp, filter.id.clone());
            }
        }
        Action::FilterUpdate { id, name, query } => {
            if let Some(mut filter) = repo.list_filters()?.into_iter().find(|f| f.id == id) {
                if let Some(n) = name.map(|n| n.trim().to_string()).filter(|n| !n.is_empty()) {
                    filter.name = n;
                }
                if let Some(q) = query
                    .map(|q| q.trim().to_string())
                    .filter(|q| !q.is_empty())
                {
                    filter.query = q;
                }
                repo.upsert_filter(&filter)?;
            }
        }
        Action::FilterDelete { id } => {
            if let Some(mut filter) = repo.list_filters()?.into_iter().find(|f| f.id == id) {
                filter.is_deleted = true;
                repo.upsert_filter(&filter)?;
            }
            repo.delete_arrangement(&ViewPlace::Filter { id }.key())?;
        }
        Action::ViewArrange { place, arrangement } => {
            let arrangement = arrangement.normalized();
            if arrangement.is_default() {
                repo.delete_arrangement(&place.key())?;
            } else {
                repo.upsert_arrangement(&PlacedArrangement { place, arrangement })?;
            }
        }
        Action::ProjectUpdate { id, name } => {
            let name = name.trim().to_string();
            if let Some(mut project) = repo.get_project(&id)? {
                if !project.is_inbox && !name.is_empty() {
                    project.name = name;
                    project.updated_at = Utc::now();
                    repo.upsert_project(&project)?;
                }
            }
        }
        Action::ProjectDelete { id } => {
            if let Some(mut project) = repo.get_project(&id)? {
                if project.is_inbox {
                    return finish(repo, &cmd.uuid, type_name, &args_json, result);
                }
                project.is_deleted = true;
                project.updated_at = Utc::now();
                repo.upsert_project(&project)?;
            }
            for task in repo.list_tasks(&id)? {
                repo.soft_delete_task(&task.id)?;
            }
            repo.delete_arrangement(&ViewPlace::Project { id }.key())?;
        }
        Action::TaskUncomplete { id } => {
            let was_done = repo
                .get_task(&id)?
                .is_some_and(|t| views::done_for_now(&t, today));
            uncomplete_task(repo, &id, today)?;
            if !was_done {
                return finish(repo, &cmd.uuid, type_name, &args_json, result);
            }
            // A parent done today isn't any more.
            let mut child = id;
            while let Some(parent) = repo.get_task(&child)?.and_then(|t| t.parent_id) {
                match repo.get_task(&parent)? {
                    Some(p) if views::done_today(&p, today) => {
                        uncomplete_task(repo, &parent, today)?
                    }
                    _ => break,
                }
                child = parent;
            }
        }
        Action::LabelSetColor { id, color } => {
            if let Some(mut label) = repo.list_labels()?.into_iter().find(|l| l.id == id) {
                label.color = color;
                repo.upsert_label(&label)?;
            }
        }
        Action::LabelUpdate { id, name } => {
            let name = name.trim().to_string();
            let labels = repo.list_labels()?;
            if let (Some(mut label), false) =
                (labels.iter().find(|l| l.id == id).cloned(), name.is_empty())
            {
                let old = label.name.clone();
                // Renaming onto another label's name merges into that label.
                let target = labels
                    .iter()
                    .find(|l| l.id != id && l.name.eq_ignore_ascii_case(&name))
                    .map(|l| l.name.clone());
                // Merging, or recasing a name stored with spaces, makes no new one.
                if target.is_none() && !name.eq_ignore_ascii_case(&old) {
                    check_label_name(&name)?;
                }
                let new_name = target.clone().unwrap_or_else(|| name.clone());
                for mut task in repo.list_all_tasks()? {
                    if !contains_name(&task.labels, &old) {
                        continue;
                    }
                    let mut renamed: Vec<String> = Vec::new();
                    for n in task.labels.drain(..) {
                        let n = if n.eq_ignore_ascii_case(&old) {
                            new_name.clone()
                        } else {
                            n
                        };
                        if !contains_name(&renamed, &n) {
                            renamed.push(n);
                        }
                    }
                    task.labels = renamed;
                    task.updated_at = Utc::now();
                    repo.upsert_task(&task)?;
                }
                if target.is_some() {
                    label.is_deleted = true;
                } else {
                    label.name = new_name;
                }
                repo.upsert_label(&label)?;
            }
        }
    }

    finish(repo, &cmd.uuid, type_name, &args_json, result)
}

/// Completes a task (see `Action::TaskComplete`). False when nothing changed:
/// no such task, or its occurrence was already credited.
fn complete_task<R: Repository>(repo: &R, id: &Id, today: NaiveDate) -> Result<bool, RepoError> {
    let Some(mut task) = repo.get_task(id)? else {
        return Ok(false);
    };
    let now = Utc::now();
    // A repeat past its last occurrence completes like a plain task.
    let recurring = task.due.as_ref().and_then(|d| {
        d.recurrence
            .clone()
            .zip(due_date(d))
            .filter(|(rule, current)| !repeat_ends(d, rule, *current, today))
    });
    match recurring {
        // Recurring: the task stays active, past the occurrence
        // being completed. Re-completing an already-credited
        // occurrence is a no-op.
        Some((rule, current)) => {
            let Some(passed) = complete_occurrence(&mut task, &rule, current, today) else {
                return Ok(false);
            };
            // Sub-tasks complete with it. Plain ones stay checked until
            // its next date; repeating ones move on, unless they're
            // already past this occurrence.
            let reopens_on = task
                .due
                .as_ref()
                .and_then(|d| d.date.get(..10))
                .map(str::to_string);
            for mut child in descendants(repo, &task.id)? {
                let child_recurring = child.due.as_ref().is_some_and(|d| d.is_recurring);
                if !child_recurring {
                    if !child.checked {
                        child.checked = true;
                        child.completed_at = Some(now);
                    }
                    child.reopens_on = reopens_on.clone();
                    child.updated_at = now;
                    repo.upsert_task(&child)?;
                }
                let rule = child
                    .due
                    .as_ref()
                    .and_then(|d| d.recurrence.clone().zip(due_date(d)));
                if let Some((rule, due)) = rule.filter(|(_, due)| !child.checked && *due <= passed)
                {
                    let ends = child
                        .due
                        .as_ref()
                        .is_some_and(|d| repeat_ends(d, &rule, due, today));
                    if ends {
                        child.checked = true;
                        child.completed_at = Some(now);
                        child.updated_at = now;
                        repo.upsert_task(&child)?;
                    } else if complete_occurrence(&mut child, &rule, due, today).is_some() {
                        child.updated_at = now;
                        repo.upsert_task(&child)?;
                    }
                }
            }
        }
        None => {
            task.checked = true;
            task.completed_at = Some(now);
            // Completed by hand: it no longer waits to reopen.
            task.reopens_on = None;
            // Sub-tasks complete with their parent, repeating ones too.
            for mut child in descendants(repo, &task.id)? {
                if !child.checked {
                    child.checked = true;
                    child.completed_at = Some(now);
                    child.updated_at = now;
                    repo.upsert_task(&child)?;
                }
            }
        }
    }
    task.updated_at = now;
    repo.upsert_task(&task)?;
    Ok(true)
}

/// After `id` completed: completes each parent above it that is done with
/// its sub-tasks and now has them all done. Returns those parents, nearest first.
fn complete_parents<R: Repository>(
    repo: &R,
    id: &Id,
    today: NaiveDate,
) -> Result<Vec<Id>, RepoError> {
    let mut completed = Vec::new();
    let mut child = id.clone();
    loop {
        let mut all = repo.list_all_tasks()?;
        // Sub-tasks whose day has come count as open, even before a read reopens them.
        for t in all.iter_mut() {
            t.reopen_if_due(today);
        }
        let Some(parent) = all
            .iter()
            .find(|t| t.id == child)
            .and_then(|c| c.parent_id.clone())
        else {
            break;
        };
        let Some(p) = all.iter().find(|t| t.id == parent) else {
            break;
        };
        if !p.done_with_subtasks
            || views::done_for_now(p, today)
            || !views::all_done(&parent, &all, today)
        {
            break;
        }
        let ready = match p.due.as_ref().filter(|d| d.is_recurring) {
            // A repeating parent waits for its date.
            Some(d) => due_date(d).is_some_and(|date| date <= today),
            // Completing a one-off parent ends its sub-tasks' repeats: not while one still runs.
            None => !views::children(&parent, &all)
                .iter()
                .any(|c| views::repeats(c) && !views::is_done(c, today)),
        };
        if !ready || !complete_task(repo, &parent, today)? {
            break;
        }
        completed.push(parent.clone());
        child = parent;
    }
    Ok(completed)
}

/// Reopens a task (see `Action::TaskUncomplete`).
fn uncomplete_task<R: Repository>(repo: &R, id: &Id, today: NaiveDate) -> Result<(), RepoError> {
    let Some(mut task) = repo.get_task(id)? else {
        return Ok(());
    };
    // A repeating task was never checked: put back what completing it changed.
    if let Some(undo) = streak::undoable_completion(&task, today) {
        if let Some(d) = task.due.as_mut() {
            d.date = undo.date;
            d.moved_from = undo.moved_from;
        }
        task.streak_current = undo.streak_current;
        task.streak_best = undo.streak_best;
        task.streak_last_period = undo.streak_last_period;
    }
    // Reopening a repeating task takes back its newest completion, so the
    // day's completed list loses it even when the date can't be put back.
    if !task.checked {
        task.day_completions = DayCompletions::take_last(task.day_completions.take());
    }
    task.last_completion = None;
    task.reopens_on = None;
    task.checked = false;
    task.completed_at = None;
    task.updated_at = Utc::now();
    repo.upsert_task(&task)?;
    Ok(())
}

/// Brings back one deleted task (see `Action::TaskRestore`). Its parent, when
/// that was deleted with it, must have been restored first.
fn restore_task<R: Repository>(repo: &R, id: &Id) -> Result<(), RepoError> {
    let Some(mut task) = repo.get_task(id)?.filter(|t| t.is_deleted) else {
        return Ok(());
    };
    let parent = match &task.parent_id {
        Some(p) => repo.get_task(p)?.filter(|p| !p.is_deleted),
        None => None,
    };
    match parent {
        // Its parent may have been moved, or itself come back somewhere else.
        Some(parent) => {
            task.project_id = parent.project_id;
            task.section_id = parent.section_id;
        }
        None => {
            task.parent_id = None;
            // Only a project known to be deleted: an id with no row is left alone.
            if repo
                .get_project(&task.project_id)?
                .is_some_and(|p| p.is_deleted)
            {
                if let Some(inbox) = repo.list_projects()?.into_iter().find(|p| p.is_inbox) {
                    task.project_id = inbox.id;
                    task.section_id = None;
                }
            }
            if let Some(section) = &task.section_id {
                if repo.get_section(section)?.is_some_and(|s| s.is_deleted) {
                    task.section_id = None;
                }
            }
        }
    }
    task.is_deleted = false;
    task.updated_at = Utc::now();
    repo.upsert_task(&task)
}

/// Every task below `id` (children, grandchildren, …), non-deleted.
fn descendants<R: Repository>(repo: &R, id: &Id) -> Result<Vec<Task>, RepoError> {
    let all = repo.list_all_tasks()?;
    let mut out = Vec::new();
    let mut frontier = vec![id.clone()];
    while let Some(parent) = frontier.pop() {
        for t in all.iter().filter(|t| t.parent_id.as_ref() == Some(&parent)) {
            if !out.iter().any(|o: &Task| o.id == t.id) && t.id != *id {
                frontier.push(t.id.clone());
                out.push(t.clone());
            }
        }
    }
    Ok(out)
}

/// Moves a task and its whole sub-tree to `project_id` / `section_id`.
fn move_subtree<R: Repository>(
    repo: &R,
    id: &Id,
    project_id: &Id,
    section_id: Option<&Id>,
) -> Result<(), RepoError> {
    let Some(root) = repo.get_task(id)? else {
        return Ok(());
    };
    let now = Utc::now();
    for mut t in std::iter::once(root).chain(descendants(repo, id)?) {
        t.project_id = project_id.clone();
        t.section_id = section_id.cloned();
        t.updated_at = now;
        repo.upsert_task(&t)?;
    }
    Ok(())
}

/// Re-parents a task (see `Action::TaskSetParent`).
fn set_parent<R: Repository>(repo: &R, id: &Id, parent_id: Option<&Id>) -> Result<(), RepoError> {
    let Some(mut task) = repo.get_task(id)? else {
        return Ok(());
    };
    let parent = match parent_id {
        None => None,
        Some(p) => {
            // A loop would cut the whole sub-tree off from every list.
            let loops = p == id || descendants(repo, id)?.iter().any(|t| &t.id == p);
            match repo.get_task(p)?.filter(|t| !t.is_deleted) {
                Some(parent) if !loops => Some(parent),
                _ => return Ok(()),
            }
        }
    };
    task.parent_id = parent.as_ref().map(|p| p.id.clone());
    task.updated_at = Utc::now();
    repo.upsert_task(&task)?;
    if let Some(p) = parent {
        move_subtree(repo, id, &p.project_id, p.section_id.as_ref())?;
    }
    Ok(())
}

fn finish<R: Repository>(
    repo: &R,
    uuid: &str,
    type_name: &str,
    args_json: &str,
    result: ApplyResult,
) -> Result<ApplyResult, RepoError> {
    repo.record_command(uuid, type_name, args_json)?;
    Ok(result)
}

/// Credits the occurrence being completed and reschedules past it. Returns the
/// last date that's now behind the task, or `None` when that occurrence was
/// already credited.
fn complete_occurrence(
    task: &mut Task,
    rule: &Recurrence,
    current: NaiveDate,
    today: NaiveDate,
) -> Option<NaiveDate> {
    let occurrence = task
        .due
        .as_ref()
        .and_then(moved_from)
        .unwrap_or_else(|| completed_occurrence(rule, current, today));
    if already_credited(task, occurrence) {
        return None;
    }
    let passed = occurrence.max(current);
    let mut undo = None;
    if let Some(d) = task.due.as_mut() {
        let suffix = d.date.get(10..).unwrap_or("").to_string();
        let before = std::mem::replace(
            &mut d.date,
            format!("{}{}", ymd(rule.next_after(passed)), suffix),
        );
        let was_moved = d.moved_from.take();
        undo = Some(LastCompletion {
            moved_to: d.date.clone(),
            date: before,
            streak_current: task.streak_current,
            streak_best: task.streak_best,
            streak_last_period: task.streak_last_period.clone(),
            moved_from: was_moved,
            completed_on: Some(ymd(today)),
        });
    }
    task.last_completion = undo;
    task.day_completions = Some(DayCompletions::add(
        task.day_completions.take(),
        today,
        Utc::now(),
    ));
    streak::credit_completion(task, occurrence);
    Some(passed)
}

/// Which occurrence a completion on `today` is for: today's when today is a
/// scheduled day; the immediately upcoming one when completing early on an
/// unscheduled day; otherwise today (late — the missed one is not rescued).
fn completed_occurrence(rule: &Recurrence, due: NaiveDate, today: NaiveDate) -> NaiveDate {
    if rule.contains(today) {
        today
    } else if due == rule.next_after(today) {
        due
    } else {
        today
    }
}

/// True when a streak-tracked task has already been credited for `occurrence`
/// (or a later one), so a repeat completion must not reschedule or count again.
fn already_credited(task: &Task, occurrence: NaiveDate) -> bool {
    task.streak_enabled
        && task
            .streak_last_period
            .as_deref()
            .and_then(parse_ymd)
            .is_some_and(|last| occurrence <= last)
}

#[cfg(test)]
mod tests {
    use super::{Action, Command};
    use crate::ids::Id;

    /// Pins the IPC wire contract the frontend must produce for `dispatch`.
    #[test]
    fn task_add_command_wire_shape() {
        let cmd = Command {
            uuid: "u".to_string(),
            temp_id: Some("tmp-1".to_string()),
            action: Action::TaskAdd {
                content: "x".to_string(),
                project_id: Id::from("P1"),
                description: None,
                priority: None,
                due: None,
                labels: None,
                parent_id: None,
                section_id: None,
                recurrence: None,
                deadline: None,
            },
        };
        let v: serde_json::Value = serde_json::to_value(&cmd).unwrap();
        assert_eq!(v["uuid"], "u");
        assert_eq!(v["temp_id"], "tmp-1");
        assert_eq!(v["action"]["type"], "task_add");
        assert_eq!(v["action"]["content"], "x");
        assert_eq!(v["action"]["project_id"], "P1");

        // And it round-trips back to a TaskAdd.
        let back: Command = serde_json::from_value(v).unwrap();
        assert!(matches!(back.action, Action::TaskAdd { .. }));
    }
}
