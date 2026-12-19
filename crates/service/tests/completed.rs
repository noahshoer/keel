use chrono::{Duration, Local};
use keel_core::ids::Id;
use keel_core::views::CompletedRange;

mod common;
use common::{Fx, NewTask};

impl Fx {
    fn task(&mut self, content: &str, project: &Id, labels: &[&str]) -> Id {
        self.add_task(NewTask::new(content).project(project).labels(labels))
    }

    /// Completes with a pause first, so completion timestamps are distinct
    /// and newest-first ordering is deterministic.
    fn complete_later(&mut self, id: &Id) {
        std::thread::sleep(std::time::Duration::from_millis(3));
        self.complete(id);
    }
}

fn names(tasks: Vec<keel_core::model::Task>) -> Vec<String> {
    tasks.into_iter().map(|t| t.content).collect()
}

#[test]
fn project_completed_newest_first() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let a = f.task("a", &inbox, &[]);
    f.task("b-open", &inbox, &[]);
    let c = f.task("c", &inbox, &[]);
    f.complete_later(&a);
    f.complete_later(&c);
    assert_eq!(
        names(
            f.svc
                .completed_in_project(inbox.as_str(), CompletedRange::Week)
                .unwrap()
                .tasks
        ),
        vec!["c", "a"]
    );
}

// Issue #47: a project page lists only what was completed in the last week.
#[test]
fn project_completed_keeps_only_the_last_week() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let today = Local::now().date_naive();
    let done = f.task("done", &inbox, &[]);
    f.complete_later(&done);
    let on = |f: &Fx, day| {
        names(
            f.svc
                .completed_in_project_at(inbox.as_str(), CompletedRange::Week, day)
                .unwrap()
                .tasks,
        )
    };
    assert_eq!(on(&f, today), vec!["done"]);
    assert_eq!(on(&f, today + Duration::days(3)), vec!["done"]);
    assert!(on(&f, today + Duration::days(30)).is_empty());
}

// Issue #53: a longer range shows older completions, and the menu offers it.
#[test]
fn project_completed_range_reaches_further_back() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let today = Local::now().date_naive();
    let done = f.task("done", &inbox, &[]);
    f.complete_later(&done);
    let later = today + Duration::days(20);
    let on = |f: &Fx, range| {
        f.svc
            .completed_in_project_at(inbox.as_str(), range, later)
            .unwrap()
    };
    assert!(on(&f, CompletedRange::Week).tasks.is_empty());
    assert_eq!(names(on(&f, CompletedRange::Month).tasks), vec!["done"]);
    assert_eq!(names(on(&f, CompletedRange::All).tasks), vec!["done"]);
    assert_eq!(
        on(&f, CompletedRange::Week).ranges,
        vec![CompletedRange::Week, CompletedRange::Month]
    );
    // On the day itself nothing is older than the week: no menu.
    let now = f
        .svc
        .completed_in_project_at(inbox.as_str(), CompletedRange::Week, today)
        .unwrap();
    assert_eq!(now.ranges, vec![CompletedRange::Week]);
}

// Issue #53: label pages get the same window.
#[test]
fn label_completed_keeps_only_the_range() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let today = Local::now().date_naive();
    let x = f.task("x", &inbox, &["home"]);
    f.complete_later(&x);
    let later = today + Duration::days(20);
    let on = |f: &Fx, range| f.svc.completed_with_label_at("home", range, later).unwrap();
    assert!(on(&f, CompletedRange::Week).tasks.is_empty());
    assert_eq!(names(on(&f, CompletedRange::Month).tasks), vec!["x"]);
}

#[test]
fn label_completed() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let other = Id::from("OTHER");
    let x = f.task("x", &inbox, &["home"]);
    let y = f.task("y", &other, &["Home"]);
    f.task("z-open", &inbox, &["home"]);
    f.complete_later(&x);
    f.complete_later(&y);
    let mut got = names(
        f.svc
            .completed_with_label("HOME", CompletedRange::Week)
            .unwrap()
            .tasks,
    );
    got.sort();
    assert_eq!(got, vec!["x", "y"]);
}

#[test]
fn completed_today_only_today() {
    let mut f = Fx::new();
    let inbox = f.inbox.clone();
    let id = f.task("done", &inbox, &[]);
    f.complete_later(&id);
    let today = Local::now().date_naive();
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["done"]
    );
    assert!(f
        .svc
        .completed_today_at(today + Duration::days(1))
        .unwrap()
        .is_empty());
}

// Issue #44: Today's completed list goes by completion date, not due date.

fn due_on(date: chrono::NaiveDate) -> Option<keel_core::model::Due> {
    Some(keel_core::model::Due::new(
        date.format("%Y-%m-%d").to_string(),
        "",
    ))
}

fn daily(f: &mut Fx) -> Id {
    let today = f.today;
    f.add_task(
        NewTask::new("daily")
            .recurrence(keel_core::recurrence::Recurrence::Daily)
            .due(due_on(today)),
    )
}

#[test]
fn completed_today_lists_overdue_and_undated_tasks_done_today() {
    let mut f = Fx::new();
    let today = f.today;
    let overdue = f.add_task(NewTask::new("overdue").due(due_on(today - Duration::days(3))));
    let undated = f.add_task(NewTask::new("undated"));
    let later = f.add_task(NewTask::new("later").due(due_on(today + Duration::days(5))));
    f.add_task(NewTask::new("due today, open").due(due_on(today)));
    f.complete_later(&overdue);
    f.complete_later(&undated);
    f.complete_later(&later);
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["later", "undated", "overdue"]
    );
}

#[test]
fn completed_today_lists_a_repeating_task_once_per_completion_today() {
    let mut f = Fx::new();
    let today = f.today;
    let daily = daily(&mut f);
    let one = f.add_task(NewTask::new("one-off"));
    f.complete_later(&daily);
    f.complete_later(&one);
    f.complete_later(&daily);
    // It stays open, moved past today, and shows once per completion.
    assert!(!f.get(&daily).checked);
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["daily", "one-off", "daily"]
    );
    assert!(f
        .svc
        .completed_today_at(today + Duration::days(1))
        .unwrap()
        .is_empty());
}

#[test]
fn completed_today_lists_an_overdue_repeating_task_done_today() {
    let mut f = Fx::new();
    let today = f.today;
    let late = f.add_task(
        NewTask::new("weekly, late")
            .recurrence(keel_core::recurrence::Recurrence::Daily)
            .due(due_on(today - Duration::days(4))),
    );
    f.complete_later(&late);
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["weekly, late"]
    );
}

#[test]
fn reopening_a_repeating_task_takes_back_its_last_completion_today() {
    let mut f = Fx::new();
    let today = f.today;
    let daily = daily(&mut f);
    f.complete_later(&daily);
    f.complete_later(&daily);
    f.run(keel_core::commands::Action::TaskUncomplete { id: daily.clone() });
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["daily"]
    );
    f.run(keel_core::commands::Action::TaskUncomplete { id: daily.clone() });
    assert!(f.svc.completed_today_at(today).unwrap().is_empty());
}

#[test]
fn completed_today_survives_reopening_the_store() {
    let mut f = Fx::new();
    let today = f.today;
    let daily = daily(&mut f);
    f.complete_later(&daily);
    f.reopen();
    assert_eq!(
        names(f.svc.completed_today_at(today).unwrap()),
        vec!["daily"]
    );
}
