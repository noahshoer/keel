//! How a list page draws its tasks: its groups (date groups, sections, comma
//! groups or an arrangement's headings), their cards, and the numbers their
//! headings show. The page (`MainPane`) draws [`page_cards`]; the drawer's
//! numbers ([`crate::views::sidebar_counts`]) count the same groups.

use std::collections::HashMap;

use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::arrange::{arrange, ArrangeNames, Arrangement, SubHeading};
use crate::filter::FilterGroup;
use crate::ids::Id;
use crate::model::{Section, Task};
use crate::views::{
    card_shapes, date_groups, due_date_of, progress, Card, CardMode, CardRow, DateGroupMode, Shaped,
};

/// What kind of list a page is.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum PageKind {
    /// Today.
    Today,
    /// Upcoming.
    Upcoming,
    /// A project's page; the Inbox is one too.
    Project {
        /// The project's id.
        id: Id,
    },
    /// A label's page.
    Label,
    /// A saved filter's page.
    Filter,
}

/// Whether a page can show its completed tasks under its open ones (View
/// options → Show completed). Upcoming and saved filters have no completed
/// list, as in Todoist.
pub fn has_completed_list(kind: &PageKind) -> bool {
    !matches!(kind, PageKind::Upcoming | PageKind::Filter)
}

/// How a page draws its cards. With sub-tasks shown, every match sits under
/// its top-level parent. Otherwise a project page shows its top-level tasks,
/// unless it's filtered, when a matched sub-task is drawn under its parent as
/// the other pages draw it (a parent in the same project: see `draw`).
pub fn page_mode(kind: &PageKind, filtered: bool, show_subtasks: bool) -> CardMode {
    match kind {
        _ if show_subtasks => CardMode::Grouped,
        PageKind::Project { .. } if !filtered => CardMode::TopLevel,
        _ => CardMode::Heads,
    }
}

/// What a page is drawn from.
#[derive(Clone, Debug, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct PageInput {
    /// What kind of page.
    pub kind: PageKind,
    /// The page's tasks, as its view lists them.
    pub tasks: Vec<Task>,
    /// A filter page's comma groups (empty on other pages).
    pub filter_groups: Vec<FilterGroup>,
    /// The page's arrangement: what's saved, or a filter being typed over it.
    pub arrangement: Option<Arrangement>,
    /// Whether sub-tasks are listed under their parents.
    pub show_subtasks: bool,
}

/// What a group of a page draws above its cards.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum PageHeading {
    /// Nothing: a project's unsectioned tasks, or a label page's list.
    Plain,
    /// One of Today's or Upcoming's date groups (Today's own day has no
    /// title unless something is overdue).
    Day {
        /// The group's title; `None` for Today's own day when nothing is overdue.
        title: Option<String>,
        /// The grey text after the title.
        muted: String,
    },
    /// A project section.
    Section {
        /// The section's id.
        id: Id,
    },
    /// A filter page's comma group, titled when the filter has several.
    Query {
        /// The group's query text.
        query: String,
        /// Whether the title line shows.
        titled: bool,
    },
    /// One of the arrangement's groups (see `ArrangedGroup`).
    Arranged {
        /// The group's title, if it has one.
        title: Option<String>,
        /// Whether it begins a new title line.
        starts_title: bool,
        /// The innermost heading, when there are two or more levels.
        sub: Option<SubHeading>,
    },
}

/// One group of a page.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct PageGroup {
    /// Unique on the page.
    pub key: String,
    /// What is drawn above the cards.
    pub heading: PageHeading,
    /// The cards.
    pub cards: Vec<Card>,
    /// The number its heading shows: a section's cards, a title line's cards
    /// across the groups under it, a comma group's tasks; otherwise its cards.
    /// With sub-tasks shown it counts what `drawn` counts, as the drawer does.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub count: usize,
}

/// A page as it's drawn.
#[derive(Clone, PartialEq, Debug, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct PageCards {
    /// How its cards are grouped.
    pub mode: CardMode,
    /// Its groups, in order.
    pub groups: Vec<PageGroup>,
    /// Why the arrangement's filter doesn't read (the page shows every task).
    pub filter_problem: Option<String>,
    /// A filter that reads matched nothing: the page says so instead.
    pub nothing_matches: bool,
    /// The cards the page's matches make, as one list (the filter sheet's
    /// "x of y").
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub shown: usize,
    /// The same without the filter.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub total: usize,
}

