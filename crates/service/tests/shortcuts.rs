//! What the shortcuts get and complete: a page's tasks, tasks by name or id.

mod common;

use common::{d, Fx, NewTask};
use keel_core::arrange::{Arrangement, ViewPlace};
use keel_core::commands::Action;
use keel_core::ids::Id;
use keel_core::model::Due;
use keel_core::recurrence::Recurrence;
use keel_core::spoken::{TaskAnswer, TaskRequest};

/// Wednesday.
fn fx() -> Fx {
    Fx::on(d(2026, 12, 23))
}

fn on(date: &str) -> Option<Due> {
    Some(Due::new(date, date))
}

fn daily(date: &str) -> Option<Due> {
    let mut due = Due::new(date, "every day");
    due.is_recurring = true;
    due.recurrence = Some(Recurrence::Daily);
    Some(due)
}

/// Asks with the JSON Swift sends.
fn ask(fx: &Fx, json: &str) -> Result<TaskAnswer, String> {
    let request: TaskRequest = serde_json::from_str(json).unwrap();
    fx.svc.shortcut_tasks_at(&request, fx.today)
}

fn titles(answer: &TaskAnswer) -> Vec<&str> {
    answer.tasks.iter().map(|t| t.title.as_str()).collect()
}

#[test]
fn a_page_gives_all_its_tasks_and_names_the_first() {
    let mut fx = fx();
    let today = r#"{"kind":"page","page":"today"}"#;
    assert_eq!(ask(&fx, today).unwrap().line, "Today has no tasks.");
    fx.add_task(NewTask::new("Task 1").due(on("2026-12-23")));
    assert_eq!(ask(&fx, today).unwrap().line, "Today has 1 task: Task 1.");
    fx.add_task(NewTask::new("Task 2").due(on("2026-12-23")));
    fx.add_task(NewTask::new("Tomorrow").due(on("2026-12-24")));
    let two = ask(&fx, today).unwrap();
    assert_eq!(two.line, "Today has 2 tasks: Task 1 and Task 2.");
    for n in 3..=20 {
        fx.add_task(NewTask::new(&format!("Task {n}")).due(on("2026-12-23")));
    }
    let all = ask(&fx, today).unwrap();
    assert_eq!(all.tasks.len(), 20);
    assert_eq!(
        all.line,
        "Today has 20 tasks: Task 1, Task 2, Task 3, Task 4, Task 5 and 15 more."
    );
    // Away from the page, a task says its day and project.
    assert_eq!(all.tasks[0].when.as_deref(), Some("Today"));
    assert_eq!(all.tasks[0].project.as_deref(), Some("Inbox"));
}

#[test]
fn a_page_keeps_its_saved_filter() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Call mom"));
    fx.add_task(NewTask::new("Pay rent"));
    let place = ViewPlace::Project {
        id: fx.inbox.clone(),
    };
    let key = place.key();
    fx.run(Action::ViewArrange {
        place,
        arrangement: Arrangement {
            filter: "rent".into(),
            ..Arrangement::default()
        },
    });
    let answer = ask(&fx, &format!(r#"{{"kind":"page","page":"{key}"}}"#)).unwrap();
    assert_eq!(titles(&answer), ["Pay rent"]);
    assert_eq!(answer.tasks[0].project.as_deref(), Some("Inbox"));
}

#[test]
fn a_page_that_is_gone_says_so() {
    let fx = fx();
    for key in ["project:gone", "label:gone", "filter:gone", "nonsense"] {
        assert_eq!(
            ask(&fx, &format!(r#"{{"kind":"page","page":"{key}"}}"#)),
            Err("That page isn't in Keel anymore.".into())
        );
    }
}

#[test]
fn open_tasks_by_date_then_undated_and_by_name() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Someday milk"));
    fx.add_task(NewTask::new("Buy milk").due(on("2026-12-25")));
    fx.add_task(NewTask::new("Late").due(on("2026-12-20")));
    let done = fx.add_task(NewTask::new("Old milk"));
    fx.complete(&done);
    assert_eq!(
        titles(&ask(&fx, r#"{"kind":"open"}"#).unwrap()),
        ["Late", "Buy milk", "Someday milk"]
    );
    let milk = ask(&fx, r#"{"kind":"matching","text":"MILK"}"#).unwrap();
    assert_eq!(titles(&milk), ["Buy milk", "Someday milk"]);
    // By id a done task is still found, so a shortcut can say it's done.
    let ids = format!(r#"{{"kind":"ids","ids":["{}","gone"]}}"#, done.as_str());
    assert_eq!(titles(&ask(&fx, &ids).unwrap()), ["Old milk"]);
}

#[test]
fn completing_says_so_and_twice_changes_nothing() {
    let mut fx = fx();
    let id = fx.add_task(NewTask::new("Call mom").due(on("2026-12-23")));
    let complete = || fx.svc.complete_from_shortcut_at(&id, fx.today).unwrap();
    assert_eq!(complete(), "Completed Call mom.");
    assert!(fx.get(&id).checked);
    assert_eq!(complete(), "Call mom is already done.");
}

#[test]
fn a_repeating_task_is_completed_once_a_day() {
    let mut fx = fx();
    let id = fx.add_task(NewTask::new("Stretch").due(daily("2026-12-23")));
    let complete = |day| fx.svc.complete_from_shortcut_at(&id, day).unwrap();
    assert_eq!(
        complete(fx.today),
        "Completed Stretch. It's due again tomorrow."
    );
    assert_eq!(
        complete(fx.today),
        "Stretch is already done. It's due again tomorrow."
    );
    assert_eq!(fx.get(&id).due.unwrap().date, "2026-12-24");
    assert_eq!(
        complete(d(2026, 12, 24)),
        "Completed Stretch. It's due again tomorrow."
    );
}

#[test]
fn a_task_that_is_gone_says_so() {
    let fx = fx();
    assert_eq!(
        fx.svc
            .complete_from_shortcut_at(&Id::from("gone"), fx.today),
        Err("That task isn't in Keel anymore.".into())
    );
}
