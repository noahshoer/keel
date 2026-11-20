use chrono::NaiveDate;
use keel_core::arrange::ArrangeNames;
use keel_core::commands::Action;
use keel_core::ids::Id;
use keel_core::model::{Due, Priority, Task};
use keel_core::views::{self, CardMode, CountPages, DateGroupMode};

mod common;
use common::{d, Fx, NewTask};

const TODAY: (i32, u32, u32) = (2026, 10, 19);

fn today() -> NaiveDate {
    d(TODAY.0, TODAY.1, TODAY.2)
}

impl Fx {
    fn project(&mut self, name: &str) -> Id {
        self.run(Action::ProjectAdd { name: name.into() })
            .id_mapping["t"]
            .clone()
    }

    fn task(&mut self, content: &str, project: &Id, due: Option<&str>, priority: Priority) -> Id {
        let due = due.map(|date| Due::new(date, date));
        self.add_task(
            NewTask::new(content)
                .project(project)
                .priority(priority)
                .due(due),
        )
    }

    fn subtask(&mut self, content: &str, parent: &Id, due: Option<&str>) -> Id {
        let due = due.map(|date| Due::new(date, date));
        self.add_task(NewTask::new(content).parent(parent).due(due))
    }

    fn delete(&mut self, id: &Id) {
        self.run(Action::TaskDelete { id: id.clone() });
    }
}

fn names(tasks: Vec<keel_core::model::Task>) -> Vec<String> {
    tasks.into_iter().map(|t| t.content).collect()
}

#[test]
fn sidebar_counts_match_what_each_view_lists() {
    let mut f = Fx::on(today());
    let work = f.project("Work");
    let inbox = f.inbox.clone();
    f.task("overdue", &work, Some("2026-10-10"), Priority::None);
    f.task("today", &inbox, Some("2026-10-19"), Priority::None);
    let parent = f.task("this week", &work, Some("2026-10-22"), Priority::None);
    f.subtask("sub today", &parent, Some("2026-10-19"));
    f.task("far off", &work, Some("2026-12-25"), Priority::None);
    f.task("undated", &work, None, Priority::None);

    // Each number is the cards the page draws from the service's own view.
    // `drawn` restates the counting rule on purpose, so this checks it too.
    let days = 14;
    let all = f.svc.all_tasks_at(today()).unwrap();
    let projects = f.svc.list_projects().unwrap();
    let pages = CountPages {
        names: ArrangeNames {
            projects: &projects,
            sections: &[],
            labels: &[],
        },
        arrangements: &[],
    };
    let drawn = |groups: Vec<Vec<Task>>, mode: CardMode| -> usize {
        groups
            .into_iter()
            .map(|g| {
                let cards = views::cards(g, &all, mode, today());
                match mode {
                    CardMode::Grouped => cards
                        .iter()
                        .map(|c| usize::from(c.head_matches) + c.rows.len())
                        .sum(),
                    _ => cards.len(),
                }
            })
            .sum()
    };
    let dated = |kind: DateGroupMode, tasks: Vec<Task>| -> Vec<Vec<Task>> {
        views::date_groups(kind, tasks, today())
            .into_iter()
            .map(|g| g.tasks)
            .collect()
    };
    let today_view = f.svc.today_view_at(today()).unwrap();
    let window = f.svc.upcoming_view_at(today(), days).unwrap();
    let upcoming = views::upcoming_tasks(today_view.clone(), window, today());
    for (show, mode, project_mode) in [
        (true, CardMode::Grouped, CardMode::Grouped),
        (false, CardMode::Heads, CardMode::TopLevel),
    ] {
        let counts = views::sidebar_counts(&all, &pages, today(), days, show);
        let today_cards = drawn(dated(DateGroupMode::Today, today_view.clone()), mode);
        assert_eq!(counts.today, today_cards, "today, shown {show}");
        let upcoming_cards = drawn(dated(DateGroupMode::Upcoming, upcoming.clone()), mode);
        assert_eq!(counts.upcoming, upcoming_cards, "upcoming, shown {show}");
        for project in [&work, &inbox] {
            let listed = f.svc.project_view_at(project.as_str(), today()).unwrap();
            let counted = counts
                .projects
                .iter()
                .find(|c| &c.project_id == project)
                .map_or(0, |c| c.count);
            assert_eq!(counted, drawn(vec![listed], project_mode), "{project:?}");
        }
    }
    // The sub-task due today under a parent due later is a card in each group.
    let hidden = views::sidebar_counts(&all, &pages, today(), days, false);
    assert_eq!((hidden.today, hidden.upcoming), (3, 4));
}

