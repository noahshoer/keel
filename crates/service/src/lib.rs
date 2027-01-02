//! Platform-free application service: owns the local store, seeds the Inbox,
//! and exposes dispatch/query operations. The Tauri layer is a thin wrapper
//! over this.

#![warn(missing_docs)]

pub mod diag;

use chrono::{Local, NaiveDate, NaiveDateTime};
use keel_core::arrange::{ArrangeNames, PlacedArrangement, ViewPlace};
use keel_core::commands::{apply_at, Action, ApplyResult, Command};
use keel_core::filter::{self, Expr, FilterContext, FilterError, FilterGroup, FilterNames, Term};
use keel_core::ids::Id;
use keel_core::import::todoist::{self, ImportOp, ImportSummary};
use keel_core::model::{Due, Filter, Label, Project, Reminder, Section, Task};
use keel_core::reminders::{self, PlannedReminder, ReminderSettings};
use keel_core::repository::{RepoError, Repository};
use keel_core::search::{self, SearchResults, SearchScope};
use keel_core::spoken::{
    self, AddAsks, AddLists, AddRequest, SectionChoice, TaskAnswer, TaskRequest,
};
use keel_core::streak;
use keel_core::views::{self, CompletedList, CompletedRange};
use keel_core::widget::{self, CompletionMark, WidgetPages};
use keel_storage::SqliteRepo;

const REMINDER_SETTINGS_KEY: &str = "reminders";
const SCHEDULED_IDS_KEY: &str = "reminders_scheduled_ids";
const DIAG_KEY: &str = "diag_enabled";

/// `local_setting` key for the mark the widgets fill a completed circle with.
const MARK_KEY: &str = "completion_mark";

/// The application service: owns the local store and is the one place the app asks for views, applies commands, searches and plans reminders.
///
/// Every `*_at` method takes an explicit `today` (or `now`) so tests are deterministic; the method without the suffix passes the local clock. Reads apply lazy streak-miss detection and reopen due sub-tasks, saving whatever that changes.
pub struct AppService {
    repo: SqliteRepo,
}

/// Every project, section and label: what pages and filters read names from.
struct Lists {
    projects: Vec<Project>,
    sections: Vec<Section>,
    labels: Vec<Label>,
}

impl Lists {
    /// For a task a shortcut adds.
    fn for_add(&self) -> Result<AddLists<'_>, String> {
        let inbox = self
            .projects
            .iter()
            .find(|p| p.is_inbox)
            .ok_or("Keel has no Inbox to add to.")?;
        Ok(AddLists {
            inbox: &inbox.id,
            projects: &self.projects,
            sections: &self.sections,
            labels: &self.labels,
        })
    }

    fn names(&self) -> ArrangeNames<'_> {
        ArrangeNames {
            projects: &self.projects,
            sections: &self.sections,
            labels: &self.labels,
        }
    }
}

fn today() -> NaiveDate {
    Local::now().date_naive()
}

impl AppService {
    /// Open (and migrate) the store at `path`, seeding a default Inbox on an
    /// empty database. Idempotent across reopen (seeds only when no projects).
    pub fn open(path: &str) -> Result<Self, RepoError> {
        let repo = SqliteRepo::open(path)?;
        let svc = AppService { repo };
        svc.seed_inbox_if_empty()?;
        Ok(svc)
    }

    fn seed_inbox_if_empty(&self) -> Result<(), RepoError> {
        if self.repo.list_projects()?.is_empty() {
            self.repo.upsert_project(&Project::inbox())?;
        }
        Ok(())
    }

    /// Apply a command to the store (idempotent by `uuid`) using today's local date. See [`keel_core::commands::apply_at`].
    pub fn dispatch(&self, cmd: Command) -> Result<ApplyResult, RepoError> {
        self.dispatch_at(cmd, today())
    }

    /// `dispatch` with an explicit date (deterministic for tests).
    pub fn dispatch_at(&self, cmd: Command, today: NaiveDate) -> Result<ApplyResult, RepoError> {
        apply_at(&self.repo, cmd, today)
    }

    /// Every non-deleted task in a project, open and checked, after streak recompute. See [`AppService::list_tasks_at`].
    pub fn list_tasks(&self, project_id: &str) -> Result<Vec<Task>, RepoError> {
        self.list_tasks_at(project_id, today())
    }

