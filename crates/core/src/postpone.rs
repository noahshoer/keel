//! Postponing a task: the days it can go to, and what undoing a new date puts back.

use chrono::{Days, NaiveDate};
use serde::{Deserialize, Serialize};

use crate::calendar::day_label;
use crate::ids::Id;
use crate::model::{parse_ymd_prefix, ymd, Due, LastCompletion, Task};

/// The day a task due on `due` is postponed to: tomorrow when it's due today,
/// overdue or has no date, and otherwise the day after its date.
pub fn postponed_date(due: Option<NaiveDate>, today: NaiveDate) -> NaiveDate {
    let from = due.map_or(today, |d| d.max(today));
    from.checked_add_days(Days::new(1)).unwrap_or(from)
}

/// `due` postponed: its time, repeat and end stay, only the day changes.
pub(crate) fn postponed_due(due: Option<&Due>, today: NaiveDate) -> Due {
    let day = ymd(postponed_date(
        due.and_then(|d| parse_ymd_prefix(&d.date)),
        today,
    ));
    let Some(old) = due else {
        return Due::new(day.clone(), day);
    };
    let date = format!("{day}{}", old.date.get(10..).unwrap_or(""));
    Due {
        // A one-off due is described by its date, a repeat by its rule.
        string: if old.is_recurring {
            old.string.clone()
        } else {
            date.clone()
        },
        date,
        ..old.clone()
    }
}

/// Where skipping a repeating task's occurrence takes it: the row scheduler's
/// "Next occurrence".
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct NextOccurrence {
    /// The day, `YYYY-MM-DD`.
    pub date: String,
    /// It as the scheduler shows it: "Wed 28 Oct".
    pub hint: String,
}

/// The first day `task` repeats on after today and after the occurrence it's
/// on now (a moved one's own day included). `None` when it doesn't repeat, or
/// when the repeat ends before then.
pub fn next_occurrence(task: &Task, today: NaiveDate) -> Option<NextOccurrence> {
    let due = task.due.as_ref()?;
    let rule = due.recurrence.as_ref()?;
    let passed = [Some(due.date.as_str()), due.moved_from.as_deref()]
        .into_iter()
        .flatten()
        .filter_map(parse_ymd_prefix)
        .fold(today, NaiveDate::max);
    let next = rule.next_after(passed);
    if due.until_date().is_some_and(|end| next > end) {
        return None;
    }
    Some(NextOccurrence {
        date: ymd(next),
        hint: day_label(next, today),
    })
}

/// What a `TaskPostpone`, or a `TaskUpdate` of the due, changed: all there is to undo it with.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Postponed {
    /// The task.
    pub task_id: Id,
    /// The due date it was given, "" for none. Once the date is anything else, it can't be undone.
    pub to: String,
    /// The due before; `None` when it had none.
    pub due: Option<Due>,
    /// The streak's current run before.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub streak_current: i64,
    /// The streak's last credited date before.
    pub streak_last_period: Option<String>,
    /// The completion that could be undone before.
    pub last_completion: Option<LastCompletion>,
}

impl Postponed {
    /// `after` is `before` with another due.
    pub(crate) fn between(before: Task, after: &Task) -> Postponed {
        Postponed {
            task_id: before.id,
            to: due_text(after).to_string(),
            due: before.due,
            streak_current: before.streak_current,
            streak_last_period: before.streak_last_period,
            last_completion: before.last_completion,
        }
    }

    /// The task still has the date it was given.
    pub(crate) fn undoes(&self, task: &Task) -> bool {
        !task.is_deleted && !task.checked && due_text(task) == self.to
    }
}

/// A task's due date and time as stored, "" for none.
fn due_text(task: &Task) -> &str {
    task.due.as_ref().map_or("", |d| &d.date)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::recurrence::Recurrence;

    fn d(s: &str) -> NaiveDate {
        s.parse().unwrap()
    }

    #[test]
    fn goes_to_tomorrow_or_the_day_after_a_later_date() {
        let today = d("2026-12-31");
        let to = |due: Option<&str>| ymd(postponed_date(due.map(d), today));
        assert_eq!(to(None), "2027-01-01");
        assert_eq!(to(Some("2026-12-31")), "2027-01-01");
        assert_eq!(to(Some("2026-12-02")), "2027-01-01");
        assert_eq!(to(Some("2027-01-01")), "2027-01-02");
        assert_eq!(to(Some("2027-02-28")), "2027-03-01");
    }

    #[test]
    fn keeps_the_time() {
        let old = Due::new("2026-12-20T09:30:00", "2026-12-20T09:30:00");
        let new = postponed_due(Some(&old), d("2026-12-23"));
        assert_eq!(new.date, "2026-12-24T09:30:00");
        assert_eq!(new.string, new.date);
    }

    #[test]
    fn the_next_occurrence_is_after_today_and_after_the_one_its_on() {
        // 2026-10-21 is a Wednesday.
        let next = |date: &str, moved_from: Option<&str>, today: &str| {
            let mut task = Task::new("Run", Id::from("p"));
            task.due = Some(Due {
                moved_from: moved_from.map(str::to_string),
                ..Due::repeating(date, "every Wed", Recurrence::Weekly(vec![2]))
            });
            next_occurrence(&task, d(today)).unwrap().date
        };
        assert_eq!(next("2026-10-21", None, "2026-10-21"), "2026-10-28");
        assert_eq!(
            next("2026-10-21T09:00:00", None, "2026-10-19"),
            "2026-10-28"
        );
        // Overdue: never a day that's gone too.
        assert_eq!(next("2026-10-07", None, "2026-10-20"), "2026-10-21");
        // Moved a day later, or earlier: not the occurrence it stands in for.
        assert_eq!(
            next("2026-10-22", Some("2026-10-21"), "2026-10-22"),
            "2026-10-28"
        );
        assert_eq!(
            next("2026-10-19", Some("2026-10-21"), "2026-10-19"),
            "2026-10-28"
        );
    }

    #[test]
    fn no_next_occurrence_without_a_repeat_or_past_its_end() {
        let today = d("2026-10-21");
        let mut task = Task::new("Run", Id::from("p"));
        assert_eq!(next_occurrence(&task, today), None);
        task.due = Some(Due::new("2026-10-21", "today"));
        assert_eq!(next_occurrence(&task, today), None);
        let mut due = Due::repeating("2026-10-21", "every Wed", Recurrence::Weekly(vec![2]));
        due.until = Some("2026-10-28".into());
        task.due = Some(due.clone());
        assert_eq!(
            next_occurrence(&task, today),
            Some(NextOccurrence {
                date: "2026-10-28".into(),
                hint: "Wed 28 Oct".into(),
            })
        );
        due.until = Some("2026-10-27".into());
        task.due = Some(due);
        assert_eq!(next_occurrence(&task, today), None);
    }
}
