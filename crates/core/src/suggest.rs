//! The projects or labels offered while a `#…` or `@…` is typed in a title:
//! which names match at the caret, and the title each one would leave.

use chrono::NaiveDate;
use serde::Serialize;

use crate::editor::{byte_at_utf16, parse_title, EditorValues};
use crate::lists::label_name_problem;
use crate::model::{Label, Project, Section};
use crate::phrases::{is_name, same_name};
use crate::quickadd::SpanKind;

/// The list to show for the word at the caret.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Suggestions {
    /// [`SpanKind::Project`] or [`SpanKind::Label`].
    pub kind: SpanKind,
    /// Where the `#` or `@` is (UTF-16 units): which word this list is for.
    pub at: usize,
    /// Whether the first row starts out chosen. Not when what's typed already
    /// is a name, so Enter still saves.
    pub preselect: bool,
    /// The matching names, best first.
    pub items: Vec<Suggestion>,
}

/// One name offered.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Suggestion {
    /// The project's or label's name.
    pub name: String,
    /// Its color, by name.
    pub color: String,
    /// Whether it's the Inbox.
    pub inbox: bool,
    /// The title once this one is picked.
    pub title: String,
    /// Where the caret goes in that title (UTF-16 units).
    pub caret: usize,
}

/// What to offer with the caret at `caret` (UTF-16 units) in the title;
/// `None` for no list.
pub fn suggest(
    v: &EditorValues,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
    today: NaiveDate,
    caret: usize,
) -> Option<Suggestions> {
    let text = v.content.as_str();
    let caret = byte_at_utf16(text, caret);
    let before = &text[..caret];
    let (at, sigil) = before.char_indices().rev().find(|&(i, c)| {
        matches!(c, '#' | '@')
            && before[..i]
                .chars()
                .next_back()
                .is_none_or(char::is_whitespace)
    })?;
    // "##Work" counts as "#Work".
    let doubled = sigil == '#' && before[at + 1..].starts_with('#');
    let name_from = at + if doubled { 2 } else { 1 };
    let query = &before[name_from..];
    if query.starts_with(char::is_whitespace) || v.plain.iter().any(|&(a, b)| a < caret && b > at) {
        return None;
    }

    let (kind, names): (SpanKind, Vec<(&str, &str, bool)>) = if sigil == '#' {
        // The first project in a title wins, so a later `#` can't set one.
        let taken = parse_title(v, projects, sections, today)
            .spans
            .iter()
            .any(|s| s.kind == SpanKind::Project && s.start < at);
        if taken {
            return None;
        }
        let live = projects.iter().filter(|p| !p.is_deleted && !p.is_archived);
        let names = live.map(|p| (p.name.as_str(), p.color.as_str(), p.is_inbox));
        (SpanKind::Project, names.collect())
    } else {
        // A label is one word with a letter; others can't be typed.
        if query.contains(char::is_whitespace) {
            return None;
        }
        let live = labels
            .iter()
            .filter(|l| !l.is_deleted && is_name(&l.name) && label_name_problem(&l.name).is_none());
        let names = live.map(|l| (l.name.as_str(), l.color.as_str(), false));
        (SpanKind::Label, names.collect())
    };

    let wanted = query.to_lowercase();
    let mut found: Vec<(u8, (&str, &str, bool))> = names
        .iter()
        .filter_map(|&n| rank(&n.0.to_lowercase(), &wanted).map(|r| (r, n)))
        .collect();
    // Stable: names that rank the same keep their list order.
    found.sort_by_key(|&(r, _)| r);
    match found.as_slice() {
        [] => return None,
        [(_, only)] if same_name(only.0, query) => return None,
        _ => {}
    }

    Some(Suggestions {
        kind,
        at: utf16_len(&text[..at]),
        preselect: !names.iter().any(|n| same_name(n.0, query.trim_end())),
        items: found
            .into_iter()
            .map(|(_, (name, color, inbox))| {
                let (title, caret) = picked(text, name_from, caret, name);
                Suggestion {
                    name: name.to_string(),
                    color: color.to_string(),
                    inbox,
                    title,
                    caret,
                }
            })
            .collect(),
    })
}

/// How well a name answers what's been typed after the sigil, both lowercase:
/// lower sorts first, `None` leaves the name out.
fn rank(name: &str, query: &str) -> Option<u8> {
    if name == query {
        Some(0)
    } else if name.starts_with(query) {
        Some(1)
    } else {
        // The start of a later word; mid-word hits would surprise.
        name.match_indices(' ')
            .any(|(i, _)| name[i + 1..].starts_with(query))
            .then_some(2)
    }
}