    /// Lists a project's tasks, first applying lazy streak-miss detection to
    /// streak-enabled tasks and reopening sub-tasks whose date has come, and
    /// persisting either (design §7).
    pub fn list_tasks_at(
        &self,
        project_id: &str,
        today: NaiveDate,
    ) -> Result<Vec<Task>, RepoError> {
        let tasks = self.repo.list_tasks(&Id::from(project_id))?;
        self.recompute_streaks(tasks, today)
    }

    fn recompute_streaks(
        &self,
        mut tasks: Vec<Task>,
        today: NaiveDate,
    ) -> Result<Vec<Task>, RepoError> {
        for task in tasks.iter_mut() {
            let reopened = task.reopen_if_due(today);
            let before = task.streak_current;
            streak::recompute_miss(task, today);
            if reopened || task.streak_current != before {
                self.repo.upsert_task(task)?;
            }
        }
        Ok(tasks)
    }

    /// Every non-deleted task, open and checked, after streak recompute.
    pub fn all_tasks(&self) -> Result<Vec<Task>, RepoError> {
        self.all_tasks_at(today())
    }

    /// [`AppService::all_tasks`] with an explicit `today`.
    pub fn all_tasks_at(&self, today: NaiveDate) -> Result<Vec<Task>, RepoError> {
        let tasks = self.repo.list_all_tasks()?;
        self.recompute_streaks(tasks, today)
    }

    /// Open (unchecked) tasks across all projects, after streak recompute.
    fn open_tasks(&self, today: NaiveDate) -> Result<Vec<Task>, RepoError> {
        let tasks = self.repo.list_all_tasks()?;
        Ok(self
            .recompute_streaks(tasks, today)?
            .into_iter()
            .filter(|t| !t.checked)
            .collect())
    }

    /// Dated tasks matching `keep`, sorted by due date then priority (high first).
    fn dated_view(
        &self,
        today: NaiveDate,
        keep: impl Fn(NaiveDate) -> bool,
    ) -> Result<Vec<Task>, RepoError> {
        Ok(views::open_by_date(self.open_tasks(today)?, keep))
    }

    /// Today: open tasks due today or overdue, across every project.
    pub fn today_view(&self) -> Result<Vec<Task>, RepoError> {
        self.today_view_at(today())
    }

    /// [`AppService::today_view`] with an explicit `today`.
    pub fn today_view_at(&self, today: NaiveDate) -> Result<Vec<Task>, RepoError> {
        self.dated_view(today, |d| d <= today)
    }

    /// Upcoming: open tasks due in `[today, today + days)`.
    pub fn upcoming_view(&self, days: i64) -> Result<Vec<Task>, RepoError> {
        self.upcoming_view_at(today(), days)
    }

    /// [`AppService::upcoming_view`] with an explicit `today`.
    pub fn upcoming_view_at(&self, today: NaiveDate, days: i64) -> Result<Vec<Task>, RepoError> {
        let end = today + chrono::Duration::days(days);
        self.dated_view(today, |d| d >= today && d < end)
    }

    /// A project's open tasks (dated or not), in manual order.
    pub fn project_view(&self, project_id: &str) -> Result<Vec<Task>, RepoError> {
        self.project_view_at(project_id, today())
    }

    /// [`AppService::project_view`] with an explicit `today`.
    pub fn project_view_at(
        &self,
        project_id: &str,
        today: NaiveDate,
    ) -> Result<Vec<Task>, RepoError> {
        Ok(self
            .list_tasks_at(project_id, today)?
            .into_iter()
            .filter(|t| !t.checked)
            .collect())
    }

    /// Completed (checked) tasks matching `keep`, newest first.
    fn completed(&self, keep: impl Fn(&Task) -> bool) -> Result<Vec<Task>, RepoError> {
        let mut tasks: Vec<Task> = self
            .recompute_streaks(self.repo.list_all_tasks()?, today())?
            .into_iter()
            .filter(|t| t.checked && keep(t))
            .collect();
        tasks.sort_by_key(|t| std::cmp::Reverse(t.completed_at));
        Ok(tasks)
    }

    /// A project's completed tasks inside `range`, newest first (issues #47,
    /// #53), with the ranges its menu offers.
    pub fn completed_in_project(
        &self,
        project_id: &str,
        range: CompletedRange,
    ) -> Result<CompletedList, RepoError> {
        self.completed_in_project_at(project_id, range, today())
    }

