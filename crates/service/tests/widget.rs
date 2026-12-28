//! What the widgets show, today and on the days after, and completing from one.

mod common;

use common::{d, Fx, NewTask};
use keel_core::commands::Action;
use keel_core::model::{Due, Priority};
use keel_core::recurrence::Recurrence;
use keel_core::widget::{CompletionMark, PageGroup, WidgetDay, WidgetPage, ROWS};

/// Wednesday.
fn fx() -> Fx {
    Fx::on(d(2026, 12, 23))
}

fn on(date: &str) -> Option<Due> {
    Some(Due::new(date, date))
}

fn pages(fx: &Fx) -> Vec<WidgetPage> {
    fx.svc.widget_pages_at(fx.today).unwrap().pages
}

/// The page called `name`, on each day.
fn page(fx: &Fx, name: &str) -> Vec<WidgetDay> {
    let page = pages(fx).into_iter().find(|p| p.name == name);
    page.unwrap_or_else(|| panic!("no page {name}")).days
}

fn days(fx: &Fx) -> Vec<WidgetDay> {
    page(fx, "Today")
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

#[test]
fn every_page_is_offered_in_the_sidebars_order() {
    let mut fx = fx();
    let home = fx
        .run(Action::ProjectAdd {
            name: "Home".into(),
        })
        .id_mapping["t"]
        .clone();
    fx.run(Action::LabelAdd {
        name: "errand".into(),
    });
    fx.run(Action::FilterAdd {
        name: "Urgent".into(),
        query: "p1".into(),
    });
    let pages = pages(&fx);
    let listed: Vec<_> = pages.iter().map(|p| (p.name.as_str(), p.group)).collect();
    assert_eq!(
        listed,
        [
            ("Today", PageGroup::Main),
            ("Upcoming", PageGroup::Main),
            ("Inbox", PageGroup::Main),
            ("Home", PageGroup::Project),
            ("errand", PageGroup::Label),
            ("Urgent", PageGroup::Filter),
        ]
    );
    assert_eq!(pages[3].id, format!("project:{home}"));
    let inboxes: Vec<_> = pages.iter().filter(|p| p.inbox).map(|p| &p.name).collect();
    assert_eq!(inboxes, ["Inbox"]);
}

#[test]
fn a_project_page_lists_its_open_tasks_with_their_dates() {
    let mut fx = fx();
    let home = fx
        .run(Action::ProjectAdd {
            name: "Home".into(),
        })
        .id_mapping["t"]
        .clone();
    fx.add_task(NewTask::new("Elsewhere"));
    fx.add_task(NewTask::new("Paint").due(on("2026-12-24")).project(&home));
    fx.add_task(NewTask::new("Sweep").due(on("2026-12-23")).project(&home));
    let day = &page(&fx, "Home")[0];
    assert_eq!(titles(day), ["Paint", "Sweep"]);
    assert_eq!(day.tasks[0].when.as_deref(), Some("Tomorrow"));
    assert_eq!(day.tasks[1].when.as_deref(), Some("Today"));
    assert_eq!(day.tasks[0].project, None);
}

#[test]
fn label_and_filter_pages_list_what_matches() {
    let mut fx = fx();
    fx.run(Action::LabelAdd {
        name: "errand".into(),
    });
    fx.run(Action::FilterAdd {
        name: "Urgent".into(),
        query: "p1, @errand".into(),
    });
    fx.run(Action::FilterAdd {
        name: "Broken".into(),
        query: "p1 &".into(),
    });
    fx.add_task(
        NewTask::new("Post office")
            .priority(Priority::P1)
            .labels(&["errand"]),
    );
    fx.add_task(NewTask::new("Plain"));
    assert_eq!(titles(&page(&fx, "errand")[0]), ["Post office"]);
    // In both comma groups, listed once.
    let urgent = &page(&fx, "Urgent")[0];
    assert_eq!((titles(urgent), urgent.count), (vec!["Post office"], 1));
    assert_eq!(page(&fx, "Broken")[0].count, 0);
}

#[test]
fn upcoming_reaches_two_weeks() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Late").due(on("2026-12-20")));
    fx.add_task(NewTask::new("In").due(on("2027-01-05")));
    fx.add_task(NewTask::new("Out").due(on("2027-01-06")));
    let days = page(&fx, "Upcoming");
    assert_eq!(titles(&days[0]), ["Late", "In"]);
    assert_eq!(titles(&days[1]), ["Late", "In", "Out"]);
}

#[test]
fn completing_twice_moves_a_repeating_task_once() {
    let mut fx = fx();
    let id = fx.add_task(
        NewTask::new("Water")
            .due(on("2026-12-23"))
            .recurrence(Recurrence::Daily),
    );
    let shown = days(&fx)[0].tasks[0].due.clone();
    let complete = |fx: &Fx| {
        fx.svc
            .complete_from_widget_at(&id, shown.as_deref(), fx.today)
            .unwrap()
    };
    assert!(complete(&fx));
    assert_eq!(fx.date(&id), "2026-12-24");
    assert!(!complete(&fx));
    assert_eq!(fx.date(&id), "2026-12-24");
    assert_eq!(days(&fx)[0].count, 0);
}

#[test]
fn completing_an_undated_task_once() {
    let mut fx = fx();
    let id = fx.add_task(NewTask::new("Someday"));
    let complete = |fx: &Fx| fx.svc.complete_from_widget_at(&id, None, fx.today).unwrap();
    assert!(complete(&fx));
    assert!(fx.get(&id).checked);
    assert!(!complete(&fx));
}

#[test]
fn circles_fill_with_the_mark_chosen_in_settings() {
    let fx = fx();
    let mark = || fx.svc.widget_pages_at(fx.today).unwrap().mark;
    assert_eq!(mark(), CompletionMark::Wave);
    assert!(fx.svc.set_completion_mark(CompletionMark::Pine).unwrap());
    assert_eq!(mark(), CompletionMark::Pine);
    // Said again at every start: nothing to redraw.
    assert!(!fx.svc.set_completion_mark(CompletionMark::Pine).unwrap());
}

#[test]
fn the_control_offers_repeating_tasks_first_and_knows_what_is_done() {
    let mut fx = fx();
    fx.add_task(NewTask::new("Call mom").due(on("2026-12-20")));
    fx.add_task(NewTask::new("Someday"));
    let stretch = fx.add_task(
        NewTask::new("Stretch")
            .due(on("2026-12-23"))
            .recurrence(Recurrence::Daily),
    );
    let done = fx.add_task(NewTask::new("Done"));
    fx.complete(&done);
    let offered = |fx: &Fx, day| {
        let tasks = fx.svc.widget_pages_at(day).unwrap().tasks;
        let read = tasks.into_iter().map(|t| (t.title, t.again));
        read.collect::<Vec<_>>()
    };
    let open = |title: &str| (title.to_string(), None);
    let all_open = [open("Stretch"), open("Call mom"), open("Someday")];
    assert_eq!(offered(&fx, fx.today), all_open);

    fx.svc
        .complete_from_shortcut_at(&stretch, fx.today)
        .unwrap();
    assert_eq!(
        offered(&fx, fx.today)[0],
        ("Stretch".to_string(), Some("2026-12-24".to_string()))
    );
    assert_eq!(offered(&fx, d(2026, 12, 24)), all_open);
}
