//! Adding a task from Shortcuts and Siri: one piece of text, and fields.

mod common;

use common::{d, Fx, NewTask};
use keel_core::commands::Action;
use keel_core::model::Task;
use keel_core::recurrence::Recurrence;
use keel_core::spoken::{AddAsks, AddRequest};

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
                "labels":["label:{}"],"due":"tomorrow 5 PM","deadline":"2026-12-31","priority":1}}"#,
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
        r#"{{"text":"Call mom p3 tomorrow 5pm #Work","project":"project:{}","due":"Dec 28","priority":2}}"#,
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
        // The way Siri may write it.
        send(&fx, &format!(r#"{{"text":"{text}","due":"5:00 p.m."}}"#)).unwrap();
        assert!(only(&fx).due.unwrap().date.starts_with(due), "{text}");
    }
}

#[test]
fn a_date_a_shortcut_hands_on_is_read() {
    // How Shortcuts writes a date as text, with its narrow space.
    let fx = fx();
    let json = "{\"text\":\"Call mom\",\"due\":\"Jan 4, 2027 at 5:00\u{202f}PM\"}";
    send(&fx, json).unwrap();
    let due = only(&fx).due.unwrap().date;
    assert!(due.starts_with("2027-01-04T17:00"), "{due}");
}

#[test]
fn a_repeat_starts_from_the_date() {
    // Wednesday the 23rd; the 26th is a Saturday.
    for json in [
        r#"{"text":"Stretch dec 26","due":"every weekday 8am"}"#,
        r#"{"text":"Stretch every weekday at 8am","due":"Dec 26"}"#,
        r#"{"text":"Stretch","repeat":"every weekday","date":"2026-12-26","time":"08:00"}"#,
        r#"{"text":"Stretch","due":"every weekday at 7am","date":"2026-12-26","time":"08:00"}"#,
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
fn no_date_means_none_even_over_the_text() {
    for text in ["Call mom", "Call mom friday 5pm", "Call mom every day"] {
        let fx = fx();
        send(&fx, &format!(r#"{{"text":"{text}","due":"No date."}}"#)).unwrap();
        let t = only(&fx);
        assert_eq!((t.content.as_str(), t.due), ("Call mom", None), "{text}");
    }
}

#[test]
fn a_section_brings_its_project() {
    let mut fx = fx();
    let home = fx
        .run(Action::ProjectAdd {
            name: "Home".into(),
        })
        .id_mapping["t"]
        .clone();
    let chores = fx
        .run(Action::SectionAdd {
            project_id: home.clone(),
            name: "Chores".into(),
        })
        .id_mapping["t"]
        .clone();
    let of = |key: &str| fx.svc.shortcut_sections(key).unwrap();
    let inbox = format!("project:{}", fx.inbox.as_str());
    assert!(of(&inbox).is_empty());
    for key in ["", &format!("project:{}", home.as_str())] {
        let found = of(key);
        assert_eq!(
            (found[0].name.as_str(), found[0].project.as_str()),
            ("Chores", "Home")
        );
    }
    let json = format!(r#"{{"text":"Sweep","section":"{}"}}"#, chores.as_str());
    assert!(!asks(&fx, &json).project);
    send(&fx, &json).unwrap();
    let t = only(&fx);
    assert_eq!((t.project_id, t.section_id), (home, Some(chores.clone())));
    let elsewhere = format!(
        r#"{{"text":"Sweep","section":"{}","project":"{inbox}"}}"#,
        chores.as_str()
    );
    assert_eq!(
        send(&fx, &elsewhere).unwrap_err(),
        "The section Chores is in another project."
    );
}

fn asks(fx: &Fx, json: &str) -> AddAsks {
    fx.svc
        .shortcut_asks_at(&serde_json::from_str(json).unwrap(), fx.today)
        .unwrap()
}

#[test]
fn only_what_is_missing_is_asked_for() {
    let mut fx = fx();
    let asked = |fx: &Fx, json: &str| {
        let a = asks(fx, json);
        (a.project, a.due, a.priority)
    };
    // With only the Inbox there's no project to choose.
    assert_eq!(asked(&fx, r#"{"text":"Call mom"}"#), (false, true, true));
    fx.run(Action::ProjectAdd {
        name: "Family".into(),
    });
    for (json, expected) in [
        (r#"{"text":"Call mom"}"#, (true, true, true)),
        (r#"{"text":"Call mom #Family"}"#, (false, true, true)),
        (r#"{"text":"Call mom tomorrow p1"}"#, (true, false, false)),
        (r#"{"text":"Call mom every day"}"#, (true, false, true)),
        (
            r#"{"text":"Call mom","due":"no date","priority":4}"#,
            (true, false, false),
        ),
        (
            r#"{"text":"Call mom","date":"2026-12-26"}"#,
            (true, false, true),
        ),
        (r#"{"text":"Call mom","time":"08:00"}"#, (true, false, true)),
        (
            r#"{"text":"Call mom","repeat":"every day"}"#,
            (true, false, true),
        ),
    ] {
        assert_eq!(asked(&fx, json), expected, "{json}");
    }
}

#[test]
fn a_due_that_is_not_a_date_is_asked_again() {
    let fx = fx();
    for due in ["now and then", "tomorrow at the pool", "p1", "tomorrow #x"] {
        let json = format!(r#"{{"text":"Call mom","due":"{due}"}}"#);
        assert!(asks(&fx, &json).due_unread, "{due}");
    }
    for due in ["tomorrow", "Every weekday at 8 AM", "none", ""] {
        let json = format!(r#"{{"text":"Call mom","due":"{due}"}}"#);
        assert!(!asks(&fx, &json).due_unread, "{due}");
    }
    let nameless = serde_json::from_str(r#"{"text":"tomorrow"}"#).unwrap();
    assert_eq!(
        fx.svc.shortcut_asks_at(&nameless, fx.today).unwrap_err(),
        "Say what the task is, not only when."
    );
}

#[test]
fn a_date_keeps_a_typed_streak() {
    let fx = fx();
    let json = r#"{"text":"Stretch every day streak 30","due":"Dec 26"}"#;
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
        (r#""section":"gone""#, "That section isn't in Keel anymore."),
        (
            r#""repeat":"now and then""#,
            "Keel doesn't know the repeat “now and then”. Try one like “every weekday”.",
        ),
        (
            r#""due":"now and then""#,
            "Keel doesn't know the date “now and then”. Try one like “tomorrow 5 PM”.",
        ),
    ] {
        let json = format!(r#"{{"text":"Call mom",{field}}}"#);
        assert_eq!(send(&fx, &json).unwrap_err(), line);
    }
    assert!(fx.svc.all_tasks_at(fx.today).unwrap().is_empty());
}