    /// [`AppService::completed_in_project`] with an explicit `today`; the
    /// window is `CompletedRange::contains`, on the person's calendar days.
    pub fn completed_in_project_at(
        &self,
        project_id: &str,
        range: CompletedRange,
        today: NaiveDate,
    ) -> Result<CompletedList, RepoError> {
        self.completed_list(|t| t.project_id.as_str() == project_id, range, today)
    }

    /// Completed tasks carrying the label `name` (case-insensitive) inside
    /// `range`, newest first, with the ranges its menu offers (issue #53).
    pub fn completed_with_label(
        &self,
        name: &str,
        range: CompletedRange,
    ) -> Result<CompletedList, RepoError> {
        self.completed_with_label_at(name, range, today())
    }

    /// [`AppService::completed_with_label`] with an explicit `today`.
    pub fn completed_with_label_at(
        &self,
        name: &str,
        range: CompletedRange,
        today: NaiveDate,
    ) -> Result<CompletedList, RepoError> {
        self.completed_list(
            |t| t.labels.iter().any(|l| l.eq_ignore_ascii_case(name)),
            range,
            today,
        )
    }

    /// The completed tasks matching `keep` inside `range` on `today`, and
    /// the ranges worth offering for them (`views::completed_ranges`). A
    /// completion's day is its local calendar day; one with no time shows
    /// only under `CompletedRange::All`.
    fn completed_list(
        &self,
        keep: impl Fn(&Task) -> bool,
        range: CompletedRange,
        today: NaiveDate,
    ) -> Result<CompletedList, RepoError> {
        let day = |t: &Task| t.completed_at.map(|c| c.with_timezone(&Local).date_naive());
        let all = self.completed(keep)?;
        let days: Vec<NaiveDate> = all.iter().filter_map(day).collect();
        let ranges = views::completed_ranges(&days, today);
        let tasks = all
            .into_iter()
            .filter(|t| match day(t) {
                Some(d) => range.contains(d, today),
                None => range == CompletedRange::All,
            })
            .collect();
        Ok(CompletedList { tasks, ranges })
    }

    /// Tasks completed on today's local calendar day, newest first.
    pub fn completed_today(&self) -> Result<Vec<Task>, RepoError> {
        self.completed_today_at(today())
    }

    /// What was completed on `today`'s local calendar day, whatever its due
    /// date, newest first; a repeating task once per completion
    /// (`views::completed_on`).
    pub fn completed_today_at(&self, today: NaiveDate) -> Result<Vec<Task>, RepoError> {
        let tasks = self.recompute_streaks(self.repo.list_all_tasks()?, today)?;
        Ok(views::completed_on(&tasks, today, |c| {
            c.with_timezone(&Local).date_naive()
        }))
    }

    /// Search over open tasks (title matches first, then due date, then
    /// priority) plus the newest matching completed tasks. `query` is the
    /// filter language, so plain words still mean "contains all of these";
    /// when it doesn't parse it is searched as plain words. Comma groups are
    /// one list, and `scope` (the page Search was opened from) limits all of them.
    pub fn search(
        &self,
        query: &str,
        scope: Option<&SearchScope>,
    ) -> Result<SearchResults, RepoError> {
        self.search_at(query, scope, today())
    }

    /// [`AppService::search`] with an explicit `today`.
    pub fn search_at(
        &self,
        query: &str,
        scope: Option<&SearchScope>,
        today: NaiveDate,
    ) -> Result<SearchResults, RepoError> {
        if query.trim().is_empty() {
            return Ok(SearchResults::default());
        }
        let (names, projects, sections) = self.filter_names()?;
        let groups = filter::parse(query, today, &names)
            .unwrap_or_else(|_| vec![Expr::Term(Term::Text(query.trim().to_string()))]);
        let ctx = FilterContext {
            today,
            projects: projects.into_iter().map(|p| (p.id, p.name)).collect(),
            sections: sections.into_iter().map(|s| (s.id, s.name)).collect(),
        };
        let keep = |t: &Task| {
            scope.is_none_or(|s| s.contains(t))
                && groups.iter().any(|g| filter::matches(g, t, &ctx))
        };
        let words = filter::text_words(&groups);
        let mut open: Vec<Task> = self
            .open_tasks(today)?
            .into_iter()
            .filter(|t| keep(t))
            .collect();
        open.sort_by(|a, b| {
            let (da, db) = (views::due_date_of(a), views::due_date_of(b));
            search::rank(a, &words)
                .cmp(&search::rank(b, &words))
                .then(da.is_none().cmp(&db.is_none()))
                .then(da.cmp(&db))
                .then(b.priority.to_api().cmp(&a.priority.to_api()))
                .then(a.child_order.cmp(&b.child_order))
        });
        let mut completed = self.completed(keep)?;
        completed.truncate(50);
        Ok(SearchResults { open, completed })
    }

