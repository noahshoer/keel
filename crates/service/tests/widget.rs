//! What the Today widget shows, today and on the days after.

mod common;

use common::{d, Fx, NewTask};
use keel_core::commands::Action;
use keel_core::model::{Due, Priority};
use keel_core::recurrence::Recurrence;
use keel_core::widget::{WidgetDay, ROWS};

/// Wednesday.
fn fx() -> Fx {
    Fx::on(d(2026, 12, 23))
}

fn on(date: &str) -> Option<Due> {
    Some(Due::new(date, date))
}

fn days(fx: &Fx) -> Vec<WidgetDay> {
    fx.svc.widget_days_at(fx.today).unwrap().days
}

fn titles(day: &WidgetDay) -> Vec<&str> {
    day.tasks.iter().map(|t| t.title.as_str()).collect()
}

#[test]
fn a_week_of_days_from_today() {
    let fx = fx();
    let dates: Vec<String> = days(&fx).into_iter().map(|d| d.date).collect();
    assert_eq!(dates.len(), 7);
    assert_eq!((&*dates[0], &*dates[6]), ("2026-12-23", "2026-12-29"));
    assert!(days(&fx).iter().all(|d| d.count == 0));
}

#[test]
fn overdue_first_then_today_by_priority() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Later today").due(on("2026-12-23T17:00:00")));
    fx.add_task(
        NewTask::new("Important")
            .due(on("2026-12-23"))
            .priority(Priority::P1),
    );
    fx.add_task(NewTask::new("Late").due(on("2026-12-22")));
    fx.add_task(NewTask::new("Tomorrow").due(on("2026-12-24")));
    fx.add_task(NewTask::new("Someday"));
    let days = days(&fx);
    assert_eq!(titles(&days[0]), ["Late", "Important", "Later today"]);
    assert_eq!(days[0].count, 3);
    let row = &days[0].tasks;
    assert_eq!(
        (row[0].overdue, row[0].when.as_deref()),
        (true, Some("Yesterday"))
    );
    assert_eq!((row[1].overdue, row[1].priority), (false, 1));
    assert_eq!((row[2].when.as_deref(), row[2].priority), (Some("5 PM"), 4));
    assert_eq!(row[2].project.as_deref(), Some("Inbox"));
}

#[test]
fn tomorrow_has_what_is_left_of_today() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Today").due(on("2026-12-23T17:00:00")));
    fx.add_task(NewTask::new("Tomorrow").due(on("2026-12-24")));
    let days = days(&fx);
    assert_eq!(titles(&days[1]), ["Today", "Tomorrow"]);
    assert_eq!(days[1].tasks[0].when.as_deref(), Some("Yesterday"));
}

#[test]
fn looking_ahead_changes_nothing() {
    let mut fx = fx();
    let id = fx.add_under(None, Some(Recurrence::Daily));
    fx.streak(&id);
    fx.complete(&id);
    let before = fx.get(&id);
    assert_eq!(before.streak_current, 1);
    // Missed from the 25th on, if it's never done again.
    days(&fx);
    fx.reopen();
    assert_eq!(fx.get(&id), before);
}

#[test]
fn a_sub_task_counts_under_its_parent() {
    let mut fx = fx();
    let parent = fx.add_task(NewTask::new("Trip"));
    fx.add_task(NewTask::new("Pack").parent(&parent).due(on("2026-12-23")));
    fx.add_task(
        NewTask::new("Tickets")
            .parent(&parent)
            .due(on("2026-12-23")),
    );
    let today = &days(&fx)[0];
    assert_eq!(titles(today), ["Trip"]);
    assert_eq!((today.count, today.tasks[0].when.as_deref()), (1, None));
}

#[test]
fn completed_and_deleted_tasks_are_left_out() {
    let mut fx = fx();
    let done = fx.add_task(NewTask::new("Done").due(on("2026-12-23")));
    let gone = fx.add_task(NewTask::new("Gone").due(on("2026-12-23")));
    fx.complete(&done);
    fx.run(Action::TaskDelete { id: gone });
    assert_eq!(days(&fx)[0].count, 0);
}

#[test]
fn todays_saved_filter_applies() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Plain").due(on("2026-12-23")));
    fx.add_task(
        NewTask::new("Important")
            .due(on("2026-12-23"))
            .priority(Priority::P1),
    );
    let action = serde_json::from_value(serde_json::json!({
        "type": "view_arrange",
        "place": { "kind": "today" },
        "arrangement": { "filter": "p1", "groups": [], "order": [] },
    }))
    .unwrap();
    fx.run(action);
    let today = &days(&fx)[0];
    assert_eq!((titles(today), today.count), (vec!["Important"], 1));
}

#[test]
fn a_long_day_lists_the_first_tasks_and_counts_all() {
    let mut fx = fx();
    for n in 0..ROWS + 3 {
        fx.add_task(NewTask::new(&format!("Task {n}")).due(on("2026-12-23")));
    }
    let today = &days(&fx)[0];
    assert_eq!((today.tasks.len(), today.count), (ROWS, ROWS + 3));
}