/// Draws a page (see [`PageCards`]).
pub fn page_cards(
    input: PageInput,
    all: &[Task],
    names: &ArrangeNames,
    today: NaiveDate,
) -> PageCards {
    let row = |task: Task| {
        let progress = progress(&task.id, all, today);
        CardRow { task, progress }
    };
    let page = draw(input, all, names, today, &row);
    PageCards {
        mode: page.mode,
        groups: page
            .groups
            .into_iter()
            .map(|g| PageGroup {
                key: g.key,
                heading: g.heading,
                cards: g.cards.into_iter().map(Card::from).collect(),
                count: g.count,
            })
            .collect(),
        filter_problem: page.filter_problem,
        nothing_matches: page.nothing_matches,
        shown: page.shown,
        total: page.total,
    }
}

/// [`PageGroup`] with rows of any kind.
pub(crate) struct Drawn<R> {
    pub key: String,
    pub heading: PageHeading,
    pub cards: Vec<Shaped<R>>,
    pub count: usize,
}

/// [`PageCards`] with rows of any kind: the drawer counts a page's cards
/// without working out each row's progress.
pub(crate) struct DrawnPage<R> {
    pub mode: CardMode,
    pub groups: Vec<Drawn<R>>,
    pub filter_problem: Option<String>,
    pub nothing_matches: bool,
    pub shown: usize,
    pub total: usize,
}

/// A group before its cards are made.
struct Raw {
    key: String,
    heading: PageHeading,
    tasks: Vec<Task>,
}

/// Each task once, in first-seen order (a filter page lists a task once per
/// comma group it matches).
fn distinct(tasks: impl IntoIterator<Item = Task>) -> Vec<Task> {
    let mut seen = std::collections::HashSet::new();
    tasks
        .into_iter()
        .filter(|t| seen.insert(t.id.clone()))
        .collect()
}

pub(crate) fn draw<R>(
    input: PageInput,
    all: &[Task],
    names: &ArrangeNames,
    today: NaiveDate,
    row: &impl Fn(Task) -> R,
) -> DrawnPage<R> {
    let arrangement = input.arrangement.as_ref().filter(|a| !a.is_default());
    let filtered = arrangement.is_some_and(|a| a.flags().filtered);
    let mode = page_mode(&input.kind, filtered, input.show_subtasks);
    let unfiltered = page_mode(&input.kind, false, input.show_subtasks);
    // A project's page keeps each card inside the project (views::card_shapes).
    let within = matches!(input.kind, PageKind::Project { .. });
    let count_cards = |tasks: Vec<Task>, mode: CardMode| {
        card_shapes(tasks, all, mode, within, today, |_| ()).len()
    };
    let total = count_cards(distinct(input.tasks.iter().cloned()), unfiltered);

    let (raw, filter_problem, kept) = match arrangement {
        None => (own_groups(&input, names.sections, today), None, None),
        Some(a) => {
            let arranged = arrange(input.tasks.clone(), a, names, today);
            let kept: Vec<Task> = arranged
                .groups
                .iter()
                .flat_map(|g| g.tasks.clone())
                .collect();
            let raw = if a.groups.is_empty() {
                // Without headings the page keeps its own groups, holding what
                // the filter kept in the arrangement's order. A date or comma
                // group left empty goes; sections and the unsectioned list stay.
                let at: HashMap<&Id, usize> =
                    kept.iter().enumerate().map(|(i, t)| (&t.id, i)).collect();
                own_groups(&input, names.sections, today)
                    .into_iter()
                    .filter_map(|mut g| {
                        g.tasks.retain(|t| at.contains_key(&t.id));
                        g.tasks.sort_by_key(|t| at[&t.id]);
                        let stays =
                            matches!(g.heading, PageHeading::Plain | PageHeading::Section { .. });
                        (stays || !g.tasks.is_empty()).then_some(g)
                    })
                    .collect()
            } else {
                arranged
                    .groups
                    .into_iter()
                    .map(|g| Raw {
                        key: g.key,
                        heading: PageHeading::Arranged {
                            title: g.title,
                            starts_title: g.starts_title,
                            sub: g.sub,
                        },
                        tasks: g.tasks,
                    })
                    .collect()
            };
            (raw, arranged.filter_problem, Some(kept))
        }
    };

    let mut groups: Vec<Drawn<R>> = raw
        .into_iter()
        .map(|g| {
            let shown_tasks = g.tasks.len();
            let cards = card_shapes(g.tasks, all, mode, within, today, row);
            let count = match g.heading {
                PageHeading::Query { .. } => shown_tasks,
                _ => drawn(&cards, mode),
            };
            Drawn {
                key: g.key,
                heading: g.heading,
                cards,
                count,
            }
        })
        .collect();
    // A title line counts the cards in every group under it.
    let mut line = 0;
    for i in 0..groups.len() {
        if let PageHeading::Arranged {
            starts_title: true, ..
        } = groups[i].heading
        {
            line = i;
        } else if matches!(groups[i].heading, PageHeading::Arranged { .. }) && i != line {
            let n = drawn(&groups[i].cards, mode);
            groups[line].count += n;
        }
    }

    let shown = kept.map_or(total, |kept| count_cards(distinct(kept), mode));
    DrawnPage {
        mode,
        nothing_matches: filtered && filter_problem.is_none() && shown == 0,
        groups,
        filter_problem,
        shown,
        total,
    }
}