    /// Imports a Todoist project CSV export as a new project named
    /// `project_name`, through normal commands (so it lands in the command
    /// log). Nothing is created when the file isn't a Todoist export.
    pub fn import_todoist_csv(
        &self,
        project_name: &str,
        text: &str,
    ) -> Result<ImportSummary, String> {
        let items = todoist::parse(text).map_err(|e| e.to_string())?;
        let plan = todoist::plan(&items, today());
        let run = |action: Action| -> Result<Option<Id>, String> {
            let cmd = Command {
                uuid: Id::new().to_string(),
                temp_id: Some("new".to_string()),
                action,
            };
            let result = self.dispatch(cmd).map_err(|e| e.to_string())?;
            Ok(result.id_mapping.get("new").cloned())
        };

        let name = match project_name.trim() {
            "" => "Imported from Todoist".to_string(),
            n => n.to_string(),
        };
        let project_id =
            run(Action::ProjectAdd { name: name.clone() })?.ok_or("The project wasn't created.")?;

        let existing = self.list_labels().map_err(|e| e.to_string())?;
        let mut labels_created = 0;
        for label in &plan.labels {
            if !existing.iter().any(|l| l.name.eq_ignore_ascii_case(label)) {
                run(Action::LabelAdd {
                    name: label.clone(),
                })?;
                labels_created += 1;
            }
        }

        // Ids of what each op created, so later ops can point at them.
        let mut ids: Vec<Option<Id>> = Vec::with_capacity(plan.ops.len());
        let (mut tasks, mut sections) = (0, 0);
        for op in &plan.ops {
            let id = match op {
                ImportOp::Section { name } => {
                    sections += 1;
                    run(Action::SectionAdd {
                        project_id: project_id.clone(),
                        name: name.clone(),
                    })?
                }
                ImportOp::Task { content, .. } if content.trim().is_empty() => None,
                ImportOp::Task {
                    parent,
                    section,
                    content,
                    description,
                    priority,
                    labels,
                    due,
                    recurrence,
                    deadline,
                } => {
                    tasks += 1;
                    let lookup =
                        |key: &Option<usize>| key.and_then(|k| ids.get(k).cloned().flatten());
                    run(Action::TaskAdd {
                        content: content.clone(),
                        project_id: project_id.clone(),
                        description: (!description.is_empty()).then(|| description.clone()),
                        priority: Some(*priority),
                        due: due
                            .as_ref()
                            .map(|date| Due::new(date.clone(), date.clone())),
                        labels: (!labels.is_empty()).then(|| labels.clone()),
                        parent_id: lookup(parent),
                        section_id: lookup(section),
                        recurrence: recurrence.clone(),
                        deadline: deadline.clone(),
                    })?
                }
            };
            ids.push(id);
        }
        Ok(ImportSummary {
            project_id,
            project_name: name,
            tasks,
            sections,
            labels_created,
            comments: plan.comments,
            kept_as_text: plan.kept_as_text,
        })
    }

    /// Adds a task from one piece of text (Apple's Shortcuts and Siri), read as
    /// quick add, and gives the sentence to answer with. The error is a
    /// sentence too. See [`keel_core::spoken`].
    pub fn add_from_shortcut(&self, request: &AddRequest) -> Result<String, String> {
        self.add_from_shortcut_at(request, today())
    }

