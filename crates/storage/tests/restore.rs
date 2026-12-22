//! Undoing a delete (`Action::TaskRestore`).
use chrono::NaiveDate;
use keel_core::commands::{apply_at, Action, ApplyResult, Command, Deleted};
use keel_core::ids::Id;
use keel_core::model::{Project, Task};
use keel_core::repository::Repository;
use keel_storage::SqliteRepo;

struct H {
    repo: SqliteRepo,
    n: u32,
}

impl H {
    fn new() -> Self {
        let repo = SqliteRepo::open_in_memory().unwrap();
        let mut inbox = Project::new("Inbox");
        inbox.id = Id::from("inbox");
        inbox.is_inbox = true;
        repo.upsert_project(&inbox).unwrap();
        let mut home = Project::new("Home");
        home.id = Id::from("home");
        repo.upsert_project(&home).unwrap();
        H { repo, n: 0 }
    }

    fn run(&mut self, action: Action) -> ApplyResult {
        self.n += 1;
        apply_at(
            &self.repo,
            Command {
                uuid: format!("u{}", self.n),
                temp_id: Some("t".into()),
                action,
            },
            NaiveDate::from_ymd_opt(2026, 12, 22).unwrap(),
        )
        .unwrap()
    }

    /// A task in Home, saved directly so a test can set any field.
    fn task(&self, name: &str, parent: Option<&Id>, edit: impl FnOnce(&mut Task)) -> Id {
        let mut t = Task::new(name, Id::from("home"));
        t.parent_id = parent.cloned();
        edit(&mut t);
        self.repo.upsert_task(&t).unwrap();
        t.id
    }

    fn section(&mut self) -> Id {
        self.run(Action::SectionAdd {
            project_id: Id::from("home"),
            name: "Later".into(),
        })
        .id_mapping["t"]
            .clone()
    }

    fn remind(&mut self, task: &Id) -> Id {
        self.run(Action::ReminderAdd {
            task_id: task.clone(),
            minute_offset: Some(10),
            at: None,
        })
        .id_mapping["t"]
            .clone()
    }

    fn delete(&mut self, id: &Id) -> Deleted {
        self.run(Action::TaskDelete { id: id.clone() }).deleted
    }

    fn restore(&mut self, d: Deleted) {
        self.run(Action::TaskRestore {
            task_ids: d.task_ids,
            reminder_ids: d.reminder_ids,
        });
    }

    fn get(&self, id: &Id) -> Task {
        self.repo.get_task(id).unwrap().unwrap()
    }
}

#[test]
fn undo_brings_back_the_task_its_subtasks_streak_and_reminders() {
    let mut h = H::new();
    let parent = h.task("Run", None, |t| {
        t.streak_enabled = true;
        t.streak_current = 12;
        t.streak_best = 20;
        t.streak_goal = Some(30);
        t.streak_last_period = Some("2026-12-21".into());
    });
    let child = h.task("Stretch", Some(&parent), |t| t.checked = true);
    let grandchild = h.task("Calves", Some(&child), |t| {
        t.streak_enabled = true;
        t.streak_current = 3;
    });
    let r1 = h.remind(&parent);
    let r2 = h.remind(&grandchild);
    let before = [&parent, &child, &grandchild].map(|id| h.get(id));

    let gone = h.delete(&parent);
    assert_eq!(gone.task_ids, [&parent, &child, &grandchild].map(Id::clone));
    assert_eq!(gone.reminder_ids, vec![r1.clone(), r2.clone()]);
    assert!(h.repo.list_all_tasks().unwrap().is_empty());

    h.restore(gone);
    for old in before {
        let mut now = h.get(&old.id);
        now.updated_at = old.updated_at;
        assert_eq!(now, old);
    }
    let reminders: Vec<Id> = h
        .repo
        .list_reminders()
        .unwrap()
        .into_iter()
        .map(|r| r.id)
        .collect();
    assert_eq!(reminders, vec![r1, r2]);
}

#[test]
fn what_was_deleted_earlier_stays_deleted() {
    let mut h = H::new();
    let parent = h.task("Run", None, |_| {});
    let kept = h.task("Stretch", Some(&parent), |_| {});
    let dropped = h.task("Old", Some(&parent), |_| {});
    let reminder = h.remind(&parent);
    h.delete(&dropped);
    h.run(Action::ReminderDelete { id: reminder });

    let gone = h.delete(&parent);
    h.restore(gone);
    assert!(!h.get(&parent).is_deleted);
    assert!(!h.get(&kept).is_deleted);
    assert!(h.get(&dropped).is_deleted);
    assert!(h.repo.list_reminders().unwrap().is_empty());
}

#[test]
fn deleting_a_deleted_task_reports_nothing() {
    let mut h = H::new();
    let t = h.task("Run", None, |_| {});
    h.delete(&t);
    assert_eq!(h.delete(&t), Deleted::default());
}

#[test]
fn a_task_whose_place_is_gone_comes_back_where_it_can_be_seen() {
    let mut h = H::new();
    let section = h.section();
    let in_section = h.task("A", None, |t| t.section_id = Some(section.clone()));
    let gone = h.delete(&in_section);
    h.run(Action::SectionDelete { id: section });
    h.restore(gone);
    let t = h.get(&in_section);
    assert_eq!((t.project_id.as_str(), t.section_id), ("home", None));

    let parent = h.task("P", None, |_| {});
    let child = h.task("C", Some(&parent), |_| {});
    let gone = h.delete(&child);
    h.delete(&parent);
    h.restore(gone);
    assert_eq!(h.get(&child).parent_id, None);

    let top = h.task("T", None, |_| {});
    let sub = h.task("S", Some(&top), |_| {});
    let gone = h.delete(&top);
    h.run(Action::ProjectDelete {
        id: Id::from("home"),
    });
    h.restore(gone);
    assert_eq!(h.get(&top).project_id.as_str(), "inbox");
    let s = h.get(&sub);
    assert_eq!((s.project_id.as_str(), s.parent_id), ("inbox", Some(top)));
}

#[test]
fn a_subtask_follows_a_parent_moved_since() {
    let mut h = H::new();
    let parent = h.task("P", None, |_| {});
    let child = h.task("C", Some(&parent), |_| {});
    let gone = h.delete(&child);
    h.run(Action::TaskMove {
        id: parent,
        project_id: Id::from("inbox"),
        section_id: None,
    });
    h.restore(gone);
    assert_eq!(h.get(&child).project_id.as_str(), "inbox");
}
