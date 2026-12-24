//! `keel-core` for the web UI (`web/src/core`), over wasm-bindgen.
//!
//! Each export takes and returns the ts-rs binding shapes (`web/src/bindings`):
//! inputs are deserialized with serde-wasm-bindgen, outputs serialized with
//! `Serializer::json_compatible()` so `Option` is `null`, maps are plain
//! objects and `i64` is a `number`, exactly as over IPC. The
//! `unchecked_*_type` attributes name those bindings, so the generated
//! `.d.ts` has no `any`. The paths are relative to `web/src/core/pkg/`.
//!
//! Only data rules live here, and only as thin calls into `keel_core`: date
//! strings are parsed here, everything else is `keel_core`'s.

use chrono::{NaiveDate, NaiveDateTime, NaiveTime};
use keel_core::arrange::{self, ArrangeNames, Arrangement, PlacedArrangement};
use keel_core::calendar;
use keel_core::editor::{self, EditorValues, Pick, ReminderDraft};
use keel_core::filter;
use keel_core::ids::Id;
use keel_core::import::todoist::ImportSummary;
use keel_core::lists::{self, DeleteTarget};
use keel_core::markdown::{self, MarkdownLine};
use keel_core::model::{Label, Project, Reminder, Section, Task};
use keel_core::page::{self, PageInput};
use keel_core::postpone;
use keel_core::quickadd;
use keel_core::recurrence::Recurrence;
use keel_core::reminders::{self, ReminderSettings};
use keel_core::settings::{self, MenuKind};
use keel_core::task_view;
use keel_core::views::{self, CardMode, Progress};
use serde::de::DeserializeOwned;
use serde::Serialize;
use wasm_bindgen::prelude::*;

/// Parses a strict `YYYY-MM-DD` date (conversion only: which date a `Due`
/// falls on is `views::due_date_of`, exported as `dueDateOf`).
fn parse_date(s: &str) -> Result<NaiveDate, String> {
    NaiveDate::parse_from_str(s, "%Y-%m-%d")
        .map_err(|_| format!("invalid date \"{s}\": expected YYYY-MM-DD"))
}

/// `parse_date` as a JS error.
fn date(s: &str) -> Result<NaiveDate, JsError> {
    parse_date(s).map_err(|e| JsError::new(&e))
}

/// Parses an `HH:MM` or `HH:MM:SS` time of day.
fn parse_time(s: &str) -> Result<NaiveTime, String> {
    NaiveTime::parse_from_str(s, "%H:%M:%S")
        .or_else(|_| NaiveTime::parse_from_str(s, "%H:%M"))
        .map_err(|_| format!("invalid time \"{s}\": expected HH:MM or HH:MM:SS"))
}

/// Parses a `YYYY-MM-DDTHH:MM[:SS]` local date and time.
fn parse_datetime(s: &str) -> Result<NaiveDateTime, String> {
    NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M:%S")
        .or_else(|_| NaiveDateTime::parse_from_str(s, "%Y-%m-%dT%H:%M"))
        .map_err(|_| format!("invalid date and time \"{s}\": expected YYYY-MM-DDTHH:MM[:SS]"))
}

fn input<T: DeserializeOwned>(name: &str, value: JsValue) -> Result<T, JsError> {
    serde_wasm_bindgen::from_value(value).map_err(|e| JsError::new(&format!("invalid {name}: {e}")))
}

fn output<T: Serialize>(value: &T) -> Result<JsValue, JsError> {
    value
        .serialize(&serde_wasm_bindgen::Serializer::json_compatible())
        .map_err(|e| JsError::new(&format!("serialize: {e}")))
}

/// `views::due_label` for two `YYYY-MM-DD` date strings.
#[wasm_bindgen(js_name = dueLabel)]
pub fn due_label(due: &str, today: &str) -> Result<String, JsError> {
    let due = date(due)?;
    let today = date(today)?;
    Ok(views::due_label(due, today))
}

/// `views::due_date_of`: the calendar date of a task's due as `YYYY-MM-DD`,
/// `null` without one.
#[wasm_bindgen(js_name = dueDateOf, unchecked_return_type = "string | null")]
pub fn due_date_of(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
) -> Result<JsValue, JsError> {
    let task: Task = input("task", task)?;
    output(&views::due_date_of(&task).map(|d| d.format("%Y-%m-%d").to_string()))
}

/// `views::due_time`: the time of day of a task's due as `HH:MM:SS`, `null`
/// for a date-only due or none.
#[wasm_bindgen(js_name = dueTime, unchecked_return_type = "string | null")]
pub fn due_time(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
) -> Result<JsValue, JsError> {
    let task: Task = input("task", task)?;
    output(&views::due_time(&task).map(|t| t.format("%H:%M:%S").to_string()))
}

/// `views::time_label` for an `HH:MM[:SS]` string.
#[wasm_bindgen(js_name = timeLabel)]
pub fn time_label(time: &str) -> Result<String, JsError> {
    Ok(views::time_label(
        parse_time(time).map_err(|e| JsError::new(&e))?,
    ))
}

