use keel_core::commands::{apply, Action, Command};
use keel_core::ids::Id;
use keel_core::repository::Repository;
use keel_storage::SqliteRepo;

fn run(
    repo: &SqliteRepo,
    uuid: &str,
    temp: Option<&str>,
    action: Action,
) -> keel_core::commands::ApplyResult {
    apply(
        repo,
        Command {
            uuid: uuid.into(),
            temp_id: temp.map(str::to_string),
            action,
        },
    )
    .unwrap()
}

fn label_names(repo: &SqliteRepo) -> Vec<String> {
    repo.list_labels()
        .unwrap()
        .into_iter()
        .map(|l| l.name)
        .collect()
}

#[test]
fn add_and_list_labels() {
    let repo = SqliteRepo::open_in_memory().unwrap();
    run(
        &repo,
        "a",
        Some("x"),
        Action::LabelAdd {
            name: "work".into(),
        },
    );
    run(
        &repo,
        "b",
        Some("y"),
        Action::LabelAdd {
            name: "Home".into(),
        },
    );
    assert_eq!(
        label_names(&repo),
        vec!["Home", "work"],
        "sorted by name, case-insensitively"
    );
}

#[test]
fn duplicate_name_case_insensitive_is_noop() {
    let repo = SqliteRepo::open_in_memory().unwrap();
    let first = run(
        &repo,
        "a",
        Some("x"),
        Action::LabelAdd {
            name: "Home".into(),
        },
    );
    let second = run(
        &repo,
        "b",
        Some("y"),
        Action::LabelAdd {
            name: "  home ".into(),
        },
    );
    assert_eq!(label_names(&repo), vec!["Home"]);
    assert_eq!(
        second.id_mapping["y"], first.id_mapping["x"],
        "temp id maps to the existing label"
    );
}

#[test]
fn delete_label_strips_it_from_tasks() {
    let repo = SqliteRepo::open_in_memory().unwrap();
    let label = run(
        &repo,
        "a",
        Some("l"),
        Action::LabelAdd {
            name: "home".into(),
        },
    )
    .id_mapping["l"]
        .clone();
    let task = run(
        &repo,
        "b",
        Some("t"),
        Action::TaskAdd {
            content: "dishes".into(),
            project_id: Id::new(),
            description: None,
            priority: None,
            due: None,
            labels: Some(vec!["home".into(), "chores".into()]),
            parent_id: None,
            section_id: None,
            recurrence: None,
            deadline: None,
        },
    )
    .id_mapping["t"]
        .clone();

    run(&repo, "c", None, Action::LabelDelete { id: label });

    assert!(label_names(&repo).is_empty());
    assert_eq!(
        repo.get_task(&task).unwrap().unwrap().labels,
        vec!["chores".to_string()]
    );
}

fn refused(repo: &SqliteRepo, uuid: &str, action: Action) -> bool {
    apply(
        repo,
        Command {
            uuid: uuid.into(),
            temp_id: None,
            action,
        },
    )
    .is_err()
}

#[test]
fn a_new_label_name_cannot_have_spaces() {
    let repo = SqliteRepo::open_in_memory().unwrap();
    let id = run(
        &repo,
        "a",
        Some("x"),
        Action::LabelAdd {
            name: " home ".into(),
        },
    )
    .id_mapping["x"]
        .clone();
    assert!(refused(
        &repo,
        "b",
        Action::LabelAdd {
            name: "waiting on".into()
        }
    ));
    assert!(refused(
        &repo,
        "c",
        Action::LabelUpdate {
            id,
            name: "waiting on".into()
        }
    ));
    assert_eq!(label_names(&repo), vec!["home"]);
}

#[test]
fn a_label_stored_with_spaces_keeps_working() {
    let repo = SqliteRepo::open_in_memory().unwrap();
    let old = keel_core::model::Label::new("waiting on");
    repo.upsert_label(&old).unwrap();
    let added = run(
        &repo,
        "a",
        Some("x"),
        Action::LabelAdd {
            name: "Waiting On".into(),
        },
    );
    assert_eq!(added.id_mapping["x"], old.id);
    run(
        &repo,
        "b",
        None,
        Action::LabelUpdate {
            id: old.id,
            name: "waiting".into(),
        },
    );
    assert_eq!(label_names(&repo), vec!["waiting"]);
}
