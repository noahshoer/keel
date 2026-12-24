//! The date picker's calendar, shared by every platform (pure; host-tested):
//! the month grid with each day's flags, moving between months, and the
//! month / year choices. The web and the iPhone only draw what this returns.

use chrono::{Datelike, Duration, NaiveDate, Weekday};
use serde::{Deserialize, Serialize};

use crate::recurrence::Recurrence;

/// The month names, January first.
pub const MONTHS: [&str; 12] = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

/// Month names in three letters ("Jan" … "Dec").
pub(crate) const MONTHS_SHORT: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/// Weekday names in three letters, Monday first ("Mon" … "Sun").
pub(crate) const WEEKDAYS_SHORT: [&str; 7] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/// Weekday names in full, Monday first.
pub(crate) const WEEKDAYS_LONG: [&str; 7] = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

/// One day in the grid.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct DayCell {
    /// The date.
    pub date: NaiveDate,
    /// Day of the month.
    pub day: u32,
    /// Part of the shown month (not a leading/trailing day).
    pub in_month: bool,
    /// It is today.
    pub today: bool,
    /// It is before today.
    pub past: bool,
    /// It is the selected date.
    pub selected: bool,
    /// The task repeats on this day (today or later).
    pub repeat: bool,
}

/// The days a repeat lands on in a calendar: its rule, from its first day to its
/// end. The Repeat menu's preview and the date card's rings draw these.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct Repeats {
    /// How it repeats.
    pub rule: Recurrence,
    /// Its first day (the task's date), if known.
    #[serde(default)]
    pub from: Option<NaiveDate>,
    /// Its last day ("until dec 31"), if it has one.
    #[serde(default)]
    pub until: Option<NaiveDate>,
}

impl Repeats {
    /// The repeat lands on `date`, as a calendar opened on `today` marks it.
    pub fn marks(&self, date: NaiveDate, today: NaiveDate) -> bool {
        date >= today
            && self.from.is_none_or(|from| date >= from)
            && self.until.is_none_or(|until| date <= until)
            && self.rule.contains(date)
    }

    /// The next `count` days it lands on, from today, as "Tue 8 Dec": the Repeat
    /// menu's strip. A day more than 90 days off in another year adds its year
    /// ("Tue 1 Jun 2027"). Fewer once it ends.
    pub fn next_days(&self, today: NaiveDate, count: usize) -> Vec<String> {
        let start = self.from.map_or(today, |from| from.max(today));
        let mut days = Vec::with_capacity(count);
        let mut day = start;
        if !self.marks(day, today) {
            day = self.rule.next_after(day);
        }
        while days.len() < count && self.marks(day, today) {
            days.push(day_label(day, today));
            day = self.rule.next_after(day);
        }
        days
    }
}

/// "Tue 8 Dec", with the year when it is far off in another one.
pub(crate) fn day_label(day: NaiveDate, today: NaiveDate) -> String {
    let label = format!(
        "{} {} {}",
        WEEKDAYS_SHORT[day.weekday().num_days_from_monday() as usize],
        day.day(),
        MONTHS_SHORT[day.month0() as usize]
    );
    if day.year() != today.year() && (day - today).num_days() > 90 {
        format!("{label} {}", day.year())
    } else {
        label
    }
}

/// A month as the picker draws it.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct MonthView {
    /// The year shown.
    pub year: i32,
    /// The month shown, 1–12.
    pub month: u32,
    /// "October 2026".
    pub title: String,
    /// One-letter weekday headings, in the grid's order.
    pub weekdays: Vec<&'static str>,
    /// Six weeks of seven days.
    pub weeks: Vec<Vec<DayCell>>,
}

fn day_cell(
    date: NaiveDate,
    in_month: bool,
    today: NaiveDate,
    selected: Option<NaiveDate>,
    repeats: Option<&Repeats>,
) -> DayCell {
    DayCell {
        date,
        day: date.day(),
        in_month,
        today: date == today,
        past: date < today,
        selected: Some(date) == selected,
        repeat: repeats.is_some_and(|r| r.marks(date, today)),
    }
}

/// The month `year`/`month` (1-based), weeks starting on `week_start`.
pub fn month_view(
    year: i32,
    month: u32,
    week_start: Weekday,
    today: NaiveDate,
    selected: Option<NaiveDate>,
    repeats: Option<&Repeats>,
) -> MonthView {
    let first = NaiveDate::from_ymd_opt(year, month, 1).unwrap_or(today);
    let start = week_of(first, week_start);
    let weeks = (0..6)
        .map(|w| {
            (0..7)
                .map(|i| {
                    let date = start + Duration::days(w * 7 + i);
                    day_cell(
                        date,
                        date.month() == first.month(),
                        today,
                        selected,
                        repeats,
                    )
                })
                .collect()
        })
        .collect();
    let letters = ["M", "T", "W", "T", "F", "S", "S"];
    let from = week_start.num_days_from_monday() as usize;
    MonthView {
        year: first.year(),
        month: first.month(),
        title: format!("{} {}", MONTHS[first.month0() as usize], first.year()),
        weekdays: (0..7).map(|i| letters[(from + i) % 7]).collect(),
        weeks,
    }
}