/// `views::progress`: a parent's sub-task counts, `null` when it has none.
#[wasm_bindgen(js_name = progress, unchecked_return_type = "import('../../bindings').Progress | null")]
pub fn progress(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] parent: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let parent: Id = input("parent", parent)?;
    let all: Vec<Task> = input("all", all)?;
    let today = date(today)?;
    output(&views::progress(&parent, &all, today))
}

/// `streak::streak_text`: a streak in words, in its repeat's unit.
#[wasm_bindgen(js_name = streakText)]
pub fn streak_text(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
) -> Result<String, JsError> {
    let task: Task = input("task", task)?;
    Ok(keel_core::streak::streak_text(&task))
}

/// `views::sidebar_counts`: the numbers beside the sidebar's rows.
#[allow(clippy::too_many_arguments)]
#[wasm_bindgen(js_name = sidebarCounts, unchecked_return_type = "import('../../bindings').SidebarCounts")]
pub fn sidebar_counts(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').PlacedArrangement[]")]
    arrangements: JsValue,
    today: &str,
    upcoming_days: i32,
    show_subtasks: bool,
) -> Result<JsValue, JsError> {
    let all: Vec<Task> = input("all", all)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    let arrangements: Vec<PlacedArrangement> = input("arrangements", arrangements)?;
    let today = date(today)?;
    let pages = views::CountPages {
        names: ArrangeNames {
            projects: &projects,
            sections: &sections,
            labels: &labels,
        },
        arrangements: &arrangements,
    };
    output(&views::sidebar_counts(
        &all,
        &pages,
        today,
        i64::from(upcoming_days),
        show_subtasks,
    ))
}

/// `lists::delete_question`: what Delete asks before a project, section, label or filter goes.
#[wasm_bindgen(js_name = deleteQuestion, unchecked_return_type = "import('../../bindings').DeleteQuestion")]
pub fn delete_question(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').DeleteTarget")] target: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
) -> Result<JsValue, JsError> {
    let target: DeleteTarget = input("target", target)?;
    let all: Vec<Task> = input("all", all)?;
    let sections: Vec<Section> = input("sections", sections)?;
    output(&lists::delete_question(&target, &all, &sections))
}

/// `lists::label_name_problem`: why a label can't have this name, or nothing.
#[wasm_bindgen(js_name = labelNameProblem, unchecked_return_type = "string | null")]
pub fn label_name_problem(name: &str) -> Result<JsValue, JsError> {
    output(&keel_core::lists::label_name_problem(name))
}

/// `lists::existing_label`: the label a typed name already belongs to, other than `except`.
#[wasm_bindgen(js_name = existingLabel, unchecked_return_type = "string | null")]
pub fn existing_label(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    name: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id | null")] except: JsValue,
) -> Result<JsValue, JsError> {
    let labels: Vec<Label> = input("labels", labels)?;
    let except: Option<Id> = input("except", except)?;
    output(&lists::existing_label(&labels, name, except.as_ref()))
}

/// `page::has_completed_list`: whether a page can show its completed tasks.
#[wasm_bindgen(js_name = hasCompletedList)]
pub fn has_completed_list(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').PageKind")] kind: JsValue,
) -> Result<bool, JsError> {
    let kind: page::PageKind = input("kind", kind)?;
    Ok(page::has_completed_list(&kind))
}

/// `page::page_cards`: how a list page draws its tasks.
#[wasm_bindgen(js_name = pageCards, unchecked_return_type = "import('../../bindings').PageCards")]
pub fn page_cards(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').PageInput")] page: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let page: PageInput = input("page", page)?;
    let all: Vec<Task> = input("all", all)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    let names = ArrangeNames {
        projects: &projects,
        sections: &sections,
        labels: &labels,
    };
    output(&page::page_cards(page, &all, &names, date(today)?))
}

/// `views::label_choices`: the labels picker's rows.
#[wasm_bindgen(js_name = labelChoices, unchecked_return_type = "import('../../bindings').LabelChoice[]")]
pub fn label_choices(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    #[wasm_bindgen(unchecked_param_type = "string[]")] selected: JsValue,
    query: &str,
) -> Result<JsValue, JsError> {
    let labels: Vec<Label> = input("labels", labels)?;
    let selected: Vec<String> = input("selected", selected)?;
    output(&views::label_choices(&labels, &selected, query))
}

/// `views::label_chosen`: whether a name is among the chosen labels.
#[wasm_bindgen(js_name = labelChosen)]
pub fn label_chosen(
    #[wasm_bindgen(unchecked_param_type = "string[]")] selected: JsValue,
    name: &str,
) -> Result<bool, JsError> {
    let selected: Vec<String> = input("selected", selected)?;
    Ok(views::label_chosen(&selected, name))
}

/// `views::label_groups`: a task's labels grouped by color, in added order.
#[wasm_bindgen(js_name = labelGroups, unchecked_return_type = "import('../../bindings').LabelGroup[]")]
pub fn label_groups(
    #[wasm_bindgen(unchecked_param_type = "string[]")] task_labels: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    let task_labels: Vec<String> = input("task_labels", task_labels)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&views::label_groups(&task_labels, &labels))
}

