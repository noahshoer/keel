//! Postponing a task (a swipe on its row): the day it goes to, and what
//! undoing it puts back.

use chrono::{Days, NaiveDate};
use serde::{Deserialize, Serialize};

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

/// What postponing a task would do, for its row to show before it does.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Postponement {
    /// The day it goes to, `YYYY-MM-DD`.
    pub date: String,
    /// It ends a streak that's going, so the UI asks first.
    pub loses_streak: bool,
}

/// See [`Postponement`].
pub fn postponement(task: &Task, today: NaiveDate) -> Postponement {
    let due = task.due.as_ref();
    Postponement {
        date: ymd(postponed_date(
            due.and_then(|d| parse_ymd_prefix(&d.date)),
            today,
        )),
        loses_streak: task.streak_enabled
            && task.streak_current > 0
            && due.is_some_and(|d| d.is_recurring),
    }
}

/// What one `TaskPostpone` changed: all there is to undo it with.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Postponed {
    /// The postponed task.
    pub task_id: Id,
    /// The due date it was given. Once the date is anything else, it can't be undone.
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
    fn only_a_running_streak_is_lost() {
        let today = d("2026-12-23");
        let mut task = Task::new("Run", Id::from("p"));
        assert!(!postponement(&task, today).loses_streak);
        task.due = Some(Due {
            is_recurring: true,
            recurrence: Some(Recurrence::Daily),
            ..Due::new("2026-12-23", "every day")
        });
        task.streak_enabled = true;
        assert!(!postponement(&task, today).loses_streak);
        task.streak_current = 3;
        assert!(postponement(&task, today).loses_streak);
        task.streak_enabled = false;
        assert!(!postponement(&task, today).loses_streak);
    }
}