/// A date group's key: what it is, not where it is, so it stays the same group
/// when one above it goes.
fn day_key(mode: DateGroupMode, tasks: &[Task], today: NaiveDate) -> String {
    match tasks.first().and_then(due_date_of) {
        Some(d) if d < today => "overdue".into(),
        Some(d) if mode == DateGroupMode::Upcoming => d.to_string(),
        _ => "today".into(),
    }
}

/// A page's own groups: Today's or Upcoming's date groups; a project's
/// unsectioned tasks, then each of its sections; a label page's one list; a
/// filter page's comma groups.
fn own_groups(input: &PageInput, sections: &[Section], today: NaiveDate) -> Vec<Raw> {
    let plain = |tasks: Vec<Task>| Raw {
        key: "unsectioned".into(),
        heading: PageHeading::Plain,
        tasks,
    };
    let days = |mode: DateGroupMode| {
        date_groups(mode, input.tasks.clone(), today)
            .into_iter()
            .map(|g| Raw {
                key: day_key(mode, &g.tasks, today),
                heading: PageHeading::Day {
                    title: g.title,
                    muted: g.muted,
                },
                tasks: g.tasks,
            })
            .collect()
    };
    match &input.kind {
        PageKind::Today => days(DateGroupMode::Today),
        PageKind::Upcoming => days(DateGroupMode::Upcoming),
        PageKind::Label => vec![plain(input.tasks.clone())],
        PageKind::Filter => {
            let titled = input.filter_groups.len() > 1;
            input
                .filter_groups
                .iter()
                .enumerate()
                .map(|(i, g)| Raw {
                    key: format!("fg-{i}"),
                    heading: PageHeading::Query {
                        query: g.query.clone(),
                        titled,
                    },
                    tasks: g.tasks.clone(),
                })
                .collect()
        }
        PageKind::Project { id } => {
            let own: Vec<&Section> = sections.iter().filter(|s| &s.project_id == id).collect();
            let in_section = |t: &Task, s: &Section| t.section_id.as_ref() == Some(&s.id);
            let mut out = vec![plain(
                input
                    .tasks
                    .iter()
                    .filter(|t| !own.iter().any(|s| in_section(t, s)))
                    .cloned()
                    .collect(),
            )];
            out.extend(own.iter().map(|s| {
                let tasks: Vec<Task> = input
                    .tasks
                    .iter()
                    .filter(|t| in_section(t, s))
                    .cloned()
                    .collect();
                Raw {
                    key: s.id.as_str().to_string(),
                    heading: PageHeading::Section { id: s.id.clone() },
                    tasks,
                }
            }));
            out
        }
    }
}