/// `views::cards`: groups a view's matched tasks into cards.
#[wasm_bindgen(js_name = cards, unchecked_return_type = "import('../../bindings').Card[]")]
pub fn cards(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] matched: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').CardMode")] mode: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let matched: Vec<Task> = input("matched", matched)?;
    let all: Vec<Task> = input("all", all)?;
    let mode: CardMode = input("mode", mode)?;
    let today = date(today)?;
    output(&views::cards(matched, &all, mode, today))
}

/// `arrange::summary`: an arrangement in words, for the toolbar.
#[wasm_bindgen(js_name = arrangementSummary)]
pub fn arrangement_summary(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Arrangement")]
    arrangement: JsValue,
) -> Result<String, JsError> {
    let arrangement: Arrangement = input("arrangement", arrangement)?;
    Ok(arrange::summary(&arrangement))
}

/// `Arrangement::flags`: whether an arrangement filters and whether it sorts.
#[wasm_bindgen(js_name = arrangementFlags, unchecked_return_type = "import('../../bindings').ArrangementFlags")]
pub fn arrangement_flags(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Arrangement")]
    arrangement: JsValue,
) -> Result<JsValue, JsError> {
    let arrangement: Arrangement = input("arrangement", arrangement)?;
    output(&arrangement.flags())
}

/// `arrange::sort_choices`: the fields in menu order with their direction labels.
#[wasm_bindgen(js_name = sortChoices, unchecked_return_type = "import('../../bindings').SortChoice[]")]
pub fn sort_choices() -> Result<JsValue, JsError> {
    output(&arrange::sort_choices())
}

/// `arrange::default_order`: the sort panel's line on how the page lists its tasks.
#[wasm_bindgen(js_name = defaultOrder)]
pub fn default_order(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ViewPlace")] place: JsValue,
    sorted: bool,
) -> Result<String, JsError> {
    let place: arrange::ViewPlace = input("place", place)?;
    Ok(arrange::default_order(&place, sorted))
}

/// `views::priority_name`: "Priority 1" to "Priority 3", "No priority" for 4.
#[wasm_bindgen(js_name = priorityName)]
pub fn priority_name(level: u8) -> String {
    views::priority_name(level)
}

/// `views::due_bucket`: which coloured chip a `YYYY-MM-DD` due gets.
#[wasm_bindgen(js_name = dueBucket, unchecked_return_type = "import('../../bindings').DueBucket")]
pub fn due_bucket(due: &str, today: &str) -> Result<JsValue, JsError> {
    let due = date(due)?;
    let today = date(today)?;
    output(&views::due_bucket(due, today))
}

/// `Progress::all_done`: at least one counted sub-task, and all checked.
#[wasm_bindgen(js_name = allDone)]
pub fn all_done(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Progress")] progress: JsValue,
) -> Result<bool, JsError> {
    let progress: Progress = input("progress", progress)?;
    Ok(progress.all_done())
}

/// `views::upcoming_tasks`: the overdue ones from Today's tasks, then the window.
#[wasm_bindgen(js_name = upcomingTasks, unchecked_return_type = "import('../../bindings').Task[]")]
pub fn upcoming_tasks(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] today_tasks: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] window: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let today_tasks: Vec<Task> = input("todayTasks", today_tasks)?;
    let window: Vec<Task> = input("window", window)?;
    let today = date(today)?;
    output(&views::upcoming_tasks(today_tasks, window, today))
}

/// `views::deadline_urgent` for two `YYYY-MM-DD` dates.
#[wasm_bindgen(js_name = deadlineUrgent)]
pub fn deadline_urgent(deadline: &str, today: &str) -> Result<bool, JsError> {
    let deadline = date(deadline)?;
    let today = date(today)?;
    Ok(views::deadline_urgent(deadline, today))
}

/// `reminders::reminder_label` for each of `task`'s reminders: "30 min
/// before", "On the day" (no time), "Tuesday 9 AM".
#[wasm_bindgen(js_name = reminderLabels, unchecked_return_type = "string[]")]
pub fn reminder_labels(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Reminder[]")]
    reminders: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let reminders: Vec<Reminder> = input("reminders", reminders)?;
    let task: Task = input("task", task)?;
    let today = date(today)?;
    let timed = views::due_time(&task).is_some();
    let labels: Vec<String> = reminders
        .iter()
        .map(|r| reminders::reminder_label(r, timed, today))
        .collect();
    output(&labels)
}

/// `views::day_subtitle` for a `YYYY-MM-DD` date: "Friday 30 Oct".
#[wasm_bindgen(js_name = daySubtitle)]
pub fn day_subtitle(today: &str) -> Result<String, JsError> {
    Ok(views::day_subtitle(date(today)?))
}

/// `Progress::long`: "2 of 5".
#[wasm_bindgen(js_name = progressLong)]
pub fn progress_long(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Progress")] progress: JsValue,
) -> Result<String, JsError> {
    let progress: Progress = input("progress", progress)?;
    Ok(progress.long())
}

/// `task_view::field_layout`: the fields card's rows and pills.
#[wasm_bindgen(js_name = fieldLayout, unchecked_return_type = "import('../../bindings').FieldLayout")]
pub fn field_layout(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    streak: bool,
    inbox_id: String,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    output(&task_view::field_layout(&v, streak, &Id::from(inbox_id)))
}

