//! SQLite-backed storage for Keel (local store for v1).
//!
//! [`SqliteRepo`] implements `keel_core::repository::Repository` over a single
//! SQLite file (rusqlite, bundled). The schema is created and kept current by
//! [`migrations::run`] each time the database is opened. Besides tasks,
//! projects and the rest of the domain data, the `local_setting` table holds
//! device-local preferences, which are never synced.

/// Schema creation and upgrades.
pub mod migrations;
mod sqlite_repo;

pub use sqlite_repo::SqliteRepo;
