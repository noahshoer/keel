//! SQLite-backed storage for Keel (local store for v1).
//!
//! [`SqliteRepo`] implements `keel_core::repository::Repository` over a single
//! SQLite file (rusqlite, bundled). The schema is created and kept current by
//! [`migrations::run`] each time the database is opened. Besides tasks,
//! projects and the rest of the domain data, the `local_setting` table holds
//! device-local preferences, which are never synced.
//!
//! # Example
//!
//! Applying a command twice changes the store once:
//!
//! ```
//! use chrono::NaiveDate;
//! use keel_core::commands::{apply_at, Action, Command};
//! use keel_core::model::Project;
//! use keel_core::repository::Repository;
//! use keel_storage::SqliteRepo;
//!
//! # fn main() -> Result<(), Box<dyn std::error::Error>> {
//! let repo = SqliteRepo::open_in_memory()?;
//! let inbox = Project::inbox();
//! repo.upsert_project(&inbox)?;
//!
//! let add = Command {
//!     uuid: "command-1".into(),
//!     temp_id: Some("new-task".into()),
//!     action: Action::TaskAdd {
//!         content: "Buy milk".into(),
//!         project_id: inbox.id.clone(),
//!         description: None,
//!         priority: None,
//!         due: None,
//!         labels: None,
//!         parent_id: None,
//!         section_id: None,
//!         recurrence: None,
//!         deadline: None,
//!     },
//! };
//! let today = NaiveDate::from_ymd_opt(2026, 12, 4).unwrap();
//!
//! let first = apply_at(&repo, add.clone(), today)?;
//! assert!(first.id_mapping.contains_key("new-task"));
//!
//! // Replaying the same `uuid` is a no-op.
//! let again = apply_at(&repo, add, today)?;
//! assert!(again.id_mapping.is_empty());
//! assert_eq!(repo.list_tasks(&inbox.id)?.len(), 1);
//! # Ok(())
//! # }
//! ```

#![warn(missing_docs)]

/// Schema creation and upgrades.
pub mod migrations;
mod sqlite_repo;

pub use sqlite_repo::SqliteRepo;