/// `task_view::detail`: what one level of the task view renders; `null` for an unknown id.
#[wasm_bindgen(js_name = taskDetail, unchecked_return_type = "import('../../bindings').TaskDetail | null")]
pub fn task_detail(
    id: String,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    show_completed: bool,
    today: &str,
) -> Result<JsValue, JsError> {
    let all: Vec<Task> = input("all", all)?;
    let today = date(today)?;
    output(&task_view::detail(
        &Id::from(id),
        &all,
        show_completed,
        today,
    ))
}

/// `task_view::parent_choices`: the tasks a task can be made a sub-task of.
#[wasm_bindgen(js_name = parentChoices, unchecked_return_type = "import('../../bindings').ParentChoice[]")]
pub fn parent_choices(
    id: String,
    query: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let all: Vec<Task> = input("all", all)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let today = date(today)?;
    output(&task_view::parent_choices(
        &Id::from(id),
        query,
        &all,
        &projects,
        &sections,
        today,
    ))
}

/// `views::chain`: a task's ancestors from the top, then the task itself.
#[wasm_bindgen(js_name = chain, unchecked_return_type = "string[]")]
pub fn chain(
    id: String,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task[]")] all: JsValue,
) -> Result<JsValue, JsError> {
    let all: Vec<Task> = input("all", all)?;
    output(&views::chain(&Id::from(id), &all))
}

/// An optional `YYYY-MM-DD` (`null` or `""` is none).
fn opt_date(name: &str, value: JsValue) -> Result<Option<NaiveDate>, JsError> {
    let s: Option<String> = input(name, value)?;
    match s.filter(|s| !s.is_empty()) {
        Some(s) => Ok(Some(date(&s)?)),
        None => Ok(None),
    }
}

/// `EditorValues::blank`.
#[wasm_bindgen(js_name = blankValues, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn blank_values(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] project_id: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id | null")]
    section_id: JsValue,
    date: String,
    #[wasm_bindgen(unchecked_param_type = "string[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    output(&EditorValues::blank(
        input("projectId", project_id)?,
        input("sectionId", section_id)?,
        date,
        input("labels", labels)?,
    ))
}

/// `EditorValues::from_task`.
#[wasm_bindgen(js_name = valuesFromTask, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn values_from_task(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
) -> Result<JsValue, JsError> {
    let task: Task = input("task", task)?;
    output(&EditorValues::from_task(&task))
}

/// `editor::editor_view`: everything the editor draws for its values.
#[allow(clippy::too_many_arguments)]
#[wasm_bindgen(js_name = editorView, unchecked_return_type = "import('../../bindings').EditorView")]
pub fn editor_view(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    quick_add: bool,
    #[wasm_bindgen(unchecked_param_type = "string | null")] keep_label: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Recurrence | null")]
    existing: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
    all_day_time: Option<String>,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let keep: Option<String> = input("keepLabel", keep_label)?;
    let existing: Option<Recurrence> = input("existing", existing)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&editor::editor_view(
        &v,
        quick_add,
        keep.as_deref(),
        existing,
        &projects,
        &sections,
        &labels,
        date(today)?,
        all_day_time.as_deref(),
    ))
}

/// `editor::with_title`: the values after the title is retyped.
#[wasm_bindgen(js_name = withTitle, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn with_title(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    text: String,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    output(&editor::with_title(&v, text))
}

/// `editor::with_stored_plain`: the values with every phrase in the title marked plain.
#[wasm_bindgen(js_name = withStoredPlain, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn with_stored_plain(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    output(&editor::with_stored_plain(
        &v,
        &projects,
        &sections,
        date(today)?,
    ))
}

#[derive(serde::Serialize)]
struct AppliedTitle {
    values: EditorValues,
    rule: Option<Recurrence>,
}

/// `editor::apply_title`: an edited title applied; `null` when it has no name besides its phrases.
#[wasm_bindgen(js_name = applyTitle, unchecked_return_type = "{ values: import('../../bindings').EditorValues; rule: import('../../bindings').Recurrence | null } | null")]
pub fn apply_title(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Recurrence | null")]
    existing: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let existing: Option<Recurrence> = input("existing", existing)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let applied = editor::apply_title(&v, existing, &projects, &sections, date(today)?)
        .map(|(values, rule)| AppliedTitle { values, rule });
    output(&applied)
}

/// `editor::apply_pick`.
#[wasm_bindgen(js_name = applyPick, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn apply_pick(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorPick")] pick: JsValue,
    quick_add: bool,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let mut v: EditorValues = input("values", values)?;
    let pick: Pick = input("pick", pick)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    editor::apply_pick(&mut v, &pick, quick_add, &projects, &sections, date(today)?);
    output(&v)
}

/// `editor::toggle_label`.
#[wasm_bindgen(js_name = toggleLabel, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn toggle_label(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    name: &str,
    quick_add: bool,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let mut v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    editor::toggle_label(&mut v, name, quick_add, &projects, &sections, date(today)?);
    output(&v)
}