    /// [`AppService::add_from_shortcut`] with an explicit `today`.
    pub fn add_from_shortcut_at(
        &self,
        request: &AddRequest,
        today: NaiveDate,
    ) -> Result<String, String> {
        let say = |e: RepoError| format!("Keel couldn't add the task: {e}");
        let lists = self.lists().map_err(say)?;
        let plan = spoken::add_plan(request, lists.for_add()?, today)?;
        let run = |action: Action| {
            let cmd = Command {
                uuid: Id::new().to_string(),
                temp_id: Some("new".to_string()),
                action,
            };
            self.dispatch_at(cmd, today)
        };
        let added = run(plan.task.clone()).map_err(say)?;
        let id = added
            .id_mapping
            .get("new")
            .ok_or("Keel couldn't add the task.")?;
        for action in spoken::follow_ups(id, &plan) {
            // The task is saved; a streak that isn't tracked is no reason to
            // report a failure (and have the task added twice).
            let _ = run(action);
        }
        let task = self
            .all_tasks_at(today)
            .map_err(say)?
            .into_iter()
            .find(|t| &t.id == id)
            .ok_or("Keel couldn't add the task.")?;
        Ok(spoken::added_line(&task, &lists.projects, today))
    }

    /// What a shortcut still has to ask for before adding. The error is a
    /// sentence to answer with.
    pub fn shortcut_asks(&self, request: &AddRequest) -> Result<AddAsks, String> {
        self.shortcut_asks_at(request, today())
    }

    /// [`AppService::shortcut_asks`] with an explicit `today`.
    pub fn shortcut_asks_at(
        &self,
        request: &AddRequest,
        today: NaiveDate,
    ) -> Result<AddAsks, String> {
        let lists = self
            .lists()
            .map_err(|e| format!("Keel couldn't read your projects: {e}"))?;
        spoken::add_asks(request, lists.for_add()?, today)
    }

    /// The sections a shortcut can pick, of one project (its page's key) or all.
    pub fn shortcut_sections(&self, project: &str) -> Result<Vec<SectionChoice>, String> {
        let lists = self
            .lists()
            .map_err(|e| format!("Keel couldn't read your sections: {e}"))?;
        Ok(spoken::section_choices(
            project,
            &lists.projects,
            &lists.sections,
        ))
    }

    /// The tasks a shortcut asks for. The error is a sentence to answer with.
    pub fn shortcut_tasks(&self, request: &TaskRequest) -> Result<TaskAnswer, String> {
        self.shortcut_tasks_at(request, today())
    }

    /// [`AppService::shortcut_tasks`] with an explicit `today`.
    pub fn shortcut_tasks_at(
        &self,
        request: &TaskRequest,
        today: NaiveDate,
    ) -> Result<TaskAnswer, String> {
        let say = |e: RepoError| format!("Keel couldn't read your tasks: {e}");
        let all = self.all_tasks_at(today).map_err(say)?;
        let lists = self.lists().map_err(say)?;
        let names = lists.names();
        let tasks = match request {
            TaskRequest::Page { page } => {
                let filters = self.list_filters().map_err(say)?;
                let arrangements = self.list_arrangements().map_err(say)?;
                let (name, tasks) = ViewPlace::from_key(page)
                    .and_then(|place| {
                        widget::page_tasks(&place, &all, &names, &filters, &arrangements, today)
                    })
                    .ok_or("That page isn't in Keel anymore.")?;
                let line = spoken::listed_line(&name, &tasks);
                return Ok(TaskAnswer { line, tasks });
            }
            TaskRequest::Ids { ids } => all.into_iter().filter(|t| ids.contains(&t.id)).collect(),
            TaskRequest::Open => views::open_in_order(all),
            TaskRequest::Matching { text } => {
                let words = search::words(text);
                let mut found = views::open_in_order(all);
                found.retain(|t| search::matches(t, &words));
                found.sort_by_key(|t| search::rank(t, &words));
                found
            }
        };
        Ok(TaskAnswer {
            line: String::new(),
            tasks: widget::rows(tasks, &names, today),
        })
    }

    /// Completes a task from a shortcut and gives the sentence to answer with.
    /// One that's done for now stays as it is, so running a shortcut twice
    /// doesn't complete a repeating task's next occurrence.
    pub fn complete_from_shortcut(&self, id: &Id) -> Result<String, String> {
        self.complete_from_shortcut_at(id, today())
    }