#[test]
fn today_spans_projects_and_includes_overdue() {
    let mut f = Fx::on(today());
    let work = f.project("Work");
    let inbox = f.inbox.clone();
    f.task("today-low", &inbox, Some("2026-10-19"), Priority::None);
    f.task("today-p1", &work, Some("2026-10-19"), Priority::P1);
    f.task("overdue", &work, Some("2026-10-17"), Priority::None);
    f.task("tomorrow", &inbox, Some("2026-10-20"), Priority::P1);

    assert_eq!(
        names(f.svc.today_view_at(today()).unwrap()),
        vec!["overdue", "today-p1", "today-low"],
        "overdue first, then by priority; spans projects; excludes tomorrow"
    );
}

#[test]
fn undated_only_in_project_view() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    f.task("someday", &inbox, None, Priority::None);
    assert!(f.svc.today_view_at(today()).unwrap().is_empty());
    assert!(f.svc.upcoming_view_at(today(), 7).unwrap().is_empty());
    assert_eq!(
        names(f.svc.project_view_at(inbox.as_str(), today()).unwrap()),
        vec!["someday"]
    );
}

#[test]
fn completed_hidden_everywhere() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    let id = f.task("done", &inbox, Some("2026-10-19"), Priority::None);
    f.complete(&id);
    assert!(f.svc.today_view_at(today()).unwrap().is_empty());
    assert!(f.svc.upcoming_view_at(today(), 7).unwrap().is_empty());
    assert!(f
        .svc
        .project_view_at(inbox.as_str(), today())
        .unwrap()
        .is_empty());
}

#[test]
fn upcoming_window_bounds() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    f.task("yesterday", &inbox, Some("2026-10-18"), Priority::None);
    f.task("today", &inbox, Some("2026-10-19"), Priority::None);
    f.task("day7", &inbox, Some("2026-10-25"), Priority::None);
    f.task("day8", &inbox, Some("2026-10-26"), Priority::None);
    assert_eq!(
        names(f.svc.upcoming_view_at(today(), 7).unwrap()),
        vec!["today", "day7"]
    );
}

#[test]
fn all_tasks_includes_checked_and_excludes_deleted() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    f.task("open", &inbox, None, Priority::None);
    let done = f.task("checked", &inbox, None, Priority::None);
    let gone = f.task("deleted", &inbox, None, Priority::None);
    f.complete(&done);
    f.delete(&gone);
    let mut got = names(f.svc.all_tasks_at(today()).unwrap());
    got.sort();
    assert_eq!(got, vec!["checked", "open"]);
}

#[test]
fn today_view_still_lists_subtasks() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    let parent = f.task("Pack", &inbox, None, Priority::None);
    f.subtask("Chargers", &parent, Some("2026-10-19"));
    assert_eq!(
        names(f.svc.today_view_at(today()).unwrap()),
        vec!["Chargers"]
    );
}

#[test]
fn search_still_finds_subtasks() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    let parent = f.task("Pack", &inbox, None, Priority::None);
    f.subtask("Chargers", &parent, None);
    assert_eq!(
        names(f.svc.search_at("Chargers", None, today()).unwrap().open),
        vec!["Chargers"]
    );
}

#[test]
fn completed_today_lists_completed_subtasks() {
    let mut f = Fx::on(today());
    let inbox = f.inbox.clone();
    let parent = f.task("Pack", &inbox, None, Priority::None);
    let sub = f.subtask("Chargers", &parent, None);
    f.complete(&sub);
    // Completion is stamped with the real clock, so ask for the real local day.
    let day = chrono::Local::now().date_naive();
    assert_eq!(
        names(f.svc.completed_today_at(day).unwrap()),
        vec!["Chargers"]
    );
}
