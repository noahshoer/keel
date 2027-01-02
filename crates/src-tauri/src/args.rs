//! One argument type per IPC command: each command takes `args: <Name>Args`
//! (or `NoArgs`), so the frontend sends `{ args: { … } }`. Field names are
//! the snake_case names the commands took before, with the same types, so
//! serde accepts the same values. `--features ts` exports them to
//! `web/src/bindings` (`tests/commands_list.rs`).

use keel_core::commands::Command;
use keel_core::reminders::ReminderSettings;
use keel_core::views::CompletedRange;
use keel_core::widget::CompletionMark;
use serde::Deserialize;

/// For commands that take nothing; the frontend sends `{ args: {} }`.
/// Commands bind it as `_args`: Tauri snake_cases parameter names (heck
/// drops the leading underscore), so the IPC key is still `args`.
#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct NoArgs {}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ListTasksArgs {
    pub project_id: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct UpcomingViewArgs {
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub days: i64,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ProjectViewArgs {
    pub project_id: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct LabelViewArgs {
    pub name: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CompletedInProjectArgs {
    pub project_id: String,
    /// How far back the list reaches (issue #53); the week when left out.
    #[serde(default)]
    pub range: CompletedRange,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CompletedWithLabelArgs {
    pub name: String,
    /// How far back the list reaches (issue #53); the week when left out.
    #[serde(default)]
    pub range: CompletedRange,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ListSectionsArgs {
    pub project_id: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct CheckFilterArgs {
    pub query: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FilterViewArgs {
    pub query: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct DispatchArgs {
    pub cmd: Command,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SearchArgs {
    pub query: String,
    /// The page Search was opened from, when the results should stay in it.
    #[serde(default)]
    pub scope: Option<keel_core::search::SearchScope>,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ImportTodoistCsvArgs {
    pub project_name: String,
    pub text: String,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SetReminderSettingsArgs {
    pub settings: ReminderSettings,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SetDiagEnabledArgs {
    pub on: bool,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct SetCompletionMarkArgs {
    pub mark: CompletionMark,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct OpenRequestDoneArgs {
    pub id: u32,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct HoldPageScrollArgs {
    pub on: bool,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct OpenLinkArgs {
    pub url: String,
}

/// Which vibration to play (`haptic`).
#[derive(Debug, Clone, Copy, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum HapticKind {
    /// A task was completed: one quick tap.
    Complete,
    /// A long press registered: one deep pop.
    Press,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct HapticArgs {
    pub kind: HapticKind,
}

#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct DiagLogArgs {
    pub source: String,
    pub msg: String,
}
