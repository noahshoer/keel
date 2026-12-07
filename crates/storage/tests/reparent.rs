//! `task_set_parent` (issue #40): a task, with its sub-tree, goes under
//! another task or back to the top level.

use keel_core::commands::{apply, Action, Command};
use keel_core::ids::Id;
use keel_core::model::Task;
use keel_core::repository::Repository;
use keel_storage::SqliteRepo;

struct H {
    repo: SqliteRepo,
    n: u32,
}

impl H {
    fn new() -> Self {
        H {
            repo: SqliteRepo::open_in_memory().unwrap(),
            n: 0,
        }
    }

    fn run(&mut self, action: Action) -> Option<Id> {
        self.n += 1;
        apply(
            &self.repo,
            Command {
                uuid: format!("u{}", self.n),
                temp_id: Some("t".into()),
                action,
            },
        )
        .unwrap()
        .id_mapping
        .get("t")
        .cloned()
    }

    fn task(&mut self, name: &str, project: &str, parent: Option<&Id>) -> Id {
        self.run(Action::TaskAdd {
            content: name.into(),
            project_id: Id::from(project),
            description: None,
            priority: None,
            due: None,
            labels: None,
            parent_id: parent.cloned(),
            section_id: None,
            recurrence: None,
            deadline: None,
        })
        .unwrap()
    }

    fn set_parent(&mut self, id: &Id, parent: Option<&Id>) {
        self.run(Action::TaskSetParent {
            id: id.clone(),
            parent_id: parent.cloned(),
        });
    }

    fn get(&self, id: &Id) -> Task {
        self.repo.get_task(id).unwrap().unwrap()
    }
}

#[test]
fn the_sub_tree_takes_the_new_parents_project_and_section() {
    let mut h = H::new();
    let section = h
        .run(Action::SectionAdd {
            project_id: Id::from("Q"),
            name: "Later".into(),
        })
        .unwrap();
    let parent = h.task("parent", "Q", None);
    h.run(Action::TaskMove {
        id: parent.clone(),
        project_id: Id::from("Q"),
        section_id: Some(section.clone()),
    });
    let task = h.task("task", "P", None);
    let child = h.task("child", "P", Some(&task));

    h.set_parent(&task, Some(&parent));

    assert_eq!(h.get(&task).parent_id, Some(parent));
    assert_eq!(h.get(&child).parent_id, Some(task.clone()));
    for id in [&task, &child] {
        assert_eq!(h.get(id).project_id, Id::from("Q"));
        assert_eq!(h.get(id).section_id, Some(section.clone()));
    }
}

#[test]
fn a_sub_task_moves_from_one_parent_to_another() {
    let mut h = H::new();
    let first = h.task("first", "P", None);
    let second = h.task("second", "P", None);
    let nested = h.task("nested", "P", Some(&second));
    let sub = h.task("sub", "P", Some(&first));

    h.set_parent(&sub, Some(&nested));

    assert_eq!(h.get(&sub).parent_id, Some(nested));
}

#[test]
fn no_parent_returns_it_to_the_top_level_where_it_is() {
    let mut h = H::new();
    let parent = h.task("parent", "P", None);
    let sub = h.task("sub", "P", Some(&parent));
    h.run(Action::TaskMove {
        id: sub.clone(),
        project_id: Id::from("Q"),
        section_id: None,
    });

    h.set_parent(&sub, None);

    assert_eq!(h.get(&sub).parent_id, None);
    assert_eq!(h.get(&sub).project_id, Id::from("Q"));
}

#[test]
fn a_task_cannot_go_under_itself_or_its_own_sub_tree() {
    let mut h = H::new();
    let task = h.task("task", "P", None);
    let child = h.task("child", "P", Some(&task));
    let grandchild = h.task("grandchild", "P", Some(&child));

    for parent in [&task, &child, &grandchild] {
        h.set_parent(&task, Some(parent));
        assert_eq!(h.get(&task).parent_id, None);
    }
}

#[test]
fn a_missing_or_deleted_parent_changes_nothing() {
    let mut h = H::new();
    let old = h.task("old", "P", None);
    let gone = h.task("gone", "Q", None);
    let sub = h.task("sub", "P", Some(&old));
    h.run(Action::TaskDelete { id: gone.clone() });

    for parent in [Id::from("nowhere"), gone] {
        h.set_parent(&sub, Some(&parent));
        assert_eq!(h.get(&sub).parent_id, Some(old.clone()));
        assert_eq!(h.get(&sub).project_id, Id::from("P"));
    }
}
