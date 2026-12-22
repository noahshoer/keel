//! The storage boundary: the [`Repository`] trait and its [`RepoError`].
//! `keel-storage` implements it; everything else depends only on this.

use std::fmt;

use crate::arrange::PlacedArrangement;
use crate::ids::Id;
use crate::model::{Filter, Label, Project, Reminder, Section, Task};

/// Errors a `Repository` can return.
#[derive(Debug)]
pub enum RepoError {
    /// The store failed (I/O, SQL, a lock, or data that could not be read). The message is for logs and diagnostics, not for people.
    Backend(String),
}

impl fmt::Display for RepoError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RepoError::Backend(m) => write!(f, "storage backend error: {m}"),
        }
    }
}

impl std::error::Error for RepoError {}

/// Storage-agnostic persistence boundary. The domain and command layers
/// depend only on this; the concrete store (SQLite now, libSQL at sync time)
/// lives behind it.
pub trait Repository {
    /// Insert the task, or replace the one with the same id.
    fn upsert_task(&self, task: &Task) -> Result<(), RepoError>;
    /// The task with this id, deleted or not, or `None`.
    fn get_task(&self, id: &Id) -> Result<Option<Task>, RepoError>;
    /// Active (non-deleted) tasks in a project.
    fn list_tasks(&self, project: &Id) -> Result<Vec<Task>, RepoError>;
    /// Active (non-deleted) tasks across every project.
    fn list_all_tasks(&self) -> Result<Vec<Task>, RepoError>;
    /// Soft-delete a task and (soft-delete) its sub-tasks.
    fn soft_delete_task(&self, id: &Id) -> Result<(), RepoError>;

    /// Insert the project, or replace the one with the same id.
    fn upsert_project(&self, project: &Project) -> Result<(), RepoError>;
    /// The project with this id, deleted or not, or `None`.
    fn get_project(&self, id: &Id) -> Result<Option<Project>, RepoError>;
    /// Active (non-deleted) projects.
    fn list_projects(&self) -> Result<Vec<Project>, RepoError>;

    /// Insert the section, or replace the one with the same id.
    fn upsert_section(&self, section: &Section) -> Result<(), RepoError>;
    /// The section with this id, deleted or not, or `None`.
    fn get_section(&self, id: &Id) -> Result<Option<Section>, RepoError>;
    /// Active sections of a project, in display order.
    fn list_sections(&self, project: &Id) -> Result<Vec<Section>, RepoError>;

    /// Insert the filter, or replace the one with the same id.
    fn upsert_filter(&self, filter: &Filter) -> Result<(), RepoError>;
    /// Active filters, in creation order.
    fn list_filters(&self) -> Result<Vec<Filter>, RepoError>;
    /// Save a page's arrangement, replacing any earlier one for the same page.
    fn upsert_arrangement(&self, placed: &PlacedArrangement) -> Result<(), RepoError>;
    /// Forget a page's arrangement, by its place key (see `ViewPlace::key`).
    fn delete_arrangement(&self, place_key: &str) -> Result<(), RepoError>;
    /// Rows that don't deserialize are skipped.
    fn list_arrangements(&self) -> Result<Vec<PlacedArrangement>, RepoError>;

    /// Insert the label, or replace the one with the same id.
    fn upsert_label(&self, label: &Label) -> Result<(), RepoError>;
    /// Active (non-deleted) labels, sorted by name case-insensitively.
    fn list_labels(&self) -> Result<Vec<Label>, RepoError>;

    /// Insert the reminder, or replace the one with the same id.
    fn upsert_reminder(&self, reminder: &Reminder) -> Result<(), RepoError>;
    /// The reminder with this id, deleted or not, or `None`.
    fn get_reminder(&self, id: &Id) -> Result<Option<Reminder>, RepoError>;
    /// Active (non-deleted) task reminders, oldest first.
    fn list_reminders(&self) -> Result<Vec<Reminder>, RepoError>;

    /// Command-log idempotency support.
    fn has_command(&self, uuid: &str) -> Result<bool, RepoError>;
    /// Record an applied command (its `uuid`, action type and JSON arguments),
    /// so [`Repository::has_command`] returns `true` for it from now on.
    fn record_command(&self, uuid: &str, ctype: &str, args_json: &str) -> Result<(), RepoError>;
}
