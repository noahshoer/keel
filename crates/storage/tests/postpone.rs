//! Postponing a task, by `Action::TaskPostpone` or a new due (`TaskUpdate`),
//! and undoing it.
//! 2026-10-21 is a Wednesday.
use chrono::NaiveDate;
use keel_core::commands::{apply_at, Action, ApplyResult, Command, DueEdit};
use keel_core::ids::Id;
use keel_core::model::{Due, LastCompletion, Task};
use keel_core::postpone::Postponed;
use keel_core::recurrence::Recurrence;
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

    fn run(&mut self, action: Action) -> ApplyResult {
        self.n += 1;
        apply_at(
            &self.repo,
            Command {
                uuid: format!("u{}", self.n),
                temp_id: None,
                action,
            },
            NaiveDate::from_ymd_opt(2026, 10, 21).unwrap(),
        )
        .unwrap()
    }

    fn task(&self, due: Option<Due>, edit: impl FnOnce(&mut Task)) -> Id {
        let mut t = Task::new("x", Id::from("home"));
        t.due = due;
        edit(&mut t);
        self.repo.upsert_task(&t).unwrap();
        t.id
    }

    fn postpone(&mut self, id: &Id) -> Option<Postponed> {
        self.run(Action::TaskPostpone { id: id.clone() }).postponed
    }

    fn update(&mut self, id: &Id, content: Option<&str>, due: Option<DueEdit>) -> ApplyResult {
        self.run(Action::TaskUpdate {
            id: id.clone(),
            content: content.map(str::to_string),
            description: None,
            priority: None,
            project_id: None,
            labels: None,
            due,
            is_collapsed: None,
            deadline: None,
        })
    }

    fn undo(&mut self, postponed: Postponed) {
        self.run(Action::TaskUndoPostpone { postponed });
    }

    fn get(&self, id: &Id) -> Task {
        self.repo.get_task(id).unwrap().unwrap()
    }

    /// Postpones, checks the new date, and that undoing puts everything back.
    fn round_trip(&mut self, id: &Id, to: &str) {
        let before = self.get(id);
        let was = self.postpone(id).unwrap();
        assert_eq!(was.to, to);
        assert_eq!(self.get(id).due.unwrap().date, to);
        self.undo(was);
        let mut after = self.get(id);
        after.updated_at = before.updated_at;
        assert_eq!(after, before);
    }
}

fn wednesdays(date: &str) -> Due {
    Due::repeating(date, "every Wed", Recurrence::Weekly(vec![2]))
}

#[test]
fn a_plain_task_moves_and_undo_puts_it_back() {
    let mut h = H::new();
    let today = h.task(Some(Due::new("2026-10-21", "today")), |_| {});
    h.round_trip(&today, "2026-10-22");
    let timed = h.task(Some(Due::new("2026-10-19T09:00:00", "mon 9am")), |_| {});
    h.round_trip(&timed, "2026-10-22T09:00:00");
    let undated = h.task(None, |_| {});
    h.round_trip(&undated, "2026-10-22");
}

#[test]
fn a_repeating_task_moves_one_occurrence_and_undo_restores_its_streak() {
    let mut h = H::new();
    let streak = |t: &mut Task| {
        t.streak_enabled = true;
        t.streak_current = 4;
        t.streak_best = 9;
        t.streak_last_period = Some("2026-10-14".into());
        t.last_completion = Some(LastCompletion {
            moved_to: "2026-10-21".into(),
            date: "2026-10-14".into(),
            streak_current: 3,
            streak_best: 9,
            streak_last_period: Some("2026-10-07".into()),
            moved_from: None,
            completed_on: Some("2026-10-14".into()),
        });
    };
    let id = h.task(Some(wednesdays("2026-10-21")), streak);
    h.round_trip(&id, "2026-10-22");

    h.postpone(&id);
    let t = h.get(&id);
    let due = t.due.unwrap();
    assert_eq!(due.recurrence, Some(Recurrence::Weekly(vec![2])));
    assert_eq!(due.string, "every Wed");
    assert_eq!(due.moved_from.as_deref(), Some("2026-10-21"));
    assert_eq!((t.streak_current, t.streak_best), (0, 9));

    // Again: it still stands in for the same Wednesday.
    h.round_trip(&id, "2026-10-23");
    h.postpone(&id);
    let due = h.get(&id).due.unwrap();
    assert_eq!(due.moved_from.as_deref(), Some("2026-10-21"));
    // Completing it goes on to the next Wednesday.
    h.run(Action::TaskComplete { id: id.clone() });
    assert_eq!(h.get(&id).due.unwrap().date, "2026-10-28");
}