/// "Start week on" values, as Settings saves them on the device.
pub const WEEK_START_MONDAY: &str = "monday";
/// Weeks start on Sunday.
pub const WEEK_START_SUNDAY: &str = "sunday";
/// Weeks start on Saturday.
pub const WEEK_START_SATURDAY: &str = "saturday";
/// Weeks start where the device's region does.
pub const WEEK_START_REGION: &str = "region";

/// The calendar's first column. `saved` is the device's "Start week on" choice
/// ("monday", "sunday", "saturday" or "region"); nothing or anything else is
/// Monday. `region_first_day` is what the device's region reports, 1 (Monday)
/// … 7 (Sunday): only Saturday and Sunday change it from Monday.
pub fn week_start(saved: Option<&str>, region_first_day: u8) -> Weekday {
    match saved {
        Some(WEEK_START_SUNDAY) => Weekday::Sun,
        Some(WEEK_START_SATURDAY) => Weekday::Sat,
        Some(WEEK_START_REGION) => weekday_from_number(region_first_day),
        _ => Weekday::Mon,
    }
}

/// A first column numbered 1 (Monday) … 7 (Sunday) as its weekday: only
/// Saturday and Sunday move it from Monday.
pub fn weekday_from_number(day: u8) -> Weekday {
    match day {
        7 => Weekday::Sun,
        6 => Weekday::Sat,
        _ => Weekday::Mon,
    }
}

/// A weekday as 1 (Monday) … 7 (Sunday), the number the web calendar passes around.
pub fn week_start_day(day: Weekday) -> u8 {
    day.number_from_monday() as u8
}

/// The years the calendar and its month / year wheel offer: last year to ten
/// ahead, stretched to hold the `shown` year.
pub fn year_choices(today: NaiveDate, shown: i32) -> Vec<i32> {
    (shown.min(today.year() - 1)..=shown.max(today.year() + 10)).collect()
}

/// The first day of the week holding `day`.
fn week_of(day: NaiveDate, week_start: Weekday) -> NaiveDate {
    let lead = (7 + day.weekday().num_days_from_monday() as i64
        - week_start.num_days_from_monday() as i64)
        % 7;
    day - Duration::days(lead)
}

/// The scrolling calendar's first week: the one holding January 1st of `first_year`.
fn first_week(first_year: i32, week_start: Weekday) -> NaiveDate {
    week_of(
        NaiveDate::from_ymd_opt(first_year, 1, 1).expect("day 1 exists"),
        week_start,
    )
}

/// The week each month of `first_year` through `last_year` starts in, January
/// first, counted from the week holding January 1st of `first_year`.
pub fn month_first_weeks(first_year: i32, last_year: i32, week_start: Weekday) -> Vec<u32> {
    let start = first_week(first_year, week_start);
    (first_year..=last_year)
        .flat_map(|year| (1..=12).map(move |month| (year, month)))
        .map(|(year, month)| {
            let first = NaiveDate::from_ymd_opt(year, month, 1).expect("day 1 exists");
            ((first - start).num_days() / 7) as u32
        })
        .collect()
}