    /// [`AppService::complete_from_shortcut`] with an explicit `today`.
    pub fn complete_from_shortcut_at(&self, id: &Id, today: NaiveDate) -> Result<String, String> {
        let say = |e: RepoError| format!("Keel couldn't complete the task: {e}");
        let find = || -> Result<Task, String> {
            let all = self.all_tasks_at(today).map_err(say)?;
            all.into_iter()
                .find(|t| &t.id == id)
                .ok_or_else(|| "That task isn't in Keel anymore.".to_string())
        };
        let task = find()?;
        if views::done_for_now(&task, today) {
            return Ok(spoken::completed_line(&task, true, today));
        }
        let cmd = Command {
            uuid: Id::new().to_string(),
            temp_id: None,
            action: Action::TaskComplete { id: id.clone() },
        };
        self.dispatch_at(cmd, today).map_err(say)?;
        Ok(spoken::completed_line(&find()?, false, today))
    }

    /// Every project, section and label.
    fn lists(&self) -> Result<Lists, RepoError> {
        let projects = self.list_projects()?;
        let mut sections = Vec::new();
        for p in &projects {
            sections.extend(self.list_sections(p.id.as_str())?);
        }
        Ok(Lists {
            projects,
            sections,
            labels: self.list_labels()?,
        })
    }

    /// What the widgets show: every page on each of the next days, without
    /// saving anything a later day would change. See [`keel_core::widget`].
    pub fn widget_pages(&self) -> Result<WidgetPages, RepoError> {
        self.widget_pages_at(today())
    }

    /// [`AppService::widget_pages`] with an explicit `today`.
    pub fn widget_pages_at(&self, today: NaiveDate) -> Result<WidgetPages, RepoError> {
        let mut pages = widget::pages_ahead(
            &self.all_tasks_at(today)?,
            &self.lists()?.names(),
            &self.list_filters()?,
            &self.list_arrangements()?,
            today,
        );
        pages.mark = self.completion_mark()?;
        Ok(pages)
    }

    /// Completes a task from a widget that showed it with the date `due`.
    /// Returns whether it did: not when the task has changed since
    /// ([`widget::can_complete`]).
    pub fn complete_from_widget(&self, id: &Id, due: Option<&str>) -> Result<bool, RepoError> {
        self.complete_from_widget_at(id, due, today())
    }

    /// [`AppService::complete_from_widget`] with an explicit `today`.
    pub fn complete_from_widget_at(
        &self,
        id: &Id,
        due: Option<&str>,
        today: NaiveDate,
    ) -> Result<bool, RepoError> {
        let open = self
            .all_tasks_at(today)?
            .iter()
            .any(|t| &t.id == id && widget::can_complete(t, due));
        if open {
            let cmd = Command {
                uuid: Id::new().to_string(),
                temp_id: None,
                action: Action::TaskComplete { id: id.clone() },
            };
            self.dispatch_at(cmd, today)?;
        }
        Ok(open)
    }

    /// Every page's saved arrangement (pages without one are absent).
    pub fn list_arrangements(&self) -> Result<Vec<PlacedArrangement>, RepoError> {
        self.repo.list_arrangements()
    }

    /// Every saved filter.
    pub fn list_filters(&self) -> Result<Vec<Filter>, RepoError> {
        self.repo.list_filters()
    }

    /// Validates a filter query without running it.
    pub fn check_filter(&self, query: &str) -> Result<(), FilterError> {
        // Without the names (a storage error), multi-word names read as one word.
        let names = self.filter_names().map(|(n, _, _)| n).unwrap_or_default();
        filter::parse(query, today(), &names).map(|_| ())
    }

    /// The names a filter can mention, plus the projects and sections they came from.
    fn filter_names(&self) -> Result<(FilterNames, Vec<Project>, Vec<Section>), RepoError> {
        let lists = self.lists()?;
        let names = FilterNames::of(&lists.names());
        Ok((names, lists.projects, lists.sections))
    }

    /// Open tasks matching each comma group of a filter `query`. Fails with a backend error if the query doesn't parse; see [`AppService::check_filter`].
    pub fn filter_view(&self, query: &str) -> Result<Vec<FilterGroup>, RepoError> {
        self.filter_view_at(query, today())
    }

    /// Open tasks matching each comma group of `query`, sorted by due date
    /// (undated last) then priority.
    pub fn filter_view_at(
        &self,
        query: &str,
        today: NaiveDate,
    ) -> Result<Vec<FilterGroup>, RepoError> {
        let lists = self.lists()?;
        filter::run(query, self.open_tasks(today)?, &lists.names(), today)
            .map_err(|e| RepoError::Backend(format!("Invalid filter: {e}")))
    }