/// `text` with the word at `name_from..caret` replaced by `name`, and where
/// the caret goes: after the space that follows it, or before punctuation.
fn picked(text: &str, name_from: usize, caret: usize, name: &str) -> (String, usize) {
    let rest = &text[caret..];
    let word = &rest[..rest.find(char::is_whitespace).unwrap_or(rest.len())];
    let mut end = caret + word.trim_end_matches([',', '.', ';', '!', '?']).len();
    // A name of several words may already be typed past this one.
    let typed = text[name_from..].get(..name.len());
    if typed.is_some_and(|t| same_name(t, name)) {
        end = end.max(name_from + name.len());
    }
    let tail = &text[end..];
    let mut title = format!("{}{name}", &text[..name_from]);
    let mut caret = utf16_len(&title);
    if !tail.starts_with([',', '.', ';', '!', '?']) {
        if !tail.starts_with(char::is_whitespace) {
            title.push(' ');
        }
        caret += 1;
    }
    title.push_str(tail);
    (title, caret)
}

fn utf16_len(s: &str) -> usize {
    s.encode_utf16().count()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn today() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
    }

    fn labels() -> Vec<Label> {
        ["email", "errand", "home", "waiting on"]
            .map(Label::new)
            .to_vec()
    }

    fn projects() -> Vec<Project> {
        ["Home Repairs", "Work", "Workshop"]
            .map(Project::new)
            .to_vec()
    }

    /// `title` with the caret at its `|`.
    fn at(title: &str) -> Option<Suggestions> {
        let bar = title.find('|').unwrap();
        let v = EditorValues {
            content: title.replace('|', ""),
            ..EditorValues::blank("P".into(), None, String::new(), vec![])
        };
        let caret = utf16_len(&title[..bar]);
        suggest(&v, &projects(), &[], &labels(), today(), caret)
    }

    fn names(title: &str) -> Vec<String> {
        at(title).map_or(vec![], |s| s.items.into_iter().map(|i| i.name).collect())
    }

    /// The title and caret (as `|`) after picking the first row.
    fn pick(title: &str) -> String {
        let first = at(title).unwrap().items.remove(0);
        let mut units: Vec<u16> = first.title.encode_utf16().collect();
        units.insert(first.caret, u16::from(b'|'));
        String::from_utf16(&units).unwrap()
    }

    #[test]
    fn a_bare_sigil_lists_every_name_that_can_be_typed() {
        assert_eq!(names("call @|"), ["email", "errand", "home"]);
        assert_eq!(names("#|"), ["Home Repairs", "Work", "Workshop"]);
    }

    #[test]
    fn typing_narrows_the_list_in_any_case() {
        assert_eq!(names("call @Em|"), ["email"]);
        assert_eq!(names("call @zzz|"), Vec::<String>::new());
    }

    #[test]
    fn a_project_name_matches_across_a_space() {
        assert_eq!(names("paint #home re|"), ["Home Repairs"]);
        assert_eq!(pick("paint #home re| now"), "paint #Home Repairs |now");
    }

    #[test]
    fn a_sole_exact_match_needs_no_list() {
        assert_eq!(at("call @home|"), None);
        assert_eq!(at("#workshop|"), None);
    }

    #[test]
    fn picking_replaces_the_whole_word_and_keeps_the_rest() {
        assert_eq!(pick("buy @e|xx stamps p1"), "buy @email |stamps p1");
        assert_eq!(pick("buy @er|"), "buy @errand |");
        assert_eq!(pick("buy @er|, now"), "buy @errand|, now");
        assert_eq!(pick("##wo|"), "##Work |");
    }

    #[test]
    fn offsets_are_utf16() {
        let s = at("é 🎉 @er|").unwrap();
        assert_eq!(s.at, 5);
        assert_eq!(pick("é 🎉 @er|"), "é 🎉 @errand |");
    }

    #[test]
    fn there_is_no_list_where_a_name_would_not_apply() {
        assert_eq!(at("mail a@e|"), None, "mid-word");
        assert_eq!(at("#Work then #Ho|"), None, "the first project wins");
        assert_eq!(at("issue #2|"), None);
        assert_eq!(at("@ e|"), None);
        let v = EditorValues {
            content: "@er".into(),
            plain: vec![(0, 3)],
            ..EditorValues::blank("P".into(), None, String::new(), vec![])
        };
        assert_eq!(suggest(&v, &[], &[], &labels(), today(), 3), None);
    }

    #[test]
    fn enter_stays_with_the_title_when_what_is_typed_is_a_name() {
        assert!(at("@e|").unwrap().preselect);
        assert!(!at("#work|").unwrap().preselect);
    }

    #[test]
    fn a_later_word_matches_after_the_names_that_start_that_way() {
        assert!(rank("work", "wo") < rank("home work", "wo"));
        assert_eq!(names("#rep|"), ["Home Repairs"]);
        assert_eq!(rank("errand", "ran"), None, "not mid-word");
    }

    #[test]
    fn rank_puts_the_name_itself_before_longer_ones() {
        assert!(rank("work", "work") < rank("workshop", "work"));
        assert_eq!(rank("home", "xyz"), None);
    }
}