/// How many entries one group's cards add to the drawer's number: one per
/// card while sub-tasks are hidden (a grey context head too, since it's
/// drawn); with them shown, every listed task that matched, not a context head.
pub(crate) fn drawn<R>(cards: &[Shaped<R>], mode: CardMode) -> usize {
    match mode {
        CardMode::Grouped => cards
            .iter()
            .map(|c| usize::from(c.head_matches) + c.rows.len())
            .sum(),
        CardMode::TopLevel | CardMode::Heads => cards.len(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arrange::SortField;
    use crate::model::{Due, Label, Priority, Project};

    const TODAY: &str = "2026-11-20";

    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 11, 20).unwrap()
    }

    fn task(name: &str, project: &str, parent: Option<&str>, due: Option<&str>) -> Task {
        let mut t = Task::new(name, Id::from(project));
        t.id = Id::from(name);
        t.parent_id = parent.map(Id::from);
        t.due = due.map(|d| Due::new(d, d));
        t
    }

    fn input(kind: PageKind, tasks: &[Task]) -> PageInput {
        PageInput {
            kind,
            tasks: tasks.to_vec(),
            filter_groups: Vec::new(),
            arrangement: None,
            show_subtasks: false,
        }
    }

    fn arranged(
        filter: &str,
        groups: Vec<SortField>,
        order: Vec<crate::arrange::OrderLevel>,
    ) -> Option<Arrangement> {
        Some(Arrangement {
            filter: filter.into(),
            groups,
            order,
        })
    }

    /// A list animates what comes and goes by these keys, so a day keeps its own
    /// when the group above it empties (completing the last overdue task).
    #[test]
    fn a_days_group_keeps_its_key_when_the_group_above_goes() {
        let late = task("late", "a", None, Some("2026-11-18"));
        let now = task("now", "a", None, Some(TODAY));
        let next = task("next", "a", None, Some("2026-11-21"));
        let keys = |kind: PageKind, tasks: &[Task]| -> Vec<String> {
            let page = Names::new().draw(input(kind, tasks), tasks);
            page.groups.into_iter().map(|g| g.key).collect()
        };
        let all = [late, now, next];
        assert_eq!(
            keys(PageKind::Upcoming, &all),
            ["overdue", "2026-11-20", "2026-11-21"]
        );
        assert_eq!(
            keys(PageKind::Upcoming, &all[1..]),
            ["2026-11-20", "2026-11-21"]
        );
        assert_eq!(keys(PageKind::Upcoming, &all[2..]), ["2026-11-21"]);
        assert_eq!(keys(PageKind::Today, &all[..2]), ["overdue", "today"]);
        assert_eq!(keys(PageKind::Today, &all[1..2]), ["today"]);
    }

    struct Names {
        projects: Vec<Project>,
        sections: Vec<Section>,
        labels: Vec<Label>,
    }

    impl Names {
        fn new() -> Names {
            let mut a = Project::new("Alpha");
            a.id = Id::from("a");
            Names {
                projects: vec![a],
                sections: Vec::new(),
                labels: Vec::new(),
            }
        }
        fn draw(&self, input: PageInput, all: &[Task]) -> PageCards {
            let names = ArrangeNames {
                projects: &self.projects,
                sections: &self.sections,
                labels: &self.labels,
            };
            page_cards(input, all, &names, today())
        }
    }

    fn heads(page: &PageCards) -> Vec<Vec<String>> {
        page.groups
            .iter()
            .map(|g| {
                g.cards
                    .iter()
                    .map(|c| c.head.task.content.clone())
                    .collect()
            })
            .collect()
    }

    fn project() -> PageKind {
        PageKind::Project { id: Id::from("a") }
    }

    #[test]
    fn the_mode_follows_the_page_its_filter_and_the_setting() {
        let p = project();
        assert_eq!(page_mode(&p, false, false), CardMode::TopLevel);
        assert_eq!(page_mode(&p, true, false), CardMode::Heads);
        assert_eq!(page_mode(&p, false, true), CardMode::Grouped);
        for kind in [
            PageKind::Today,
            PageKind::Upcoming,
            PageKind::Label,
            PageKind::Filter,
        ] {
            assert_eq!(page_mode(&kind, false, false), CardMode::Heads);
            assert_eq!(page_mode(&kind, true, true), CardMode::Grouped);
        }
    }

    #[test]
    fn upcoming_and_saved_filters_have_no_completed_list() {
        assert!(has_completed_list(&PageKind::Today));
        assert!(has_completed_list(&project()));
        assert!(has_completed_list(&PageKind::Label));
        assert!(!has_completed_list(&PageKind::Upcoming));
        assert!(!has_completed_list(&PageKind::Filter));
    }

    #[test]
    fn today_draws_overdue_then_today() {
        let all = [
            task("old", "a", None, Some("2026-11-18")),
            task("now", "a", None, Some(TODAY)),
        ];
        let page = Names::new().draw(input(PageKind::Today, &all), &all);
        let titles: Vec<_> = page
            .groups
            .iter()
            .map(|g| match &g.heading {
                PageHeading::Day { title, .. } => title.clone(),
                other => panic!("{other:?}"),
            })
            .collect();
        assert_eq!(
            titles,
            [Some("Overdue".to_string()), Some("Today".to_string())]
        );
        assert_eq!(heads(&page), [vec!["old"], vec!["now"]]);
        assert_eq!(
            (page.shown, page.total, page.nothing_matches),
            (2, 2, false)
        );
    }

    #[test]
    fn a_project_draws_unsectioned_then_each_section_even_empty() {
        let mut names = Names::new();
        for (id, order) in [("s1", 1), ("s2", 2)] {
            let mut s = Section::new(Id::from("a"), id, order);
            s.id = Id::from(id);
            names.sections.push(s);
        }
        let loose = task("loose", "a", None, None);
        let mut inside = task("inside", "a", None, None);
        inside.section_id = Some(Id::from("s1"));
        let all = [loose, inside];
        let page = names.draw(input(project(), &all), &all);
        assert_eq!(page.mode, CardMode::TopLevel);
        assert_eq!(heads(&page), [vec!["loose"], vec!["inside"], vec![]]);
        assert_eq!(
            page.groups[1].heading,
            PageHeading::Section { id: Id::from("s1") }
        );
        assert_eq!(page.groups[1].count, 1);
        assert_eq!(page.groups[2].count, 0);
    }

    #[test]
    fn a_sub_task_moved_alone_heads_its_own_card_on_its_project_page() {
        // "balloons" was moved alone from project h to a; its parent stays in h.
        let party = task("party", "h", None, None);
        let balloons = task("balloons", "a", Some("party"), None);
        let books = task("books", "a", None, None);
        let all = [party, balloons.clone(), books.clone()];
        let page_tasks = [balloons, books];
        let names = Names::new();
        for (filter, show_subtasks, mode) in [
            ("o", false, CardMode::Heads),
            ("", true, CardMode::Grouped),
            ("o", true, CardMode::Grouped),
        ] {
            let mut i = input(project(), &page_tasks);
            i.show_subtasks = show_subtasks;
            if !filter.is_empty() {
                i.arrangement = arranged(filter, vec![], vec![]);
            }
            let page = names.draw(i, &all);
            assert_eq!(page.mode, mode, "{filter:?} {show_subtasks}");
            assert_eq!(
                heads(&page),
                [vec!["balloons", "books"]],
                "{filter:?} {show_subtasks}"
            );
            assert!(
                page.groups[0].cards.iter().all(|c| c.head_matches),
                "no context head from another project: {filter:?} {show_subtasks}"
            );
        }
    }

    #[test]
    fn a_parent_from_another_project_still_heads_a_card_outside_project_pages() {
        let party = task("party", "h", None, None);
        let balloons = task("balloons", "a", Some("party"), Some(&today().to_string()));
        let all = [party, balloons.clone()];
        let page = Names::new().draw(input(PageKind::Today, &[balloons]), &all);
        assert_eq!(heads(&page).concat(), ["party"]);
        assert!(!page
            .groups
            .iter()
            .flat_map(|g| &g.cards)
            .any(|c| c.head_matches));
    }

    #[test]
    fn a_filter_keeps_sections() {
        let mut names = Names::new();
        let mut s = Section::new(Id::from("a"), "s1", 1);
        s.id = Id::from("s1");
        names.sections.push(s);
        let mut urgent = task("urgent", "a", None, None);
        urgent.priority = Priority::P1;
        let mut calm = task("calm", "a", None, None);
        calm.section_id = Some(Id::from("s1"));
        let all = [urgent, calm];
        let mut i = input(project(), &all);
        i.arrangement = arranged("p1", vec![], vec![]);
        let page = names.draw(i, &all);
        assert_eq!(page.mode, CardMode::Heads);
        assert_eq!(heads(&page), [vec!["urgent"], vec![]]);
        assert_eq!(
            page.groups[1].heading,
            PageHeading::Section { id: Id::from("s1") }
        );
        assert_eq!((page.shown, page.total), (1, 2));
    }

    #[test]
    fn a_filter_drops_a_day_it_empties_and_orders_inside_a_day() {
        let mut low = task("low", "a", None, Some(TODAY));
        low.priority = Priority::P3;
        let mut high = task("high", "a", None, Some(TODAY));
        high.priority = Priority::P1;
        let old = task("old", "a", None, Some("2026-11-18"));
        let all = [old, low, high];
        let mut i = input(PageKind::Today, &all);
        i.arrangement = arranged(
            "p1 | p3",
            vec![],
            vec![crate::arrange::OrderLevel {
                field: SortField::Priority,
                reversed: false,
            }],
        );
        let page = Names::new().draw(i, &all);
        assert_eq!(heads(&page), [vec!["high", "low"]]);
    }

    #[test]
    fn a_filter_matching_nothing_says_so_and_a_broken_one_shows_everything() {
        let all = [task("calm", "a", None, Some(TODAY))];
        let mut i = input(PageKind::Today, &all);
        i.arrangement = arranged("p1", vec![], vec![]);
        let page = Names::new().draw(i, &all);
        assert!(page.nothing_matches);
        assert_eq!(page.shown, 0);
        let mut i = input(PageKind::Today, &all);
        i.arrangement = arranged("p1 &", vec![], vec![]);
        let page = Names::new().draw(i, &all);
        assert!(page.filter_problem.is_some());
        assert!(!page.nothing_matches);
        assert_eq!(heads(&page), [vec!["calm"]]);
    }

    #[test]
    fn headings_replace_the_pages_groups_and_title_lines_count_their_run() {
        let mut names = Names::new();
        names.labels = vec![Label::new("home"), Label::new("errand")];
        let mut both = task("both", "a", None, None);
        both.labels = vec!["home".into(), "errand".into()];
        let mut one = task("one", "a", None, None);
        one.labels = vec!["home".into()];
        let all = [both, one];
        let mut i = input(project(), &all);
        i.arrangement = arranged("", vec![SortField::Project, SortField::Label], vec![]);
        let page = names.draw(i, &all);
        assert!(page
            .groups
            .iter()
            .all(|g| matches!(g.heading, PageHeading::Arranged { .. })));
        let cards: usize = page.groups.iter().map(|g| g.cards.len()).sum();
        assert_eq!(cards, 3);
        assert_eq!(
            page.groups[0].count, 3,
            "the Alpha line counts both label groups"
        );
        assert_eq!(page.shown, 2, "each task once");
    }

    #[test]
    fn a_filter_page_titles_its_comma_groups_when_there_are_several() {
        let a = task("a1", "a", None, None);
        let b = task("b1", "a", None, None);
        let all = [a.clone(), b.clone()];
        let mut i = input(PageKind::Filter, &[a.clone(), b.clone(), a.clone()]);
        i.filter_groups = vec![
            FilterGroup {
                query: "#Alpha".into(),
                tasks: vec![a.clone(), b.clone()],
            },
            FilterGroup {
                query: "today".into(),
                tasks: vec![a],
            },
        ];
        let page = Names::new().draw(i, &all);
        assert_eq!(
            page.groups[0].heading,
            PageHeading::Query {
                query: "#Alpha".into(),
                titled: true
            }
        );
        assert_eq!((page.groups[0].count, page.groups[1].count), (2, 1));
        assert_eq!(page.total, 2, "a task in two groups is one card");
    }

    #[test]
    fn a_sections_count_follows_the_sub_tasks_setting_like_the_pages() {
        let mut names = Names::new();
        let mut s = Section::new(Id::from("a"), "s1", 1);
        s.id = Id::from("s1");
        names.sections.push(s);
        let mut par = task("par", "a", None, None);
        par.section_id = Some(Id::from("s1"));
        let mut one = task("one", "a", Some("par"), None);
        one.section_id = Some(Id::from("s1"));
        let mut two = task("two", "a", Some("par"), None);
        two.section_id = Some(Id::from("s1"));
        let all = [par, one, two];
        let mut on = input(project(), &all);
        on.show_subtasks = true;
        let page = names.draw(on, &all);
        assert_eq!(page.mode, CardMode::Grouped);
        assert_eq!(page.groups[1].count, 3);
        assert_eq!(page.groups[1].count, drawn_count(&page));
        assert_eq!(page.total, 1);
        let off = names.draw(input(project(), &all), &all);
        assert_eq!(off.groups[1].count, 1);
    }

    #[test]
    fn with_sub_tasks_shown_rows_sit_under_their_parent() {
        let all = [
            task("par", "a", None, Some(TODAY)),
            task("sub", "a", Some("par"), Some(TODAY)),
        ];
        let mut i = input(PageKind::Today, &all);
        i.show_subtasks = true;
        let page = Names::new().draw(i, &all);
        assert_eq!(page.mode, CardMode::Grouped);
        assert_eq!(page.groups[0].cards[0].rows.len(), 1);
        assert_eq!(drawn_count(&page), 2);
    }

    fn drawn_count(page: &PageCards) -> usize {
        page.groups
            .iter()
            .map(|g| match page.mode {
                CardMode::Grouped => g
                    .cards
                    .iter()
                    .map(|c| usize::from(c.head_matches) + c.rows.len())
                    .sum(),
                _ => g.cards.len(),
            })
            .sum()
    }
}
