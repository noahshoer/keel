//! Adding a task from Shortcuts and Siri: one piece of text, and fields.

mod common;

use common::{d, Fx, NewTask};
use keel_core::commands::Action;
use keel_core::model::Task;
use keel_core::recurrence::Recurrence;
use keel_core::spoken::AddRequest;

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
    let request = AddRequest {
        text: text.into(),
        ..AddRequest::default()
    };
    fx.svc.add_from_shortcut_at(&request, fx.today)
}

/// Adds with the JSON Swift sends.
fn send(fx: &Fx, json: &str) -> Result<String, String> {
    fx.svc
        .add_from_shortcut_at(&serde_json::from_str(json).unwrap(), fx.today)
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

#[test]
fn fields_set_what_the_text_leaves_out() {
    let mut fx = fx();
    let family = fx
        .run(Action::ProjectAdd {
            name: "Family".into(),
        })
        .id_mapping["t"]
        .clone();
    let label = fx
        .run(Action::LabelAdd {
            name: "calls".into(),
        })
        .id_mapping["t"]
        .clone();
    let line = send(
        &fx,
        &format!(
            r#"{{"text":"Call mom\nAsk about Jan","description":"And the car","project":"project:{}",
                "labels":["label:{}"],"date":"2026-12-24","time":"17:00","deadline":"2026-12-31","priority":1}}"#,
            family.as_str(),
            label.as_str()
        ),
    );
    assert_eq!(
        line.unwrap(),
        "Added Call mom to Family, due tomorrow 5 PM."
    );
    let t = only(&fx);
    assert_eq!(t.project_id, family);
    assert_eq!(t.labels, ["calls"]);
    assert_eq!(t.priority.to_api(), 4);
    assert_eq!(t.description, "Ask about Jan\nAnd the car");
    assert!(t.due.unwrap().date.starts_with("2026-12-24T17:00"));
    assert_eq!(t.deadline.as_deref(), Some("2026-12-31"));
}

#[test]
fn a_field_wins_over_the_text() {
    let mut fx = fx();
    let mut add =
        |name: &str| fx.run(Action::ProjectAdd { name: name.into() }).id_mapping["t"].clone();
    add("Work");
    let family = add("Family");
    let json = format!(
        r#"{{"text":"Call mom p3 tomorrow 5pm #Work","project":"project:{}","date":"2026-12-28","priority":2}}"#,
        family.as_str()
    );
    send(&fx, &json).unwrap();
    let t = only(&fx);
    assert_eq!(t.content, "Call mom");
    assert_eq!(t.project_id, family);
    assert_eq!(t.priority.to_api(), 3);
    // The time it doesn't set stays.
    assert!(t.due.unwrap().date.starts_with("2026-12-28T17:00"));
}

#[test]
fn a_label_in_both_stays_on_and_joins_the_others() {
    let mut fx = fx();
    let mut add =
        |name: &str| fx.run(Action::LabelAdd { name: name.into() }).id_mapping["t"].clone();
    let (home, calls) = (add("home"), add("calls"));
    let json = format!(
        r#"{{"text":"Call mom @home","labels":["label:{}","label:{}"]}}"#,
        home.as_str(),
        calls.as_str()
    );
    send(&fx, &json).unwrap();
    let mut labels = only(&fx).labels;
    labels.sort();
    assert_eq!(labels, ["calls", "home"]);
}

#[test]
fn a_time_alone_is_today_or_on_the_typed_day() {
    for (text, due) in [
        ("Call mom", "2026-12-23T17:00"),
        ("Call mom friday", "2026-12-25T17:00"),
    ] {
        let fx = fx();
        send(&fx, &format!(r#"{{"text":"{text}","time":"17:00"}}"#)).unwrap();
        assert!(only(&fx).due.unwrap().date.starts_with(due), "{text}");
    }
}

#[test]
fn a_repeat_starts_from_the_date() {
    // Wednesday the 23rd; the 26th is a Saturday.
    for json in [
        r#"{"text":"Stretch","repeat":"every weekday","date":"2026-12-26","time":"08:00"}"#,
        r#"{"text":"Stretch every weekday at 8am","date":"2026-12-26"}"#,
    ] {
        let fx = fx();
        send(&fx, json).unwrap();
        let t = only(&fx);
        let due = t.due.unwrap();
        assert_eq!(t.content, "Stretch", "{json}");
        assert!(due.date.starts_with("2026-12-28T08:00"), "{json}: {due:?}");
        assert_eq!(
            due.recurrence,
            Some(Recurrence::Weekly(vec![0, 1, 2, 3, 4])),
            "{json}"
        );
    }
}

#[test]
fn a_date_keeps_a_typed_streak() {
    let fx = fx();
    let json = r#"{"text":"Stretch every day streak 30","date":"2026-12-26"}"#;
    send(&fx, json).unwrap();
    let t = only(&fx);
    assert!(t.streak_enabled);
    assert_eq!(t.streak_goal, Some(30));
    assert_eq!(t.due.unwrap().date, "2026-12-26");
}

#[test]
fn what_cannot_be_set_says_why_and_adds_nothing() {
    let fx = fx();
    for (field, line) in [
        (
            r#""project":"project:gone""#,
            "That project isn't in Keel anymore.",
        ),
        (
            r#""labels":["label:gone"]"#,
            "That label isn't in Keel anymore.",
        ),
        (
            r#""repeat":"now and then""#,
            "Keel doesn't know the repeat “now and then”. Try one like “every weekday”.",
        ),
    ] {
        let json = format!(r#"{{"text":"Call mom",{field}}}"#);
        assert_eq!(send(&fx, &json).unwrap_err(), line);
    }
    assert!(fx.svc.all_tasks_at(fx.today).unwrap().is_empty());
}