/// `editor::unhighlight_at`: the values with the phrase ending at the caret
/// (UTF-16 units) turned plain; `null` when no highlight ends there.
#[wasm_bindgen(js_name = unhighlightAt, unchecked_return_type = "import('../../bindings').EditorValues | null")]
pub fn unhighlight_at(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
    caret: usize,
) -> Result<JsValue, JsError> {
    let mut v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let changed = editor::unhighlight_at(&mut v, &projects, &sections, date(today)?, caret);
    output(&changed.then_some(v))
}

/// `suggest::suggest`: the names offered for the word at the caret (UTF-16
/// units), or `null` for no list.
#[wasm_bindgen(js_name = titleSuggestions, unchecked_return_type = "import('../../bindings').Suggestions | null")]
pub fn title_suggestions(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
    caret: usize,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&keel_core::suggest::suggest(
        &v,
        &projects,
        &sections,
        &labels,
        date(today)?,
        caret,
    ))
}

/// `markdown::read`: a description's lines and styles.
#[wasm_bindgen(js_name = readMarkdown, unchecked_return_type = "import('../../bindings').Markdown")]
pub fn read_markdown(description: &str) -> Result<JsValue, JsError> {
    output(&markdown::read(description))
}

/// `markdown::read_for_editing`: a description's lines for its field.
#[wasm_bindgen(js_name = markdownForEditing, unchecked_return_type = "import('../../bindings').MarkdownLine[]")]
pub fn markdown_for_editing(description: &str) -> Result<JsValue, JsError> {
    output(&markdown::read_for_editing(description))
}

/// `markdown::write`: the description the edited lines are stored as.
#[wasm_bindgen(js_name = writeMarkdown)]
pub fn write_markdown(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').MarkdownLine[]")]
    lines: JsValue,
) -> Result<String, JsError> {
    let lines: Vec<MarkdownLine> = input("lines", lines)?;
    Ok(markdown::write(&lines))
}

/// `markdown::typed_marks`: the line once its typed marks are read, or `null`.
#[wasm_bindgen(js_name = typedMarks, unchecked_return_type = "import('../../bindings').MarkdownLine | null")]
pub fn typed_marks(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').MarkdownLine")] line: JsValue,
) -> Result<JsValue, JsError> {
    let line: MarkdownLine = input("line", line)?;
    output(&markdown::typed_marks(&line))
}

/// `filter::read`: a filter query cut into segments, with its problem and fix.
#[wasm_bindgen(js_name = filterReading, unchecked_return_type = "import('../../bindings').FilterReading")]
pub fn filter_reading(
    query: &str,
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&filter::read(
        query,
        date(today)?,
        &projects,
        &sections,
        &labels,
    ))
}

/// `filter::broken`: the saved filters whose query doesn't read any more, with why.
#[wasm_bindgen(js_name = brokenFilters, unchecked_return_type = "import('../../bindings').BrokenFilter[]")]
pub fn broken_filters(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Filter[]")] filters: JsValue,
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    let filters: Vec<keel_core::model::Filter> = input("filters", filters)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&filter::broken(
        &filters,
        date(today)?,
        &projects,
        &sections,
        &labels,
    ))
}

/// `filter::help`: the filter editors' example terms and the line on combining them.
#[wasm_bindgen(js_name = filterHelp, unchecked_return_type = "import('../../bindings').FilterHelp")]
pub fn filter_help(
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&filter::help(date(today)?, &projects, &sections, &labels))
}

/// `filter::insert_term`: `term` put into `query` at `caret` (UTF-16 units).
#[wasm_bindgen(js_name = filterInsertTerm, unchecked_return_type = "import('../../bindings').Inserted")]
pub fn filter_insert_term(
    query: &str,
    caret: usize,
    term: &str,
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
) -> Result<JsValue, JsError> {
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    let names = filter::names_of(&projects, &sections, &labels);
    output(&filter::insert_term(
        query,
        caret,
        term,
        date(today)?,
        &names,
    ))
}

/// `filter::unhighlight`: the query with the term ending at the caret
/// (UTF-16 units) quoted; `null` when no term ends there.
#[wasm_bindgen(js_name = filterUnhighlightAt)]
pub fn filter_unhighlight_at(
    query: &str,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
    caret: usize,
) -> Result<Option<String>, JsError> {
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    let names = filter::names_of(&projects, &sections, &labels);
    Ok(filter::unhighlight(
        query,
        date(today)?,
        &names,
        editor::byte_at_utf16(query, caret),
    ))
}

/// `editor::location_choices`: the project / section menu's items.
#[wasm_bindgen(js_name = locationChoices, unchecked_return_type = "import('../../bindings').LocationChoice[]")]
pub fn location_choices(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
) -> Result<JsValue, JsError> {
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    output(&editor::location_choices(&projects, &sections))
}

/// `editor::location_pick`.
#[wasm_bindgen(js_name = locationPick, unchecked_return_type = "import('../../bindings').EditorPick")]
pub fn location_pick(value: &str) -> Result<JsValue, JsError> {
    output(&editor::location_pick(value))
}

/// `editor::location_text`: "Project" or "Project / Section" ("Inbox" for an unknown project).
#[wasm_bindgen(js_name = locationText)]
pub fn location_text(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] project_id: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id | null")]
    section_id: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
) -> Result<String, JsError> {
    let project_id: Id = input("projectId", project_id)?;
    let section_id: Option<Id> = input("sectionId", section_id)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    Ok(editor::location_text(
        &project_id,
        section_id.as_ref(),
        &projects,
        &sections,
    ))
}

