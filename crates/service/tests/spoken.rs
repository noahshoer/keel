//! Adding a task from one piece of text (Shortcuts and Siri).

mod common;

use common::{d, Fx, NewTask};
use keel_core::commands::Action;
use keel_core::model::Task;

/// Wednesday.
fn fx() -> Fx {
    Fx::on(d(2026, 12, 23))
}

fn only(fx: &Fx) -> Task {
    let mut tasks = fx.svc.all_tasks_at(fx.today).unwrap();
    assert_eq!(tasks.len(), 1, "{tasks:?}");
    tasks.remove(0)
}

fn say(fx: &Fx, text: &str) -> Result<String, String> {
    fx.svc.add_from_text_at(text, fx.today)
}

#[test]
fn plain_words_go_to_the_inbox() {
    let fx = fx();
    assert_eq!(say(&fx, " Call mom ").unwrap(), "Added Call mom to Inbox.");
    let t = only(&fx);
    assert_eq!((t.content.as_str(), &t.project_id), ("Call mom", &fx.inbox));
    assert!(t.due.is_none());
}

#[test]
fn quick_add_phrases_are_read() {
    let mut fx = fx();
    let family = fx
        .run(Action::ProjectAdd {
            name: "Family".into(),
        })
        .id_mapping["t"]
        .clone();
    assert_eq!(
        say(&fx, "Call mom tomorrow 5pm p1 #Family").unwrap(),
        "Added Call mom to Family, due tomorrow 5 PM."
    );
    let t = only(&fx);
    assert_eq!(t.project_id, family);
    assert_eq!(t.priority.to_api(), 4);
    assert!(t.due.unwrap().date.starts_with("2026-12-24T17:00"));
}

#[test]
fn a_later_day_is_named() {
    let fx = fx();
    assert_eq!(
        say(&fx, "Pay rent 2027-01-04").unwrap(),
        "Added Pay rent to Inbox, due 4 Jan 2027."
    );
}

#[test]
fn unknown_names_stay_text_and_create_nothing() {
    let fx = fx();
    let projects = fx.svc.list_projects().unwrap().len();
    say(&fx, "Buy ink #wrok @arrands tomorrow").unwrap();
    let t = only(&fx);
    assert_eq!(t.content, "Buy ink #wrok @arrands");
    assert_eq!(t.due.unwrap().date, "2026-12-24");
    assert_eq!(fx.svc.list_projects().unwrap().len(), projects);
    assert!(fx.svc.list_labels().unwrap().is_empty());
}

#[test]
fn a_known_label_is_put_on() {
    let mut fx = fx();
    fx.run(Action::LabelAdd {
        name: "errands".into(),
    });
    say(&fx, "Buy milk @errands").unwrap();
    assert_eq!(only(&fx).labels, ["errands"]);
}

#[test]
fn later_lines_are_the_description() {
    let fx = fx();
    say(&fx, "\nRead this\nhttps://example.com\ntomorrow\n").unwrap();
    let t = only(&fx);
    assert_eq!(t.content, "Read this");
    assert_eq!(t.description, "https://example.com\ntomorrow");
    assert!(t.due.is_none());
}

#[test]
fn a_streak_is_tracked() {
    let fx = fx();
    say(&fx, "Stretch every day streak 30").unwrap();
    let t = only(&fx);
    assert!(t.streak_enabled);
    assert_eq!(t.streak_goal, Some(30));
}

#[test]
fn without_a_name_nothing_is_added() {
    let mut fx = fx();
    for text in ["", "  \n ", "tomorrow 5pm"] {
        assert_eq!(
            say(&fx, text).unwrap_err(),
            "Say what the task is, not only when."
        );
    }
    assert!(fx.svc.all_tasks_at(fx.today).unwrap().is_empty());
    fx.add_task(NewTask::new("still works"));
}