    /// A project's sections.
    pub fn list_sections(&self, project_id: &str) -> Result<Vec<Section>, RepoError> {
        self.repo.list_sections(&Id::from(project_id))
    }

    /// Every label.
    pub fn list_labels(&self) -> Result<Vec<Label>, RepoError> {
        self.repo.list_labels()
    }

    /// Open tasks carrying `name` (case-insensitive), across every project.
    pub fn label_view(&self, name: &str) -> Result<Vec<Task>, RepoError> {
        self.label_view_at(name, today())
    }

    /// [`AppService::label_view`] with an explicit `today`.
    pub fn label_view_at(&self, name: &str, today: NaiveDate) -> Result<Vec<Task>, RepoError> {
        Ok(self
            .open_tasks(today)?
            .into_iter()
            .filter(|t| views::has_label(t, name))
            .collect())
    }

    /// Notification preferences for this device (defaults when unset).
    pub fn reminder_settings(&self) -> Result<ReminderSettings, RepoError> {
        Ok(self
            .repo
            .get_setting(REMINDER_SETTINGS_KEY)?
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default())
    }

    /// Save this device's notification preferences.
    pub fn set_reminder_settings(&self, settings: &ReminderSettings) -> Result<(), RepoError> {
        let json =
            serde_json::to_string(settings).map_err(|e| RepoError::Backend(e.to_string()))?;
        self.repo.set_setting(REMINDER_SETTINGS_KEY, &json)
    }

    /// The completion mark chosen on this device, as the widgets draw it.
    fn completion_mark(&self) -> Result<CompletionMark, RepoError> {
        Ok(self
            .repo
            .get_setting(MARK_KEY)?
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default())
    }

    /// Passes the page's choice of completion mark on to the widgets. Returns
    /// whether it changed.
    pub fn set_completion_mark(&self, mark: CompletionMark) -> Result<bool, RepoError> {
        if self.completion_mark()? == mark {
            return Ok(false);
        }
        let json = serde_json::to_string(&mark).map_err(|e| RepoError::Backend(e.to_string()))?;
        self.repo.set_setting(MARK_KEY, &json)?;
        Ok(true)
    }

    /// Whether diagnostics logging is on for this device (off by default).
    pub fn diag_enabled(&self) -> Result<bool, RepoError> {
        Ok(self.repo.get_setting(DIAG_KEY)?.as_deref() == Some("1"))
    }

    /// Turn diagnostics logging on or off for this device.
    pub fn set_diag_enabled(&self, on: bool) -> Result<(), RepoError> {
        self.repo.set_setting(DIAG_KEY, if on { "1" } else { "0" })
    }

    /// Ids of the notifications last handed to the OS (mobile), so the next
    /// re-plan can cancel them, even after a restart.
    pub fn scheduled_reminder_ids(&self) -> Result<Vec<i32>, RepoError> {
        Ok(self
            .repo
            .get_setting(SCHEDULED_IDS_KEY)?
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default())
    }

    /// Remember the ids of the notifications just handed to the OS. See [`AppService::scheduled_reminder_ids`].
    pub fn set_scheduled_reminder_ids(&self, ids: &[i32]) -> Result<(), RepoError> {
        let json = serde_json::to_string(ids).map_err(|e| RepoError::Backend(e.to_string()))?;
        self.repo.set_setting(SCHEDULED_IDS_KEY, &json)
    }

    /// The notifications that should be pending now.
    pub fn reminder_plan(&self) -> Result<Vec<PlannedReminder>, RepoError> {
        self.reminder_plan_at(Local::now().naive_local())
    }

    /// [`AppService::reminder_plan`] at an explicit local time.
    pub fn reminder_plan_at(&self, now: NaiveDateTime) -> Result<Vec<PlannedReminder>, RepoError> {
        let tasks = self.open_tasks(now.date())?;
        Ok(reminders::plan(
            &tasks,
            &self.repo.list_reminders()?,
            &self.reminder_settings()?,
            now,
        ))
    }

    /// Every active task reminder (the UI shows them per task).
    pub fn list_reminders(&self) -> Result<Vec<Reminder>, RepoError> {
        self.repo.list_reminders()
    }

    /// Every project, the Inbox included.
    pub fn list_projects(&self) -> Result<Vec<Project>, RepoError> {
        self.repo.list_projects()
    }
}
