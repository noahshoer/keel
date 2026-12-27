//! The domain rules of Keel, a local-first task app with streaks.
//!
//! This crate is pure: it does no I/O and never reads the clock on its own
//! (`today` is always passed in), so every rule is tested on the host. The
//! same code runs in the app (through `keel-service`) and, compiled to
//! WebAssembly by `keel-core-wasm`, in the web UI, which only draws what
//! these modules return and never re-implements a rule.
//!
//! # How a change happens
//!
//! Every mutation is an [`commands::Action`] wrapped in a
//! [`commands::Command`] with a `uuid`. [`commands::apply_at`] applies it to a
//! [`repository::Repository`] and is idempotent by `uuid`, so a recorded
//! command can be replayed safely. This command log is also the basis for
//! sync later. Storage lives in `keel-storage`, which implements `Repository`.
//!
//! # Modules
//!
//! **Data**
//! - [`model`] - tasks, projects, sections, labels, filters, due dates
//! - [`ids`] - identifiers
//! - [`recurrence`] - repeat rules and their occurrence dates
//! - [`streak`] - streak counting
//! - [`postpone`] - the days postponing a task can put it on, and undoing that
//! - [`repository`] - the storage interface and its errors
//! - [`commands`] - actions and how they change the data
//!
//! **Reading what the user types**
//! - [`phrases`] - the words (dates, times, repeats, names) that quick add and
//!   filters share
//! - [`quickadd`] - the natural-language task parser
//! - [`filter`] - the filter query language
//! - [`search`] - text search
//! - [`markdown`] - the formatting in a description
//! - [`spoken`] - tasks from Shortcuts and Siri
//!
//! **What the screens show**
//! - [`views`] - due buckets, grouping and completion state
//! - [`page`], [`lists`], [`arrange`] - list pages, sidebar rows, and a page's
//!   remembered filter and sort
//! - [`task_view`], [`editor`], [`settings`], [`calendar`] - the task view,
//!   the task editor, Settings, and the date picker's calendar
//! - [`widget`] - the days the iPhone's Today widget shows
//!
//! **Planning and import**
//! - [`reminders`] - which notifications should exist right now
//! - [`import`] - importers from other apps (Todoist CSV)

#![warn(missing_docs)]

pub mod arrange;
pub mod calendar;
pub mod commands;
pub mod editor;
pub mod filter;
pub mod ids;
pub mod import;
pub mod lists;
pub mod markdown;
pub mod model;
pub mod page;
pub mod phrases;
pub mod postpone;
pub mod quickadd;
pub mod recurrence;
pub mod reminders;
pub mod repository;
pub mod search;
pub mod settings;
pub mod spoken;
pub mod streak;
pub mod suggest;
pub mod task_view;
pub mod views;
pub mod widget;