/// `editor::repeat_text`: a rule as text ("Every Mon, Wed").
#[wasm_bindgen(js_name = repeatText)]
pub fn repeat_text(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Recurrence")] rule: JsValue,
) -> Result<String, JsError> {
    let rule: Recurrence = input("rule", rule)?;
    Ok(editor::repeat_text(&rule))
}

/// `editor::read_repeat`: what the Repeat menu's field reads, or null.
#[wasm_bindgen(js_name = readRepeat, unchecked_return_type = "import('../../bindings').RepeatReading | null")]
pub fn read_repeat(text: &str, date_value: &str, today: &str) -> Result<JsValue, JsError> {
    output(&editor::read_repeat(text, date_value, date(today)?))
}

/// `ReminderDraft::from_reminder`: a stored reminder as the editor edits it.
#[wasm_bindgen(js_name = reminderDraftOf, unchecked_return_type = "import('../../bindings').ReminderDraft")]
pub fn reminder_draft_of(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Reminder")] reminder: JsValue,
) -> Result<JsValue, JsError> {
    let reminder: Reminder = input("reminder", reminder)?;
    output(&ReminderDraft::from_reminder(&reminder))
}

/// `editor::add_plan`: what adding the editor's task sends.
#[wasm_bindgen(js_name = addPlan, unchecked_return_type = "import('../../bindings').AddPlan")]
pub fn add_plan(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&editor::add_plan(
        &v,
        &projects,
        &sections,
        &labels,
        date(today)?,
    ))
}

/// `editor::new_names`: the names the save prompt lists.
#[wasm_bindgen(js_name = newNames, unchecked_return_type = "import('../../bindings').NewNames")]
pub fn new_names(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Label[]")] labels: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    let labels: Vec<Label> = input("labels", labels)?;
    output(&editor::new_names(
        &v,
        &projects,
        &sections,
        &labels,
        date(today)?,
    ))
}

/// `editor::keep_as_text`: the typed names left as plain text.
#[wasm_bindgen(js_name = keepAsText, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn keep_as_text(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').NewNames")] names: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Project[]")] projects: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Section[]")] sections: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let names: editor::NewNames = input("names", names)?;
    let projects: Vec<Project> = input("projects", projects)?;
    let sections: Vec<Section> = input("sections", sections)?;
    output(&editor::keep_as_text(
        &v,
        &names,
        &projects,
        &sections,
        date(today)?,
    ))
}

/// `editor::with_project`: the values moved to a just-created project.
#[wasm_bindgen(js_name = withProject, unchecked_return_type = "import('../../bindings').EditorValues")]
pub fn with_project(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] values: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] project_id: JsValue,
) -> Result<JsValue, JsError> {
    let v: EditorValues = input("values", values)?;
    let project_id: Id = input("projectId", project_id)?;
    output(&editor::with_project(&v, project_id))
}

/// `editor::task_with_project`: a `TaskAdd` moved to a just-created project.
#[wasm_bindgen(js_name = taskWithProject, unchecked_return_type = "import('../../bindings').Action")]
pub fn task_with_project(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Action")] task: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] project_id: JsValue,
) -> Result<JsValue, JsError> {
    let task: keel_core::commands::Action = input("task", task)?;
    let project_id: Id = input("projectId", project_id)?;
    output(&editor::task_with_project(task, project_id))
}

/// `editor::edit_plan`: what saving an edit sends.
#[wasm_bindgen(js_name = editPlan, unchecked_return_type = "import('../../bindings').EditPlan")]
pub fn edit_plan(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] id: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] before: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] after: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Recurrence | null")]
    existing: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let id: Id = input("id", id)?;
    let before: EditorValues = input("before", before)?;
    let after: EditorValues = input("after", after)?;
    let existing: Option<Recurrence> = input("existing", existing)?;
    output(&editor::edit_plan(
        &id,
        &before,
        &after,
        existing,
        date(today)?,
    ))
}

/// `views::moved_note`: "Moved from Wed 21 Oct" for a moved occurrence, or null.
#[wasm_bindgen(js_name = movedNote)]
pub fn moved_note(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
) -> Result<Option<String>, JsError> {
    let task: Task = input("task", task)?;
    Ok(views::moved_note(&task))
}

/// `postpone::next_occurrence`: where skipping the task's occurrence takes it, or null.
#[wasm_bindgen(js_name = nextOccurrence, unchecked_return_type = "import('../../bindings').NextOccurrence | null")]
pub fn next_occurrence(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Task")] task: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let task: Task = input("task", task)?;
    output(&postpone::next_occurrence(&task, date(today)?))
}

/// `editor::moves_occurrence`: whether saving `after` moves one occurrence of a repeating task.
#[wasm_bindgen(js_name = movesOccurrence)]
pub fn moves_occurrence(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] before: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').EditorValues")] after: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Recurrence | null")]
    existing: JsValue,
) -> Result<bool, JsError> {
    let before: EditorValues = input("before", before)?;
    let after: EditorValues = input("after", after)?;
    let existing: Option<Recurrence> = input("existing", existing)?;
    Ok(editor::moves_occurrence(&before, &after, existing.as_ref()))
}