/// `count` weeks of the unbroken run of weeks a scrolling calendar draws, from
/// week `from` (counted as in `month_first_weeks`). `in_month` means part of
/// the `shown` month, `(year, month)`.
#[allow(clippy::too_many_arguments)]
pub fn week_rows(
    first_year: i32,
    week_start: Weekday,
    from: u32,
    count: u32,
    shown: (i32, u32),
    today: NaiveDate,
    selected: Option<NaiveDate>,
    repeats: Option<&Repeats>,
) -> Vec<Vec<DayCell>> {
    let start = first_week(first_year, week_start);
    (from..from + count)
        .map(|w| {
            (0..7)
                .map(|i| {
                    let date = start + Duration::days(w as i64 * 7 + i);
                    let in_month = (date.year(), date.month()) == shown;
                    day_cell(date, in_month, today, selected, repeats)
                })
                .collect()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::recurrence::Recurrence;
    use chrono::{NaiveDate, Weekday};

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    #[test]
    fn a_month_view_flags_each_day() {
        let today = d(2026, 10, 23);
        let mon_fri = Recurrence::Weekly(vec![0, 4]);
        let v = month_view(
            2026,
            10,
            Weekday::Sun,
            today,
            Some(d(2026, 10, 24)),
            Some(&every(mon_fri, None, None)),
        );
        assert_eq!(v.title, "October 2026");
        assert_eq!(v.weekdays, ["S", "M", "T", "W", "T", "F", "S"]);
        assert_eq!(v.weeks.len(), 6);
        assert_eq!(
            v.weeks[0][0].date,
            d(2026, 9, 27),
            "Sunday-first: starts the Sunday before the 1st"
        );
        assert!(!v.weeks[0][0].in_month);
        let cell = |day| {
            v.weeks
                .iter()
                .flatten()
                .find(|c| c.date == d(2026, 10, day))
                .unwrap()
                .clone()
        };
        assert!(cell(23).today && !cell(23).past);
        assert!(cell(22).past);
        assert!(cell(24).selected);
        assert!(cell(26).repeat && cell(30).repeat && !cell(27).repeat);
        assert!(!cell(19).repeat, "past days aren't marked as repeats");
        assert_eq!(cell(5).day, 5);
    }

    fn every(rule: Recurrence, from: Option<NaiveDate>, until: Option<NaiveDate>) -> Repeats {
        Repeats { rule, from, until }
    }

    #[test]
    fn repeats_mark_only_between_first_day_and_end() {
        let today = d(2026, 10, 23);
        let r = every(
            Recurrence::Daily,
            Some(d(2026, 10, 25)),
            Some(d(2026, 10, 28)),
        );
        assert!(!r.marks(d(2026, 10, 24), today), "before the first day");
        assert!(r.marks(d(2026, 10, 25), today), "the first day");
        assert!(r.marks(d(2026, 10, 28), today), "the last day");
        assert!(!r.marks(d(2026, 10, 29), today), "after the end");
    }

    #[test]
    fn repeats_never_mark_the_past() {
        let today = d(2026, 10, 23);
        let r = every(Recurrence::Daily, Some(d(2026, 10, 1)), None);
        assert!(!r.marks(d(2026, 10, 22), today));
        assert!(r.marks(d(2026, 10, 23), today));
    }

    #[test]
    fn repeats_follow_the_rule() {
        let today = d(2026, 10, 23);
        let mondays = every(Recurrence::Weekly(vec![0]), None, None);
        assert!(mondays.marks(d(2026, 10, 26), today));
        assert!(!mondays.marks(d(2026, 10, 27), today));
    }

    #[test]
    fn next_days_are_the_repeats_coming_dates_from_today() {
        let today = d(2026, 12, 7);
        let r = every(Recurrence::Weekly(vec![1]), Some(d(2026, 12, 1)), None);
        assert_eq!(
            r.next_days(today, 3),
            ["Tue 8 Dec", "Tue 15 Dec", "Tue 22 Dec"],
            "from today, not from the overdue first day"
        );
    }

    #[test]
    fn next_days_count_today_and_start_at_a_later_first_day() {
        let today = d(2026, 12, 7);
        let daily = every(Recurrence::Daily, None, None);
        assert_eq!(daily.next_days(today, 2), ["Mon 7 Dec", "Tue 8 Dec"]);
        let later = every(Recurrence::Daily, Some(d(2026, 12, 20)), None);
        assert_eq!(later.next_days(today, 1), ["Sun 20 Dec"]);
    }

    #[test]
    fn next_days_stop_at_the_end() {
        let today = d(2026, 12, 7);
        let r = every(Recurrence::Daily, None, Some(d(2026, 12, 8)));
        assert_eq!(r.next_days(today, 4), ["Mon 7 Dec", "Tue 8 Dec"]);
        let over = every(Recurrence::Daily, None, Some(d(2026, 12, 6)));
        assert!(over.next_days(today, 4).is_empty());
    }

    #[test]
    fn next_days_name_the_year_only_when_far_off() {
        let today = d(2026, 12, 7);
        let r = every(Recurrence::Weekly(vec![1]), Some(d(2027, 1, 19)), None);
        assert_eq!(r.next_days(today, 1), ["Tue 19 Jan"], "next month: no year");
        let yearly = every(
            Recurrence::Yearly { month: 6, day: 1 },
            Some(d(2027, 6, 1)),
            None,
        );
        assert_eq!(
            yearly.next_days(today, 2),
            ["Tue 1 Jun 2027", "Thu 1 Jun 2028"]
        );
    }

    #[test]
    fn week_rows_mark_the_span_of_a_repeat() {
        let today = d(2026, 10, 23);
        let r = every(
            Recurrence::Daily,
            Some(d(2026, 10, 25)),
            Some(d(2026, 10, 26)),
        );
        let marked: Vec<NaiveDate> =
            week_rows(2026, Weekday::Mon, 0, 53, (2026, 10), today, None, Some(&r))
                .into_iter()
                .flatten()
                .filter(|c| c.repeat)
                .map(|c| c.date)
                .collect();
        assert_eq!(marked, [d(2026, 10, 25), d(2026, 10, 26)]);
    }

    #[test]
    fn the_week_starts_on_the_saved_choice_or_monday() {
        assert_eq!(week_start(Some("monday"), 7), Weekday::Mon);
        assert_eq!(week_start(Some("sunday"), 1), Weekday::Sun);
        assert_eq!(week_start(Some("saturday"), 1), Weekday::Sat);
        // Nothing saved, or something unreadable: Monday, whatever the region says.
        assert_eq!(week_start(None, 7), Weekday::Mon);
        assert_eq!(week_start(Some("tuesday"), 7), Weekday::Mon);
        assert_eq!(week_start(Some(""), 6), Weekday::Mon);
    }

    #[test]
    fn the_region_keeps_only_saturday_and_sunday() {
        assert_eq!(week_start(Some("region"), 7), Weekday::Sun);
        assert_eq!(week_start(Some("region"), 6), Weekday::Sat);
        for other in [0, 1, 2, 5, 9] {
            assert_eq!(week_start(Some("region"), other), Weekday::Mon, "{other}");
        }
    }

    #[test]
    fn week_start_days_number_monday_one_to_sunday_seven() {
        assert_eq!(week_start_day(Weekday::Mon), 1);
        assert_eq!(week_start_day(Weekday::Sat), 6);
        assert_eq!(week_start_day(Weekday::Sun), 7);
        for day in [Weekday::Mon, Weekday::Sat, Weekday::Sun] {
            assert_eq!(weekday_from_number(week_start_day(day)), day);
        }
    }

    #[test]
    fn monday_first_weeks_start_on_the_monday_before_the_1st() {
        let v = month_view(2026, 10, Weekday::Mon, d(2026, 10, 23), None, None);
        assert_eq!(v.weekdays[0], "M");
        assert_eq!(v.weeks[0][0].date, d(2026, 9, 28));
    }

    #[test]
    fn the_year_wheel_offers_last_year_to_ten_ahead_and_the_shown_year() {
        let today = d(2026, 10, 23);
        assert_eq!(year_choices(today, 2026), (2025..=2036).collect::<Vec<_>>());
        // Arrowed past either end: the wheel still holds the shown year.
        assert_eq!(year_choices(today, 2040).last(), Some(&2040));
        assert_eq!(year_choices(today, 2020).first(), Some(&2020));
        assert_eq!(MONTHS[9], "October");
        for (long, short) in MONTHS.iter().zip(MONTHS_SHORT) {
            assert_eq!(&long[..3], short);
        }
        for (long, short) in WEEKDAYS_LONG.iter().zip(WEEKDAYS_SHORT) {
            assert_eq!(&long[..3], short);
        }
    }

    #[test]
    fn month_first_weeks_finds_the_week_holding_each_first() {
        // Weeks from Sunday, counted from the week of January 1st 2026 (a Thursday).
        let weeks = month_first_weeks(2026, 2026, Weekday::Sun);
        assert_eq!(weeks.len(), 12);
        // February 1st is a Sunday, starting week 5; March 1st is too, four weeks on.
        assert_eq!(&weeks[..3], &[0, 5, 9]);
        // A range runs through its last December.
        assert_eq!(month_first_weeks(2026, 2027, Weekday::Sun).len(), 24);
    }

    #[test]
    fn week_rows_run_on_without_a_break_and_mark_the_shown_month() {
        let today = NaiveDate::from_ymd_opt(2026, 10, 30).unwrap();
        let selected = NaiveDate::from_ymd_opt(2026, 11, 3);
        // From week 43 of 2026's Sunday weeks: Oct 25 to Oct 31, then Nov 1 on.
        let rows = week_rows(2026, Weekday::Sun, 43, 2, (2026, 10), today, selected, None);
        assert_eq!(rows.len(), 2);
        let first = &rows[0];
        let second = &rows[1];
        assert_eq!(
            first[0].date,
            NaiveDate::from_ymd_opt(2026, 10, 25).unwrap()
        );
        assert_eq!(second[0].date, first[6].date + Duration::days(1));
        assert!(first[6].in_month);
        assert!(!second[0].in_month);
        assert!(first[5].today);
        assert!(second[2].selected);
        // The year counts too: the same month a year on isn't the shown one.
        let later = week_rows(2026, Weekday::Sun, 95, 1, (2026, 10), today, None, None);
        assert!(later[0].iter().all(|c| !c.in_month));
    }
}