#[test]
fn a_done_or_deleted_task_stays_as_it_is() {
    let mut h = H::new();
    let due = || Some(Due::new("2026-10-21", "today"));
    let done = h.task(due(), |t| t.checked = true);
    let gone = h.task(due(), |t| t.is_deleted = true);
    for id in [done, gone, Id::from("nope")] {
        assert_eq!(h.postpone(&id), None);
    }
}

#[test]
fn undo_leaves_a_task_changed_since() {
    let mut h = H::new();
    let id = h.task(Some(Due::new("2026-10-21", "today")), |_| {});
    let was = h.postpone(&id).unwrap();
    h.postpone(&id);
    h.undo(was.clone());
    assert_eq!(h.get(&id).due.unwrap().date, "2026-10-23");

    let id = h.task(Some(Due::new("2026-10-21", "today")), |_| {});
    let was = h.postpone(&id).unwrap();
    h.run(Action::TaskComplete { id: id.clone() });
    h.undo(was);
    assert_eq!(h.get(&id).due.unwrap().date, "2026-10-22");
}

#[test]
fn a_new_due_can_be_undone_too() {
    let mut h = H::new();
    let edit = |date: Option<&str>, recurrence: Option<Recurrence>| DueEdit {
        date: date.map(str::to_string),
        recurrence,
        until: None,
    };
    let weekly = || Some(Recurrence::Weekly(vec![2]));
    for (due, to) in [
        // Its next occurrence.
        (edit(Some("2026-10-28"), weekly()), "2026-10-28"),
        (edit(Some("2026-10-23"), weekly()), "2026-10-23"),
        (
            edit(Some("2026-10-21"), Some(Recurrence::Daily)),
            "2026-10-21",
        ),
        (edit(None, None), ""),
    ] {
        let id = h.task(Some(wednesdays("2026-10-21")), |t| {
            t.streak_enabled = true;
            t.streak_current = 4;
            t.streak_best = 9;
            t.streak_last_period = Some("2026-10-14".into());
        });
        let before = h.get(&id);
        let was = h.update(&id, None, Some(due)).postponed.unwrap();
        assert_eq!(was.to, to);
        assert_eq!(h.get(&id).streak_current, 0);
        h.undo(was);
        let mut after = h.get(&id);
        after.updated_at = before.updated_at;
        assert_eq!(after, before);
    }
}

#[test]
fn skipping_to_the_next_occurrence_isnt_a_move() {
    let mut h = H::new();
    let id = h.task(Some(wednesdays("2026-10-21")), |_| {});
    let due = DueEdit {
        date: Some("2026-10-28".into()),
        recurrence: Some(Recurrence::Weekly(vec![2])),
        until: None,
    };
    h.update(&id, None, Some(due));
    assert_eq!(h.get(&id).due.unwrap().moved_from, None);
}

#[test]
fn an_update_that_leaves_the_due_has_nothing_to_undo() {
    let mut h = H::new();
    let id = h.task(Some(Due::new("2026-10-21", "2026-10-21")), |_| {});
    assert_eq!(h.update(&id, Some("y"), None).postponed, None);
    let same = DueEdit {
        date: Some("2026-10-21".into()),
        recurrence: None,
        until: None,
    };
    assert_eq!(h.update(&id, None, Some(same)).postponed, None);
}