/// `editor::reminder_actions`.
#[wasm_bindgen(js_name = reminderActions, unchecked_return_type = "import('../../bindings').Action[]")]
pub fn reminder_actions(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Id")] task_id: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ReminderDraft[]")]
    before: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ReminderDraft[]")]
    after: JsValue,
) -> Result<JsValue, JsError> {
    let task_id: Id = input("taskId", task_id)?;
    let before: Vec<ReminderDraft> = input("before", before)?;
    let after: Vec<ReminderDraft> = input("after", after)?;
    output(&editor::reminder_actions(&task_id, &before, &after))
}

/// The all-day reminder time a new install starts with (`HH:MM`), for when
/// the saved one can't be read.
#[wasm_bindgen(js_name = defaultAllDayTime)]
pub fn default_all_day_time() -> Option<String> {
    ReminderSettings::default()
        .all_day_time
        .map(|t| t.format("%H:%M").to_string())
}

/// `editor::reminder_choices`: what the Reminders picker offers. `all_day`
/// is the all-day reminder time (`HH:MM`, `null` when off).
#[wasm_bindgen(js_name = reminderChoices, unchecked_return_type = "import('../../bindings').ReminderChoices")]
pub fn reminder_choices(
    has_due: bool,
    has_time: bool,
    all_day: Option<String>,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ReminderDraft[]")]
    drafts: JsValue,
    today: &str,
) -> Result<JsValue, JsError> {
    let drafts: Vec<ReminderDraft> = input("drafts", drafts)?;
    let all_day = all_day
        .as_deref()
        .map(parse_time)
        .transpose()
        .map_err(|e| JsError::new(&format!("allDay: {e}")))?;
    output(&editor::reminder_choices(
        has_due,
        has_time,
        all_day,
        &drafts,
        date(today)?,
    ))
}

/// `editor::custom_reminder_at`: `YYYY-MM-DDTHH:MM`, `null` without a date and a time.
#[wasm_bindgen(js_name = customReminderAt, unchecked_return_type = "string | null")]
pub fn custom_reminder_at(text: &str, today: &str) -> Result<JsValue, JsError> {
    output(&editor::custom_reminder_at(text, date(today)?))
}

/// `editor::quick_dates`: (label, hint, `YYYY-MM-DD`).
#[wasm_bindgen(js_name = quickDates, unchecked_return_type = "Array<[string, string, string]>")]
pub fn quick_dates(today: &str) -> Result<JsValue, JsError> {
    let out: Vec<(&str, String, String)> = editor::quick_dates(date(today)?)
        .into_iter()
        .map(|(l, h, d)| (l, h, d.format("%Y-%m-%d").to_string()))
        .collect();
    output(&out)
}

/// `calendar::month_view`. `week_start` is 1 = Monday … 7 = Sunday, as
/// `weekStartDay` gives it; 6 is Saturday, anything else Monday.
#[wasm_bindgen(js_name = monthView, unchecked_return_type = "import('../../bindings').MonthView")]
pub fn month_view(
    year: i32,
    month: u32,
    week_start: u8,
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "string | null")] selected: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Repeats | null")]
    repeats: JsValue,
) -> Result<JsValue, JsError> {
    let selected = opt_date("selected", selected)?;
    let repeats: Option<calendar::Repeats> = input("repeats", repeats)?;
    output(&calendar::month_view(
        year,
        month,
        calendar::weekday_from_number(week_start),
        date(today)?,
        selected,
        repeats.as_ref(),
    ))
}

/// `calendar::week_start` as 1 (Monday) … 7 (Sunday): the calendar's first
/// column from the device's saved choice and its region's first day.
#[wasm_bindgen(js_name = weekStartDay)]
pub fn week_start_day(saved: Option<String>, region_first_day: u8) -> u8 {
    calendar::week_start_day(calendar::week_start(saved.as_deref(), region_first_day))
}

/// `settings::week_start_menu`: Settings' "Start week on" menu.
#[wasm_bindgen(js_name = weekStartMenu, unchecked_return_type = "import('../../bindings').SettingMenu")]
pub fn week_start_menu(saved: Option<String>, region_first_day: u8) -> Result<JsValue, JsError> {
    output(&settings::week_start_menu(
        saved.as_deref(),
        region_first_day,
    ))
}

/// `calendar::year_choices`.
#[wasm_bindgen(js_name = yearChoices, unchecked_return_type = "number[]")]
pub fn year_choices(today: &str, shown: i32) -> Result<JsValue, JsError> {
    output(&calendar::year_choices(date(today)?, shown))
}

/// `calendar::month_first_weeks`. `week_start` as in `monthView`.
#[wasm_bindgen(js_name = monthFirstWeeks, unchecked_return_type = "number[]")]
pub fn month_first_weeks(
    first_year: i32,
    last_year: i32,
    week_start: u8,
) -> Result<JsValue, JsError> {
    output(&calendar::month_first_weeks(
        first_year,
        last_year,
        calendar::weekday_from_number(week_start),
    ))
}

/// `calendar::week_rows`. `week_start` as in `monthView`.
#[allow(clippy::too_many_arguments)]
#[wasm_bindgen(js_name = weekRows, unchecked_return_type = "import('../../bindings').DayCell[][]")]
pub fn week_rows(
    first_year: i32,
    week_start: u8,
    from: u32,
    count: u32,
    shown_year: i32,
    shown_month: u32,
    today: &str,
    #[wasm_bindgen(unchecked_param_type = "string | null")] selected: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Repeats | null")]
    repeats: JsValue,
) -> Result<JsValue, JsError> {
    let selected = opt_date("selected", selected)?;
    let repeats: Option<calendar::Repeats> = input("repeats", repeats)?;
    output(&calendar::week_rows(
        first_year,
        calendar::weekday_from_number(week_start),
        from,
        count,
        (shown_year, shown_month),
        date(today)?,
        selected,
        repeats.as_ref(),
    ))
}

/// `calendar::Repeats::next_days`: the Repeat menu's next dates ("Tue 8 Dec").
#[wasm_bindgen(js_name = repeatNextDays, unchecked_return_type = "string[]")]
pub fn repeat_next_days(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').Repeats")] repeats: JsValue,
    today: &str,
    count: usize,
) -> Result<JsValue, JsError> {
    let repeats: calendar::Repeats = input("repeats", repeats)?;
    output(&repeats.next_days(date(today)?, count))
}

/// `calendar::MONTHS`.
#[wasm_bindgen(js_name = monthNames, unchecked_return_type = "string[]")]
pub fn month_names() -> Result<JsValue, JsError> {
    output(&calendar::MONTHS)
}

/// A typed time ("5pm", "17:30") as `HH:MM`; `null` when it isn't one.
#[wasm_bindgen(js_name = typedTime, unchecked_return_type = "string | null")]
pub fn typed_time(text: &str) -> Result<JsValue, JsError> {
    output(&quickadd::parse_time(text).map(|t| t.format("%H:%M").to_string()))
}

#[cfg(test)]
mod tests {
    use super::{parse_date, parse_time};
    use chrono::{NaiveDate, NaiveTime};

    #[test]
    fn parses_a_date() {
        assert_eq!(
            parse_date("2026-10-30"),
            Ok(NaiveDate::from_ymd_opt(2026, 10, 30).unwrap())
        );
    }

    #[test]
    fn rejects_malformed_dates() {
        // Strict: a datetime is not a date (use dueDateOf for a Due).
        for bad in [
            "",
            "30/10/2026",
            "2026-13-01",
            "2026-10-30T17:00:00",
            "2026-10-30 17:00",
            "2026-10-30x",
        ] {
            assert_eq!(
                parse_date(bad),
                Err(format!("invalid date \"{bad}\": expected YYYY-MM-DD")),
                "{bad}"
            );
        }
    }

    #[test]
    fn parses_times() {
        let t = NaiveTime::from_hms_opt(17, 30, 0).unwrap();
        assert_eq!(parse_time("17:30"), Ok(t));
        assert_eq!(parse_time("17:30:00"), Ok(t));
    }

    #[test]
    fn rejects_malformed_times() {
        assert_eq!(
            parse_time("5pm"),
            Err("invalid time \"5pm\": expected HH:MM or HH:MM:SS".to_string())
        );
        assert_eq!(
            parse_time("25:00"),
            Err("invalid time \"25:00\": expected HH:MM or HH:MM:SS".to_string())
        );
    }
}

/// `settings::reminder_menus`: the three reminder menus in Settings.
#[wasm_bindgen(js_name = reminderMenus, unchecked_return_type = "import('../../bindings').ReminderMenus")]
pub fn reminder_menus(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ReminderSettings")]
    settings: JsValue,
) -> Result<JsValue, JsError> {
    let settings: ReminderSettings = input("settings", settings)?;
    output(&settings::reminder_menus(&settings))
}

/// `settings::pick_setting`: the settings after a pick in one menu.
#[wasm_bindgen(js_name = pickSetting, unchecked_return_type = "import('../../bindings').ReminderSettings")]
pub fn pick_setting(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ReminderSettings")]
    settings: JsValue,
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').MenuKind")] kind: JsValue,
    value: &str,
) -> Result<JsValue, JsError> {
    let settings: ReminderSettings = input("settings", settings)?;
    let kind: MenuKind = input("kind", kind)?;
    output(&settings::pick_setting(&settings, kind, value))
}

/// `settings::upcoming_when` for a planned reminder's `at` and a
/// `YYYY-MM-DD` today.
#[wasm_bindgen(js_name = upcomingWhen)]
pub fn upcoming_when(at: &str, today: &str) -> Result<String, JsError> {
    let at = parse_datetime(at).map_err(|e| JsError::new(&e))?;
    let today = date(today)?;
    Ok(settings::upcoming_when(at, today))
}

/// `settings::import_line`: one imported file's result line.
#[wasm_bindgen(js_name = importLine)]
pub fn import_line(
    #[wasm_bindgen(unchecked_param_type = "import('../../bindings').ImportSummary")]
    summary: JsValue,
) -> Result<String, JsError> {
    let summary: ImportSummary = input("summary", summary)?;
    Ok(settings::import_line(&summary))
}
