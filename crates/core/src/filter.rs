//! Todoist-style filter queries: parse once, evaluate per task.
//!
//! Precedence (loosest first): `,` separates result groups, then `|`, then
//! `&`, then `!`; parentheses group. Terms are case-insensitive.
//!
//! Between operators is a piece. A piece that starts with a colon keyword
//! (`due before:`, `search:` …) is that one term. Otherwise it is read word
//! by word like quick add: keywords, priorities, `{deadline}`, names, repeat,
//! date and time phrases each make a term, the words left over make one text
//! term, and the piece is all of them ANDed. `"…"` is always text.

use std::collections::HashMap;
use std::fmt;

use chrono::{Duration, NaiveDate, NaiveTime};

use crate::arrange::ArrangeNames;
use crate::ids::Id;
use serde::Serialize;

use crate::editor::{title_segments, TitleSegment};
use crate::model::Filter;
use crate::model::{parse_ymd, Label, Priority, Project, Section, Task};
use crate::phrases::{
    closest, match_date, match_deadline, match_name, match_priority, match_repeat, match_time,
    repeat_matches, sigil_name, tokens, unknown_name, unread_every, RepeatSpec, Token as Word,
};
use crate::quickadd::{Span, SpanKind};
use crate::views::{due_date_of, due_time, occurs_after, occurs_in, occurs_on};

/// What a query is evaluated against besides the task itself.
#[derive(Clone, Debug)]
pub struct FilterContext {
    /// Today's date, which relative terms count from.
    pub today: NaiveDate,
    /// Project id → name.
    pub projects: HashMap<Id, String>,
    /// Section id → name.
    pub sections: HashMap<Id, String>,
}

/// One comma-separated part of a filter and the open tasks it matched.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FilterGroup {
    /// The group's own query text (e.g. "overdue | @home").
    pub query: String,
    /// The open tasks that matched.
    pub tasks: Vec<Task>,
}

/// The text of each comma-separated group, trimmed (labels for result lists).
pub fn group_texts(query: &str) -> Vec<String> {
    query.split(',').map(|s| s.trim().to_string()).collect()
}

/// The open tasks each comma group of `query` matches, by due date (undated
/// last) and then priority: a filter's page.
pub fn run(
    query: &str,
    mut open: Vec<Task>,
    names: &ArrangeNames,
    today: NaiveDate,
) -> Result<Vec<FilterGroup>, FilterError> {
    let groups = parse(query, today, &FilterNames::of(names))?;
    let ctx = FilterContext {
        today,
        projects: names
            .projects
            .iter()
            .map(|p| (p.id.clone(), p.name.clone()))
            .collect(),
        sections: names
            .sections
            .iter()
            .map(|s| (s.id.clone(), s.name.clone()))
            .collect(),
    };
    open.sort_by(|a, b| {
        let (da, db) = (due_date_of(a), due_date_of(b));
        // Dated before undated, earlier first.
        da.is_none()
            .cmp(&db.is_none())
            .then(da.cmp(&db))
            .then(b.priority.to_api().cmp(&a.priority.to_api()))
            .then(a.child_order.cmp(&b.child_order))
    });
    let texts = group_texts(query);
    Ok(groups
        .iter()
        .enumerate()
        .map(|(i, expr)| FilterGroup {
            query: texts.get(i).cloned().unwrap_or_default(),
            tasks: open
                .iter()
                .filter(|t| matches(expr, t, &ctx))
                .cloned()
                .collect(),
        })
        .collect())
}

/// The names that exist, so a multi-word name reads whole (`/Next Up`).
#[derive(Clone, Debug, Default)]
pub struct FilterNames {
    /// Project names.
    pub projects: Vec<String>,
    /// Section names.
    pub sections: Vec<String>,
    /// Label names.
    pub labels: Vec<String>,
}

impl FilterNames {
    /// The names of these projects, sections and labels.
    pub fn of(names: &ArrangeNames) -> FilterNames {
        FilterNames {
            projects: names.projects.iter().map(|p| p.name.clone()).collect(),
            sections: names.sections.iter().map(|s| s.name.clone()).collect(),
            labels: names.labels.iter().map(|l| l.name.clone()).collect(),
        }
    }
}

/// Why a query could not be read.
#[derive(Debug, Clone, PartialEq)]
pub struct FilterError {
    /// What is wrong, in words for the person.
    pub message: String,
    /// The byte range of the query the error is about, when known.
    pub at: Option<(usize, usize)>,
}

impl fmt::Display for FilterError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for FilterError {}

fn err<T>(msg: impl Into<String>) -> Result<T, FilterError> {
    Err(FilterError {
        message: msg.into(),
        at: None,
    })
}

/// A date relative to today, or a fixed date.
#[derive(Debug, Clone, PartialEq)]
pub enum DateRef {
    /// This many days from today; negative for the past.
    Offset(i64),
    /// A fixed date.
    On(NaiveDate),
}

impl DateRef {
    fn resolve(&self, today: NaiveDate) -> NaiveDate {
        match self {
            DateRef::Offset(n) => today + Duration::days(*n),
            DateRef::On(d) => *d,
        }
    }
}

/// One condition on a task. [`parse`] reads queries into terms and [`matches()`] checks a task against them.
#[derive(Debug, Clone, PartialEq)]
pub enum Term {
    /// Every task.
    All,
    /// Occurs today, a repeating task included.
    Today,
    /// Occurs tomorrow, a repeating task included.
    Tomorrow,
    /// Its next date is before today.
    Overdue,
    /// Has no due date.
    NoDate,
    /// Has no deadline.
    NoDeadline,
    /// Repeats.
    Recurring,
    /// Has no labels.
    NoLabels,
    /// Is a sub-task.
    Subtask,
    /// Has this priority.
    Priority(Priority),
    /// Lower-cased names.
    Project(String),
    /// In the section with this name.
    Section(String),
    /// Carries the label with this name.
    Label(String),
    /// `search: …`.
    Search(String),
    /// Its next date is before this date.
    DueBefore(DateRef),
    /// Occurs after this date.
    DueAfter(DateRef),
    /// Occurs on this date.
    DueOn(DateRef),
    /// Its deadline is before this date.
    DeadlineBefore(DateRef),
    /// Its deadline is after this date.
    DeadlineAfter(DateRef),
    /// Its deadline is on this date.
    DeadlineOn(DateRef),
    /// today ≤ due < today + n.
    NextDays(i64),
    /// Plain or quoted words: the task contains them all (like search).
    Text(String),
    /// A repeat phrase: the task's rule has that kind and interval.
    Repeat(RepeatSpec),
    /// A date with a time ("tomorrow at 5pm"; a time alone is today).
    DueAt(NaiveDate, NaiveTime),
    /// Keeps a streak.
    Streak,
}

/// A parsed query: terms joined by `&`, `|` and `!`.
#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    /// Both sides match.
    And(Box<Expr>, Box<Expr>),
    /// Either side matches.
    Or(Box<Expr>, Box<Expr>),
    /// The inner expression doesn't match.
    Not(Box<Expr>),
    /// A single term.
    Term(Term),
}

/// A stretch of a piece: plain words, or a quote's inside.
#[derive(Debug, Clone, PartialEq)]
struct Part {
    start: usize,
    end: usize,
    quoted: bool,
}

/// The text between operators: its parts and byte range (quotes included).
#[derive(Debug, Clone, PartialEq)]
struct Piece {
    start: usize,
    end: usize,
    parts: Vec<Part>,
}

#[derive(Debug, Clone, PartialEq)]
enum Token {
    And,
    Or,
    Not,
    Open,
    Close,
    Comma,
    Piece(Piece),
}

fn closing_quote(c: char) -> bool {
    matches!(c, '"' | '\u{201D}')
}

fn tokenize(query: &str) -> Vec<Token> {
    let mut out = Vec::new();
    let mut piece: Option<Piece> = None;
    let mut plain: Option<usize> = None;
    fn add(piece: &mut Option<Piece>, part: Part, end: usize) {
        let p = piece.get_or_insert(Piece {
            start: part.start,
            end,
            parts: Vec::new(),
        });
        p.end = end;
        p.parts.push(part);
    }
    // Ends the plain run at `upto`, adding its trimmed text as a part.
    let flush_plain = |piece: &mut Option<Piece>, plain: &mut Option<usize>, upto: usize| {
        if let Some(s) = plain.take() {
            let text = &query[s..upto];
            let lead = text.len() - text.trim_start().len();
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                let (a, b) = (s + lead, s + lead + trimmed.len());
                add(
                    piece,
                    Part {
                        start: a,
                        end: b,
                        quoted: false,
                    },
                    b,
                );
            }
        }
    };
    let mut i = 0;
    while let Some(c) = query[i..].chars().next() {
        let next = i + c.len_utf8();
        let op = match c {
            '&' => Some(Token::And),
            '|' => Some(Token::Or),
            '!' => Some(Token::Not),
            '(' => Some(Token::Open),
            ')' => Some(Token::Close),
            ',' => Some(Token::Comma),
            _ => None,
        };
        if let Some(op) = op {
            flush_plain(&mut piece, &mut plain, i);
            if let Some(p) = piece.take() {
                out.push(Token::Piece(p));
            }
            out.push(op);
            i = next;
        } else if c == '"' || c == '\u{201C}' {
            // A quote runs to its closing quote, or to the end of the query.
            flush_plain(&mut piece, &mut plain, i);
            let (inner_end, after) = match query[next..]
                .char_indices()
                .find(|(_, c)| closing_quote(*c))
            {
                Some((k, q)) => (next + k, next + k + q.len_utf8()),
                None => (query.len(), query.len()),
            };
            let inner = &query[next..inner_end];
            let trimmed = inner.trim();
            if !trimmed.is_empty() {
                let a = next + (inner.len() - inner.trim_start().len());
                let quote = Part {
                    start: a,
                    end: a + trimmed.len(),
                    quoted: true,
                };
                let p = piece.get_or_insert(Piece {
                    start: i,
                    end: after,
                    parts: Vec::new(),
                });
                p.end = after;
                p.parts.push(quote);
            }
            i = after;
        } else {
            if plain.is_none() && !c.is_whitespace() {
                plain = Some(i);
            }
            i = next;
        }
    }
    flush_plain(&mut piece, &mut plain, query.len());
    if let Some(p) = piece.take() {
        out.push(Token::Piece(p));
    }
    out
}

/// `N days`, `N day`, `+N days`, `-N days` → N (sign kept).
fn parse_days(s: &str) -> Option<i64> {
    let s = s.trim();
    let num = s
        .strip_suffix("days")
        .or_else(|| s.strip_suffix("day"))?
        .trim();
    let num = num.strip_prefix('+').unwrap_or(num);
    num.parse::<i64>().ok()
}

fn parse_date(raw: &str, today: NaiveDate) -> Result<DateRef, FilterError> {
    let s = raw.trim().to_lowercase();
    match s.as_str() {
        "" => err("A date is missing after the colon"),
        "today" => Ok(DateRef::Offset(0)),
        "tomorrow" => Ok(DateRef::Offset(1)),
        "yesterday" => Ok(DateRef::Offset(-1)),
        _ => {
            if let Some(n) = parse_days(&s) {
                return Ok(DateRef::Offset(n));
            }
            if let Some(d) = parse_ymd(&s) {
                return Ok(DateRef::On(d));
            }
            // Quick add's date phrases, when they are the whole date.
            let words = tokens(&s);
            match match_date(&words, 0, today) {
                Some((n, d)) if n == words.len() => Ok(DateRef::On(d)),
                _ => err(format!(
                    "Unrecognized date “{}” (try today, +3 days, or 2026-10-31)",
                    raw.trim()
                )),
            }
        }
    }
}

/// The colon keywords, each read with the rest of its piece.
const COLON_TERMS: [&str; 7] = [
    "due before:",
    "due after:",
    "due:",
    "deadline before:",
    "deadline after:",
    "deadline:",
    "search:",
];

fn colon_term(raw: &str, today: NaiveDate) -> Result<Term, FilterError> {
    let lower = raw.to_lowercase();
    let t = lower.as_str();
    if let Some(rest) = t.strip_prefix("search:") {
        let words = rest.trim();
        return if words.is_empty() {
            err(format!("“{}” needs a search name", raw.trim()))
        } else {
            Ok(Term::Search(words.to_string()))
        };
    }
    let date = |rest: &str| parse_date(rest, today);
    Ok(if let Some(rest) = t.strip_prefix("due before:") {
        Term::DueBefore(date(rest)?)
    } else if let Some(rest) = t.strip_prefix("due after:") {
        Term::DueAfter(date(rest)?)
    } else if let Some(rest) = t.strip_prefix("due:") {
        Term::DueOn(date(rest)?)
    } else if let Some(rest) = t.strip_prefix("deadline before:") {
        Term::DeadlineBefore(date(rest)?)
    } else if let Some(rest) = t.strip_prefix("deadline after:") {
        Term::DeadlineAfter(date(rest)?)
    } else if let Some(rest) = t.strip_prefix("deadline:") {
        Term::DeadlineOn(date(rest)?)
    } else {
        return err(format!("Unknown filter term “{}”", raw.trim()));
    })
}

/// `N days` / `Ndays` at word `j` (N ≥ 1): (N, words).
fn days_at(t: &[Word], j: usize) -> Option<(i64, usize)> {
    let w = |k: usize| t.get(j + k).map(|x| x.norm.as_str()).unwrap_or("");
    let count = |s: &str| s.strip_prefix('+').unwrap_or(s).parse::<i64>().ok();
    let found = if matches!(w(1), "day" | "days") {
        count(w(0)).map(|n| (n, 2))
    } else {
        w(0).strip_suffix("days")
            .or_else(|| w(0).strip_suffix("day"))
            .and_then(count)
            .map(|n| (n, 1))
    };
    found.filter(|(n, _)| *n >= 1)
}

/// A filter keyword at word `i`: (words, term).
fn keyword(t: &[Word], i: usize) -> Option<(usize, Term)> {
    let w = |k: usize| t.get(i + k).map(|x| x.norm.as_str()).unwrap_or("");
    match (w(0), w(1)) {
        ("no", "deadline") => return Some((2, Term::NoDeadline)),
        ("no", "labels") => return Some((2, Term::NoLabels)),
        ("no", "date") => return Some((2, Term::NoDate)),
        _ => {}
    }
    if w(0) == "next" {
        if let Some((n, used)) = days_at(t, i + 1) {
            return Some((1 + used, Term::NextDays(n)));
        }
    }
    if let Some((n, used)) = days_at(t, i) {
        return Some((used, Term::NextDays(n)));
    }
    let term = match w(0) {
        "overdue" => Term::Overdue,
        "recurring" => Term::Recurring,
        "subtask" => Term::Subtask,
        "all" => Term::All,
        "streak" => Term::Streak,
        _ => return None,
    };
    Some((1, term))
}

/// A `#` / `##`, `/` or `@` name at word `i`: the longest known name, else
/// a name that matches nothing: the run of words nearest a known name, or
/// the one word.
fn name_at(t: &[Word], i: usize, names: &FilterNames) -> Option<(usize, Term, SpanKind)> {
    let raw = t[i].raw.as_str();
    let (sigil, list, kind) = match raw.chars().next()? {
        '#' => ("#", &names.projects, SpanKind::Project),
        '/' => ("/", &names.sections, SpanKind::Section),
        '@' => ("@", &names.labels, SpanKind::Label),
        _ => return None,
    };
    let make = |name: String| match kind {
        SpanKind::Project => Term::Project(name),
        SpanKind::Section => Term::Section(name),
        _ => Term::Label(name),
    };
    let known: Vec<&str> = list.iter().map(String::as_str).collect();
    if let Some((n, pos)) = match_name(t, i, sigil, &known) {
        return Some((n, make(list[pos].to_lowercase()), kind));
    }
    // `##name` counts as `#name`; the name needs a letter.
    let strip = if sigil == "#" && sigil_name(raw, "##").is_some() {
        "##"
    } else {
        sigil
    };
    sigil_name(raw, strip)?;
    // An unknown name runs as far as the words nearest a known name ("/Nxt Up").
    let (n, name) = unknown_name(t, i, &raw[strip.len()..], &known);
    Some((n, make(name.to_lowercase()), kind))
}

/// A bare date phrase: today and tomorrow keep their own terms.
fn date_term(d: NaiveDate, today: NaiveDate) -> Term {
    if d == today {
        Term::Today
    } else if d == today + Duration::days(1) {
        Term::Tomorrow
    } else {
        Term::DueOn(DateRef::On(d))
    }
}

/// What a piece reads as: its terms (by position) and their spans.
struct Read<'a> {
    terms: Vec<(usize, Term)>,
    spans: Vec<Span>,
    text: Vec<&'a str>,
    text_at: Option<usize>,
}

impl<'a> Read<'a> {
    fn text(&mut self, at: usize, words: &'a str) {
        self.text_at.get_or_insert(at);
        self.text.push(words);
    }

    fn term(&mut self, t: &[Word], i: usize, n: usize, term: Term, kind: SpanKind) {
        self.terms.push((t[i].start, term));
        self.spans.push(Span {
            start: t[i].start,
            end: t[i + n - 1].end,
            kind,
        });
    }
}

/// Reads one run of plain words (`t` has byte ranges into `query`).
fn read_words<'a>(
    query: &'a str,
    t: &[Word],
    today: NaiveDate,
    names: &FilterNames,
    r: &mut Read<'a>,
) {
    let mut i = 0;
    while i < t.len() {
        if let Some((n, term)) = keyword(t, i) {
            r.term(t, i, n, term, SpanKind::Keyword);
            i += n;
            continue;
        }
        if let Some(p) = match_priority(t, i) {
            r.term(t, i, 1, Term::Priority(p), SpanKind::Priority);
            i += 1;
            continue;
        }
        if t[i].raw.starts_with('{') {
            if let Some((n, d)) = match_deadline(query, t, i, today) {
                r.term(
                    t,
                    i,
                    n,
                    Term::DeadlineOn(DateRef::On(d)),
                    SpanKind::Deadline,
                );
                i += n;
                continue;
            }
        }
        if let Some((n, term, kind)) = name_at(t, i, names) {
            r.term(t, i, n, term, kind);
            i += n;
            continue;
        }
        if let Some((n, spec)) = match_repeat(t, i) {
            r.term(t, i, n, Term::Repeat(spec), SpanKind::Repeat);
            i += n;
            continue;
        }
        // An "every ..." phrase it can't read stays text as a whole.
        let every = unread_every(t, i);
        if every > 0 {
            r.text(t[i].start, &query[t[i].start..t[i + every - 1].end]);
            i += every;
            continue;
        }
        if let Some((n, d)) = match_date(t, i, today) {
            r.spans.push(Span {
                start: t[i].start,
                end: t[i + n - 1].end,
                kind: SpanKind::Date,
            });
            match match_time(t, i + n) {
                Some((m, time)) => {
                    r.terms.push((t[i].start, Term::DueAt(d, time)));
                    r.spans.push(Span {
                        start: t[i + n].start,
                        end: t[i + n + m - 1].end,
                        kind: SpanKind::Time,
                    });
                    i += n + m;
                }
                None => {
                    r.terms.push((t[i].start, date_term(d, today)));
                    i += n;
                }
            }
            continue;
        }
        // A time, with the date phrase right after it if there is one ("5pm tomorrow").
        if let Some((n, time)) = match_time(t, i) {
            r.spans.push(Span {
                start: t[i].start,
                end: t[i + n - 1].end,
                kind: SpanKind::Time,
            });
            match match_date(t, i + n, today) {
                Some((m, d)) => {
                    r.terms.push((t[i].start, Term::DueAt(d, time)));
                    r.spans.push(Span {
                        start: t[i + n].start,
                        end: t[i + n + m - 1].end,
                        kind: SpanKind::Date,
                    });
                    i += n + m;
                }
                None => {
                    r.terms.push((t[i].start, Term::DueAt(today, time)));
                    i += n;
                }
            }
            continue;
        }
        r.text(t[i].start, &query[t[i].start..t[i].end]);
        i += 1;
    }
}

/// A piece's terms, in order, and their spans.
fn read_piece(
    query: &str,
    p: &Piece,
    today: NaiveDate,
    names: &FilterNames,
) -> Result<(Vec<Term>, Vec<Span>), FilterError> {
    if let Some(first) = p.parts.first().filter(|f| !f.quoted) {
        let lower = query[first.start..first.end].to_lowercase();
        if COLON_TERMS.iter().any(|k| lower.starts_with(k)) {
            let whole: Vec<&str> = p.parts.iter().map(|x| &query[x.start..x.end]).collect();
            let term = colon_term(&whole.join(" "), today).map_err(|e| FilterError {
                at: Some((p.start, p.end)),
                ..e
            })?;
            return Ok((
                vec![term],
                vec![Span {
                    start: p.start,
                    end: p.end,
                    kind: SpanKind::Keyword,
                }],
            ));
        }
    }
    let mut r = Read {
        terms: Vec::new(),
        spans: Vec::new(),
        text: Vec::new(),
        text_at: None,
    };
    for part in &p.parts {
        if part.quoted {
            r.text(part.start, &query[part.start..part.end]);
            continue;
        }
        let mut words = tokens(&query[part.start..part.end]);
        for w in &mut words {
            w.start += part.start;
            w.end += part.start;
        }
        read_words(query, &words, today, names, &mut r);
    }
    if let Some(at) = r.text_at {
        r.terms.push((at, Term::Text(r.text.join(" "))));
    }
    r.terms.sort_by_key(|(at, _)| *at);
    Ok((r.terms.into_iter().map(|(_, t)| t).collect(), r.spans))
}

struct Parser<'a> {
    tokens: Vec<Token>,
    pos: usize,
    query: &'a str,
    today: NaiveDate,
    names: &'a FilterNames,
}

impl Parser<'_> {
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Option<Token> {
        let t = self.tokens.get(self.pos).cloned();
        self.pos += 1;
        t
    }

    fn or(&mut self) -> Result<Expr, FilterError> {
        let mut left = self.and()?;
        while self.peek() == Some(&Token::Or) {
            self.pos += 1;
            left = Expr::Or(Box::new(left), Box::new(self.and()?));
        }
        Ok(left)
    }

    fn and(&mut self) -> Result<Expr, FilterError> {
        let mut left = self.unary()?;
        while self.peek() == Some(&Token::And) {
            self.pos += 1;
            left = Expr::And(Box::new(left), Box::new(self.unary()?));
        }
        Ok(left)
    }

    fn unary(&mut self) -> Result<Expr, FilterError> {
        if self.peek() == Some(&Token::Not) {
            self.pos += 1;
            return Ok(Expr::Not(Box::new(self.unary()?)));
        }
        self.primary()
    }

    fn primary(&mut self) -> Result<Expr, FilterError> {
        match self.next() {
            Some(Token::Open) => {
                let inner = self.or()?;
                match self.next() {
                    Some(Token::Close) => Ok(inner),
                    _ => err("Missing a closing parenthesis"),
                }
            }
            Some(Token::Piece(p)) => {
                let (terms, _) = read_piece(self.query, &p, self.today, self.names)?;
                let mut terms = terms.into_iter().map(Expr::Term);
                let first = terms
                    .next()
                    .map_or_else(|| err("Expected a filter term"), Ok)?;
                Ok(terms.fold(first, |a, b| Expr::And(Box::new(a), Box::new(b))))
            }
            Some(Token::Close) => err("Unexpected “)”"),
            Some(Token::Comma) | None => err("Expected a filter term"),
            Some(op) => err(format!("Expected a filter term before {}", op_name(&op))),
        }
    }
}

fn op_name(t: &Token) -> &'static str {
    match t {
        Token::And => "“&”",
        Token::Or => "“|”",
        Token::Not => "“!”",
        _ => "an operator",
    }
}

/// Parses a query into its comma-separated groups. Relative phrases resolve
/// against `today`, so parse on every run.
pub fn parse(query: &str, today: NaiveDate, names: &FilterNames) -> Result<Vec<Expr>, FilterError> {
    let mut p = Parser {
        tokens: tokenize(query),
        pos: 0,
        query,
        today,
        names,
    };
    if p.tokens.is_empty() {
        return err("The query is empty");
    }
    let mut groups = vec![p.or()?];
    loop {
        match p.next() {
            None => return Ok(groups),
            Some(Token::Comma) => groups.push(p.or()?),
            Some(Token::Close) => return err("Unexpected “)”"),
            Some(_) => return err("Expected “&”, “|” or “,” between terms"),
        }
    }
}

/// What the filter editors draw: the query cut into segments, the first
/// problem (a syntax error, else an unknown name) and a one-tap fix.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FilterReading {
    /// The query cut into segments for drawing.
    pub segments: Vec<TitleSegment>,
    /// The first problem in it, in words: a syntax error, else an unknown name.
    pub problem: Option<String>,
    /// A one-tap rewrite that solves that problem, if there is one.
    pub fix: Option<FilterFix>,
}

/// A suggested rewrite: the button's label and the whole corrected query.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FilterFix {
    /// The button's label.
    pub label: String,
    /// The whole query with the fix applied.
    pub query: String,
}

/// The names that exist, as the filter reads them.
pub fn names_of(projects: &[Project], sections: &[Section], labels: &[Label]) -> FilterNames {
    FilterNames {
        projects: projects.iter().map(|p| p.name.clone()).collect(),
        sections: sections.iter().map(|s| s.name.clone()).collect(),
        labels: labels.iter().map(|l| l.name.clone()).collect(),
    }
}

/// Reads `query` for the editors (see [`FilterReading`]).
pub fn read(
    query: &str,
    today: NaiveDate,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
) -> FilterReading {
    read_parsed(query, today, projects, sections, labels).0
}

/// [`read`], with what [`parse`] made of the query (it parses it once).
pub fn read_parsed(
    query: &str,
    today: NaiveDate,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
) -> (FilterReading, Result<Vec<Expr>, FilterError>) {
    let names = names_of(projects, sections, labels);
    let spans = spans(query, today, &names);
    let parsed = parse(query, today, &names);
    let error = parsed.as_ref().err();
    let bad = error.and_then(|e| e.at);
    // Each segment with its byte start, computed once; a syntax error's range
    // splits the segments it crosses.
    let mut parts: Vec<(usize, TitleSegment)> = Vec::new();
    let mut start = 0;
    for s in title_segments(query, &spans) {
        let end = start + s.text.len();
        match bad.map(|(a, b)| (a.max(start), b.min(end))) {
            Some((lo, hi))
                if lo < hi && query.is_char_boundary(lo) && query.is_char_boundary(hi) =>
            {
                for (from, to, unknown) in [(start, lo, false), (lo, hi, true), (hi, end, false)] {
                    if from < to {
                        parts.push((
                            from,
                            TitleSegment {
                                text: query[from..to].to_string(),
                                unknown: unknown || s.unknown,
                                ..s.clone()
                            },
                        ));
                    }
                }
            }
            _ => parts.push((start, s)),
        }
        start = end;
    }
    debug_assert_eq!(
        parts
            .iter()
            .map(|(_, s)| s.text.as_str())
            .collect::<String>(),
        query
    );
    let mut problem = None;
    let mut fix = None;
    for (start, s) in parts.iter_mut() {
        match s.kind {
            Some(SpanKind::Date | SpanKind::Time) => {
                let t = crate::phrases::tokens(&s.text);
                let date = crate::phrases::match_date(&t, 0, today).map(|(_, d)| d);
                let time = crate::phrases::match_time(&t, date.map_or(0, |_| 1)).map(|(_, t)| t);
                s.bucket = crate::editor::date_chip(date, time, today).1;
            }
            Some(SpanKind::Project | SpanKind::Section | SpanKind::Label) => {
                let (noun, pool) = match s.kind {
                    Some(SpanKind::Project) => ("project", &names.projects),
                    Some(SpanKind::Section) => ("section", &names.sections),
                    _ => ("label", &names.labels),
                };
                // The sigil as the parser stripped it (`##` counts as `#`), so
                // sigil + name is exactly the start of this segment.
                let Some((sigil, name)) = crate::phrases::phrase_parts(&s.text) else {
                    continue;
                };
                let name = name.as_str();
                if pool.iter().any(|n| crate::phrases::same_name(n, name)) {
                    continue;
                }
                s.unknown = true;
                if problem.is_none() {
                    problem = Some(format!("No {noun} named “{name}”."));
                    let refs: Vec<&str> = pool.iter().map(String::as_str).collect();
                    if let Some(near) = closest(name, &refs) {
                        let mut q = query.to_string();
                        q.replace_range(
                            *start..*start + sigil.len() + name.len(),
                            &format!("{sigil}{near}"),
                        );
                        fix = Some(FilterFix {
                            label: format!("Use {sigil}{near}"),
                            query: q,
                        });
                    }
                }
            }
            _ => {}
        }
    }
    if let Some(e) = error {
        problem = Some(e.message.clone());
        fix = None;
    }
    let reading = FilterReading {
        segments: parts.into_iter().map(|(_, s)| s).collect(),
        problem,
        fix,
    };
    (reading, parsed)
}

/// A saved filter whose query doesn't read any more (a name it uses was
/// deleted or renamed), and why.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct BrokenFilter {
    /// The saved filter's id.
    pub id: Id,
    /// The first problem in its query.
    pub problem: String,
}

/// The saved filters that don't read, each with its first problem.
pub fn broken(
    filters: &[Filter],
    today: NaiveDate,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
) -> Vec<BrokenFilter> {
    filters
        .iter()
        .filter_map(|f| {
            read(&f.query, today, projects, sections, labels)
                .problem
                .map(|problem| BrokenFilter {
                    id: f.id.clone(),
                    problem,
                })
        })
        .collect()
}

/// What the filter editors show to help: example terms, each as the field
/// will paint it, and a line on combining them.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct FilterHelp {
    /// One recognized term each (the field's segment for it).
    pub examples: Vec<TitleSegment>,
    /// A line on combining terms.
    pub combine: String,
}

/// The example terms the filter editors offer, kept only when they read as
/// one term today (so they stay true when the phrases change), with a project
/// and a label that exist.
pub fn help(
    today: NaiveDate,
    projects: &[Project],
    sections: &[Section],
    labels: &[Label],
) -> FilterHelp {
    // A project of one's own over the Inbox, when there is one.
    let project = projects
        .iter()
        .filter(|p| !p.is_deleted && !p.is_archived)
        .find(|p| !p.is_inbox)
        .or_else(|| projects.iter().find(|p| !p.is_deleted && !p.is_archived))
        .map(|p| format!("#{}", p.name));
    let label = labels.first().map(|l| format!("@{}", l.name));
    // One of each color first (date, priority, project, label), then the keywords.
    let candidates = ["today", "p1"]
        .into_iter()
        .map(String::from)
        .chain(project)
        .chain(label)
        .chain(["overdue", "next 7 days", "no date", "streak"].map(String::from));
    let examples = candidates
        .filter_map(|term| {
            let r = read(&term, today, projects, sections, labels);
            match (r.problem, r.segments.as_slice()) {
                (None, [one]) if one.kind.is_some() && !one.unknown && one.text == term => {
                    Some(one.clone())
                }
                _ => None,
            }
        })
        .collect();
    FilterHelp {
        examples,
        combine: "Combine with & (and), | (or) and ! (not). A comma starts a separate list.".into(),
    }
}

/// A query after a term was put in at a caret.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Inserted {
    /// The new query text.
    pub query: String,
    /// Where the caret goes, in UTF-16 units, right after the term.
    pub caret: usize,
}

/// `term` put into `query` at `caret` (UTF-16 units, as a text field counts).
/// A caret inside a recognized phrase, a word or a quoted text moves to its
/// end first (an unclosed quote is closed), and one right after a `!` moves
/// past what the `!` negates, so the term never changes what's there. It's
/// joined with ` & ` beside another term, with a space after an operator or a
/// comma, and with nothing after `(` or `!` or before `)` or `,`.
pub fn insert_term(
    query: &str,
    caret: usize,
    term: &str,
    today: NaiveDate,
    names: &FilterNames,
) -> Inserted {
    let mut q = query.to_string();
    // The caret's byte offset (past the end appends).
    let mut at = crate::editor::byte_at_utf16(&q, caret);
    let word = |c: char| !c.is_whitespace() && !"&|!(),\"".contains(c);
    // The end of the word (or quoted text) starting at `from`.
    let past_word = |q: &str, from: usize| -> usize {
        if q[from..].starts_with('"') {
            return q[from + 1..].find('"').map_or(q.len(), |i| from + i + 2);
        }
        from + q[from..].find(|c: char| !word(c)).unwrap_or(q.len() - from)
    };
    if q[..at].matches('"').count() % 2 == 1 {
        // Inside a quoted text: after its closing quote, closing it if it's open.
        match q[at..].find('"') {
            Some(i) => at += i + 1,
            None => {
                q.push('"');
                at = q.len();
            }
        }
    }
    let spans = spans(&q, today, names);
    if let Some(s) = spans.iter().find(|s| s.start < at && at < s.end) {
        at = s.end;
    } else if q[..at].chars().next_back().is_some_and(word) {
        at = past_word(&q, at);
    }
    if q[..at].trim_end().ends_with('!') {
        let next = at + (q[at..].len() - q[at..].trim_start().len());
        if next < q.len() {
            at = spans
                .iter()
                .find(|s| s.start == next)
                .map_or_else(|| past_word(&q, next), |s| s.end);
        }
    }
    let before = q[..at].trim_end();
    let after = q[at..].trim_start();
    let lead = match before.chars().next_back() {
        None | Some('(') | Some('!') => "",
        Some('&') | Some('|') | Some(',') => " ",
        Some(_) => " & ",
    };
    let trail = match after.chars().next() {
        None | Some(')') | Some(',') => "",
        Some('&') | Some('|') => " ",
        Some(_) => " & ",
    };
    let head = format!("{before}{lead}{term}");
    Inserted {
        caret: head.encode_utf16().count(),
        query: format!("{head}{trail}{after}"),
    }
}

/// `query` with the term ending at byte `end` turned into quoted text
/// (`tomorrow` becomes `"tomorrow"`); `None` when no term ends there.
pub fn unhighlight(
    query: &str,
    today: NaiveDate,
    names: &FilterNames,
    end: usize,
) -> Option<String> {
    let span = spans(query, today, names)
        .into_iter()
        .find(|s| s.end == end)?;
    Some(format!(
        "{}\"{}\"{}",
        &query[..span.start],
        &query[span.start..span.end],
        &query[span.end..]
    ))
}

/// Every recognized term's byte range and kind, for highlighting. Best
/// effort: a piece that doesn't read (or an operator error) costs only its
/// own spans.
pub fn spans(query: &str, today: NaiveDate, names: &FilterNames) -> Vec<Span> {
    let mut out: Vec<Span> = tokenize(query)
        .iter()
        .filter_map(|t| match t {
            Token::Piece(p) => read_piece(query, p, today, names).ok().map(|(_, s)| s),
            _ => None,
        })
        .flatten()
        .collect();
    out.sort_by_key(|s| s.start);
    out
}

/// The lower-cased words of the query's plain-text terms, for ranking search
/// results (a term under `!` is something to avoid, so it is left out).
pub fn text_words(groups: &[Expr]) -> Vec<String> {
    fn walk(expr: &Expr, out: &mut Vec<String>) {
        match expr {
            Expr::And(a, b) | Expr::Or(a, b) => {
                walk(a, out);
                walk(b, out);
            }
            Expr::Not(_) => {}
            Expr::Term(Term::Text(t) | Term::Search(t)) => out.extend(crate::search::words(t)),
            Expr::Term(_) => {}
        }
    }
    let mut out = Vec::new();
    groups.iter().for_each(|g| walk(g, &mut out));
    out
}

/// Whether `task` satisfies `expr`.
pub fn matches(expr: &Expr, task: &Task, ctx: &FilterContext) -> bool {
    match expr {
        Expr::And(a, b) => matches(a, task, ctx) && matches(b, task, ctx),
        Expr::Or(a, b) => matches(a, task, ctx) || matches(b, task, ctx),
        Expr::Not(a) => !matches(a, task, ctx),
        Expr::Term(term) => term_matches(term, task, ctx),
    }
}

fn term_matches(term: &Term, task: &Task, ctx: &FilterContext) -> bool {
    let due = due_date_of(task);
    let today = ctx.today;
    let deadline = task.deadline.as_deref().and_then(parse_ymd);
    let lower_eq = |a: &str, b: &str| a.to_lowercase() == b;
    match term {
        Term::All => true,
        Term::Today => occurs_on(task, today),
        Term::Tomorrow => occurs_on(task, today + Duration::days(1)),
        Term::Overdue => due.is_some_and(|d| d < today),
        Term::NoDate => due.is_none(),
        Term::NoDeadline => deadline.is_none(),
        Term::Recurring => task.due.as_ref().is_some_and(|d| d.is_recurring),
        Term::NoLabels => task.labels.is_empty(),
        Term::Subtask => task.parent_id.is_some(),
        Term::Priority(p) => task.priority == *p,
        Term::Project(name) => ctx
            .projects
            .get(&task.project_id)
            .is_some_and(|n| lower_eq(n, name)),
        Term::Section(name) => task
            .section_id
            .as_ref()
            .and_then(|s| ctx.sections.get(s))
            .is_some_and(|n| lower_eq(n, name)),
        Term::Label(name) => task.labels.iter().any(|l| lower_eq(l, name)),
        Term::Search(text) | Term::Text(text) => {
            crate::search::matches(task, &crate::search::words(text))
        }
        Term::DueBefore(r) => due.is_some_and(|d| d < r.resolve(today)),
        Term::DueAfter(r) => occurs_after(task, r.resolve(today)),
        Term::DueOn(r) => occurs_on(task, r.resolve(today)),
        Term::DeadlineBefore(r) => deadline.is_some_and(|d| d < r.resolve(today)),
        Term::DeadlineAfter(r) => deadline.is_some_and(|d| d > r.resolve(today)),
        Term::DeadlineOn(r) => deadline == Some(r.resolve(today)),
        Term::NextDays(n) => occurs_in(task, today, today + Duration::days(*n)),
        Term::Repeat(spec) => task
            .due
            .as_ref()
            .and_then(|d| d.recurrence.as_ref())
            .is_some_and(|rule| repeat_matches(spec, rule)),
        Term::DueAt(d, t) => occurs_on(task, *d) && due_time(task) == Some(*t),
        Term::Streak => task.streak_enabled,
    }
}

#[cfg(test)]
mod tests {
    use super::{broken, help, insert_term, BrokenFilter};

    #[test]
    fn help_examples_each_read_as_one_term() {
        use crate::model::{Label, Project};
        let mut inbox = Project::new("Inbox");
        inbox.is_inbox = true;
        let h = help(
            d(2026, 10, 19),
            &[inbox, Project::new("Work")],
            &[],
            &[Label::new("home")],
        );
        let texts: Vec<_> = h.examples.iter().map(|s| s.text.as_str()).collect();
        assert_eq!(
            texts,
            [
                "today",
                "p1",
                "#Work",
                "@home",
                "overdue",
                "next 7 days",
                "no date",
                "streak"
            ]
        );
        assert!(h.examples.iter().all(|s| s.kind.is_some() && !s.unknown));
        assert!(h.combine.contains('&') && h.combine.contains('|'));
    }

    #[test]
    fn help_leaves_out_names_that_do_not_exist() {
        let h = help(d(2026, 10, 19), &[], &[], &[]);
        assert!(h
            .examples
            .iter()
            .all(|s| !s.text.starts_with('#') && !s.text.starts_with('@')));
        assert!(h.examples.iter().any(|s| s.text == "today"));
    }

    #[test]
    fn help_uses_the_inbox_when_it_is_the_only_project() {
        use crate::model::Project;
        let mut inbox = Project::new("Inbox");
        inbox.is_inbox = true;
        let h = help(d(2026, 10, 19), &[inbox], &[], &[]);
        assert!(h.examples.iter().any(|s| s.text == "#Inbox"));
    }

    #[test]
    fn help_name_with_spaces_reads_or_is_left_out() {
        use crate::model::Project;
        let h = help(
            d(2026, 10, 19),
            &[Project::new("Home improvement")],
            &[],
            &[],
        );
        let names: Vec<_> = h
            .examples
            .iter()
            .filter(|s| s.text.starts_with('#'))
            .collect();
        for s in names {
            let r = read(
                &s.text,
                d(2026, 10, 19),
                &[Project::new("Home improvement")],
                &[],
                &[],
            );
            assert_eq!(r.problem, None);
        }
    }

    #[test]
    fn broken_lists_only_the_filters_that_do_not_read() {
        use crate::model::{Filter, Project};
        let ok = Filter::new("ok", "#Work & today", 0);
        let gone = Filter::new("gone", "#Errands & today", 1);
        let r = broken(
            &[ok, gone.clone()],
            d(2026, 10, 19),
            &[Project::new("Work")],
            &[],
            &[],
        );
        assert_eq!(
            r,
            [BrokenFilter {
                id: gone.id,
                problem: "No project named “Errands”.".into()
            }]
        );
    }

    fn ins(q: &str, caret: usize, term: &str) -> (String, usize) {
        let r = insert_term(q, caret, term, d(2026, 10, 19), &names());
        (r.query, r.caret)
    }

    #[test]
    fn insert_inside_a_phrase_goes_after_it() {
        for caret in 1..=10 {
            assert_eq!(
                ins("next 7 days", caret, "p1").0,
                "next 7 days & p1",
                "caret {caret}"
            );
        }
        assert_eq!(ins("no date & today", 3, "p1").0, "no date & p1 & today");
    }

    #[test]
    fn insert_into_an_unclosed_quote_closes_it_first() {
        assert_eq!(ins("\"abc", 2, "p1"), ("\"abc\" & p1".into(), 10));
    }

    #[test]
    fn insert_before_a_comma_adds_no_space() {
        assert_eq!(ins("today,overdue", 5, "p1").0, "today & p1,overdue");
    }

    #[test]
    fn insert_right_after_a_not_goes_after_what_it_negates() {
        assert_eq!(ins("!today", 1, "p1").0, "!today & p1");
        assert_eq!(ins("! next 7 days", 1, "p1").0, "! next 7 days & p1");
    }

    #[test]
    fn insert_into_an_empty_query() {
        assert_eq!(ins("", 0, "today"), ("today".into(), 5));
    }

    #[test]
    fn insert_after_a_term_joins_with_and() {
        assert_eq!(ins("today", 5, "p1"), ("today & p1".into(), 10));
        assert_eq!(ins("today ", 6, "p1"), ("today & p1".into(), 10));
    }

    #[test]
    fn insert_after_an_operator_needs_only_a_space() {
        assert_eq!(ins("today &", 7, "p1"), ("today & p1".into(), 10));
        assert_eq!(ins("today & ", 8, "p1"), ("today & p1".into(), 10));
        assert_eq!(ins("(", 1, "p1"), ("(p1".into(), 3));
        assert_eq!(ins("!", 1, "p1"), ("!p1".into(), 3));
        assert_eq!(ins("today,", 6, "p1"), ("today, p1".into(), 9));
    }

    #[test]
    fn insert_before_a_term_joins_with_and() {
        assert_eq!(ins("today", 0, "p1"), ("p1 & today".into(), 2));
        assert_eq!(
            ins("(today | overdue)", 17, "p1"),
            ("(today | overdue) & p1".into(), 22)
        );
    }

    #[test]
    fn insert_before_a_closing_parenthesis() {
        assert_eq!(ins("(today | )", 9, "p1"), ("(today | p1)".into(), 11));
    }

    #[test]
    fn insert_mid_word_goes_to_the_end_of_the_word() {
        assert_eq!(
            ins("today & overdue", 2, "p1"),
            ("today & p1 & overdue".into(), 10)
        );
    }

    #[test]
    fn insert_inside_quotes_goes_after_them() {
        assert_eq!(
            ins("\"dog food\"", 4, "p1"),
            ("\"dog food\" & p1".into(), 15)
        );
    }

    #[test]
    fn insert_counts_the_caret_in_utf16() {
        // "é" is 2 bytes, 1 UTF-16 unit; "😀" is 4 bytes, 2 units.
        assert_eq!(ins("café", 4, "p1"), ("café & p1".into(), 9));
        assert_eq!(ins("😀 &", 4, "p1"), ("😀 & p1".into(), 7));
    }

    #[test]
    fn insert_with_a_caret_past_the_end_appends() {
        assert_eq!(ins("today", 99, "p1"), ("today & p1".into(), 10));
    }

    fn read_with(q: &str) -> super::FilterReading {
        use crate::model::{Label, Project, Section};
        let work = Project::new("Work");
        let sec = Section::new(work.id.clone(), "Next Up", 0);
        read(
            q,
            d(2026, 10, 19),
            &[work, Project::new("Home")],
            &[sec],
            &[Label::new("home")],
        )
    }

    #[test]
    fn unknown_project_is_red_with_a_fix() {
        let r = read_with("printer ink & today & #wrok");
        let bad: Vec<_> = r
            .segments
            .iter()
            .filter(|s| s.unknown)
            .map(|s| s.text.as_str())
            .collect();
        assert_eq!(bad, ["#wrok"]);
        assert_eq!(r.problem.as_deref(), Some("No project named “wrok”."));
        assert_eq!(
            r.fix,
            Some(FilterFix {
                label: "Use #Work".into(),
                query: "printer ink & today & #Work".into()
            })
        );
    }

    #[test]
    fn known_name_with_punctuation_is_fine() {
        let r = read_with("#Work. & today");
        assert!(r.segments.iter().all(|s| !s.unknown));
        assert_eq!(r.problem, None);
        // The fix keeps the punctuation after the name.
        let r = read_with("#wrok. & today");
        assert_eq!(r.problem.as_deref(), Some("No project named “wrok”."));
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("#Work. & today"));
    }

    #[test]
    fn known_names_are_fine() {
        let r = read_with("#work & @home & /next up");
        assert!(r.segments.iter().all(|s| !s.unknown));
        assert_eq!(r.problem, None);
    }

    #[test]
    fn syntax_error_wins() {
        let r = read_with("today &");
        assert_eq!(
            r.problem,
            parse("today &", d(2026, 10, 19), &FilterNames::default())
                .err()
                .map(|e| e.message)
        );
        assert!(r.problem.is_some() && r.fix.is_none());
    }

    #[test]
    fn backspace_quotes_the_term() {
        let t = d(2026, 10, 19);
        assert_eq!(
            unhighlight("call mom tomorrow", t, &FilterNames::default(), 17).as_deref(),
            Some("call mom \"tomorrow\"")
        );
        assert_eq!(
            unhighlight("call mom tomorrow", t, &FilterNames::default(), 8),
            None
        );
    }

    #[test]
    fn backspace_quotes_a_known_multi_word_name() {
        assert_eq!(
            unhighlight("/Next Up & today", d(2026, 10, 19), &names(), 8).as_deref(),
            Some("\"/Next Up\" & today")
        );
    }

    #[test]
    fn fix_after_multibyte_text() {
        let r = read_with("café & #wrok");
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("café & #Work"));
    }

    #[test]
    fn doubled_sigil_fix_replaces_only_that_word() {
        // The fix rewrites exactly the typed word: sigil as the parser
        // stripped it, then the name. These used to slice past the word (panic).
        let fix = |q: &str| read_with(q).fix.map(|f| f.query);
        let r = read_with("@@hme");
        assert_eq!(r.problem.as_deref(), Some("No label named “@hme”."));
        assert_eq!(fix("@@hme").as_deref(), Some("@home"));
        assert_eq!(fix("@@hme & today").as_deref(), Some("@home & today"));
        let r = read_with("###wrk");
        assert_eq!(r.problem.as_deref(), Some("No project named “#wrk”."));
        assert_eq!(fix("###wrk").as_deref(), Some("##Work"));
        assert_eq!(
            read_with("###wrok").problem.as_deref(),
            Some("No project named “#wrok”.")
        );
        assert_eq!(fix("###wrok & today"), None); // "#wrok" is 3 edits from "Work"
        assert_eq!(fix("###wrk & today").as_deref(), Some("##Work & today"));
    }

    #[test]
    fn bare_and_stacked_sigils_never_slice_past_the_word() {
        for q in ["@", "#", "##", "@@@hme & today"] {
            let r = read_with(q);
            assert_eq!(
                r.segments
                    .iter()
                    .map(|s| s.text.as_str())
                    .collect::<String>(),
                q
            );
            if let Some(f) = &r.fix {
                assert!(f.query.ends_with(" & today"), "{q:?}: {f:?}");
            }
        }
        // "@@@hme" names "@@hme": too far from "home" for a fix.
        let r = read_with("@@@hme & today");
        assert_eq!(r.problem.as_deref(), Some("No label named “@@hme”."));
        assert_eq!(r.fix, None);
    }

    #[test]
    fn unknown_section_and_label_messages() {
        // An unknown name with no close known name is its first word only.
        let r = read_with("/Nxt Zzzzzz");
        assert_eq!(r.problem.as_deref(), Some("No section named “Nxt”."));
        assert_eq!(r.fix, None);
        let r = read_with("today & @hom");
        assert_eq!(r.problem.as_deref(), Some("No label named “hom”."));
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("today & @home"));
        assert_eq!(read_with("@zzzzzz").fix, None);
    }

    #[test]
    fn unknown_multi_word_name_reads_as_its_closest_run() {
        // "Nxt Up" is one edit from "Next Up": the whole run is the term.
        let r = read_with("/Nxt Up & today");
        let bad: Vec<_> = r
            .segments
            .iter()
            .filter(|s| s.unknown)
            .map(|s| s.text.as_str())
            .collect();
        assert_eq!(bad, ["/Nxt Up"]);
        assert_eq!(r.problem.as_deref(), Some("No section named “Nxt Up”."));
        assert_eq!(
            r.fix,
            Some(FilterFix {
                label: "Use /Next Up".into(),
                query: "/Next Up & today".into()
            })
        );
        let today = d(2026, 10, 19);
        let base = [crate::model::Project::new("Home Base")];
        assert_eq!(
            read("#Hme Base", today, &base, &[], &[])
                .fix
                .map(|f| f.query)
                .as_deref(),
            Some("#Home Base")
        );
        // The single word is closer than "wrok stuff": only it is replaced.
        let r = read_with("#wrok stuff");
        assert_eq!(r.problem.as_deref(), Some("No project named “wrok”."));
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("#Work stuff"));
        // No close name for any run: the first word only, as before.
        let r = read_with("#zzz qqq");
        assert_eq!(r.problem.as_deref(), Some("No project named “zzz”."));
        assert_eq!(r.fix, None);
        let bad: Vec<_> = r
            .segments
            .iter()
            .filter(|s| s.unknown)
            .map(|s| s.text.as_str())
            .collect();
        assert_eq!(bad, ["#zzz"]);
    }

    #[test]
    fn unknown_multi_word_name_parses_as_one_term() {
        assert_eq!(one("/Nxt Up"), term(Term::Section("nxt up".into())));
        assert_eq!(
            one("/Nxt Up & today"),
            and(term(Term::Section("nxt up".into())), term(Term::Today))
        );
        // Without a close name, the rest stays text.
        assert_eq!(
            one("#zzz qqq"),
            and(
                term(Term::Project("zzz".into())),
                term(Term::Text("qqq".into()))
            )
        );
        // The fallback name is trimmed like the message's.
        assert_eq!(one("#zzz."), term(Term::Project("zzz".into())));
    }

    #[test]
    fn syntax_error_range_is_marked_unknown() {
        let q = "p1 & due before: blah";
        let r = read_with(q);
        let e = parse(q, d(2026, 10, 19), &FilterNames::default()).unwrap_err();
        let (a, b) = e.at.expect("a colon term's error has a range");
        assert_eq!(&q[a..b], "due before: blah");
        let bad: String = r
            .segments
            .iter()
            .filter(|s| s.unknown)
            .map(|s| s.text.as_str())
            .collect();
        assert_eq!(bad, "due before: blah");
        assert!(r.segments.iter().any(|s| s.text == "p1" && !s.unknown));
        assert_eq!(r.problem, Some(e.message));
    }

    #[test]
    fn date_segments_carry_their_bucket() {
        use crate::views::DueBucket;
        let r = read_with("today | tomorrow | oct 22 | nov 30");
        let bucket = |t: &str| {
            r.segments
                .iter()
                .find(|s| s.text == t)
                .unwrap_or_else(|| panic!("{t}"))
                .bucket
        };
        assert_eq!(bucket("today"), Some(DueBucket::Today));
        assert_eq!(bucket("tomorrow"), Some(DueBucket::Tomorrow));
        assert_eq!(bucket("oct 22"), Some(DueBucket::ThisWeek));
        assert_eq!(bucket("nov 30"), Some(DueBucket::Later));
    }

    #[test]
    fn closest_prefers_the_first_and_ignores_case() {
        use crate::model::{Label, Project};
        let today = d(2026, 10, 19);
        // "wrk" is one edit from both; the first listed wins.
        let r = read(
            "#wrk",
            today,
            &[Project::new("Work"), Project::new("Wark")],
            &[],
            &[],
        );
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("#Work"));
        let r = read(
            "#wrk",
            today,
            &[Project::new("Wark"), Project::new("Work")],
            &[],
            &[],
        );
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("#Wark"));
        // Case never counts as an edit: "ERRANDZ" is one edit from "errands".
        let r = read("@ERRANDZ", today, &[], &[], &[Label::new("errands")]);
        assert_eq!(r.fix.map(|f| f.query).as_deref(), Some("@errands"));
        // And a name differing only in case is known.
        assert_eq!(
            read("@ERRANDS", today, &[], &[], &[Label::new("errands")]).problem,
            None
        );
    }

    #[test]
    fn backspace_after_multibyte() {
        assert_eq!(
            unhighlight(
                "café tomorrow",
                d(2026, 10, 19),
                &FilterNames::default(),
                14
            )
            .as_deref(),
            Some("café \"tomorrow\"")
        );
    }
    use super::{
        matches, parse, read, spans, text_words, unhighlight, DateRef, Expr, FilterContext,
        FilterFix, FilterNames, Term,
    };
    use crate::ids::Id;
    use crate::model::{Due, Priority, Task};
    use crate::phrases::RepeatSpec;
    use crate::quickadd::{Span, SpanKind};
    use crate::recurrence::Recurrence;
    use chrono::{NaiveDate, NaiveTime};
    use std::collections::HashMap;

    fn d(y: i32, m: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(y, m, day).unwrap()
    }

    fn ctx() -> FilterContext {
        let mut projects = HashMap::new();
        projects.insert(Id::from("P-WORK"), "Work".to_string());
        projects.insert(Id::from("P-HOME"), "Home".to_string());
        let mut sections = HashMap::new();
        sections.insert(Id::from("S-NEXT"), "Next Up".to_string());
        FilterContext {
            today: d(2026, 10, 19),
            projects,
            sections,
        }
    }

    fn names() -> FilterNames {
        FilterNames {
            projects: vec!["Work".into(), "Home".into()],
            sections: vec!["Next Up".into()],
            labels: vec!["home".into()],
        }
    }

    #[test]
    fn text_words_collects_plain_terms_but_not_negated_ones() {
        let groups = parse("Milk & p1, !bread | eggs", ctx().today, &names()).unwrap();
        assert_eq!(text_words(&groups), vec!["milk", "eggs"]);
    }

    /// The single group `query` parses to.
    fn one(query: &str) -> Expr {
        let mut groups = parse(query, ctx().today, &names())
            .unwrap_or_else(|e| panic!("{query:?} should parse: {e}"));
        assert_eq!(groups.len(), 1, "{query:?}");
        groups.remove(0)
    }

    fn term(t: Term) -> Expr {
        Expr::Term(t)
    }

    fn and(a: Expr, b: Expr) -> Expr {
        Expr::And(Box::new(a), Box::new(b))
    }

    fn task(name: &str) -> Task {
        Task::new(name, Id::from("P-WORK"))
    }

    fn due(mut t: Task, date: &str) -> Task {
        t.due = Some(Due::new(date, date));
        t
    }

    /// Does `query` (single group) match `t`?
    fn m(query: &str, t: &Task) -> bool {
        matches(&one(query), t, &ctx())
    }

    #[test]
    fn invalid_queries_error() {
        let today = ctx().today;
        for q in [
            "",
            "   ",
            "&",
            "(today",
            "today)",
            "& today",
            "today &",
            "today | ",
            "!",
            "due before:",
            "due before: someday",
            "due: blursday",
        ] {
            assert!(
                parse(q, today, &names()).is_err(),
                "{q:?} should be rejected"
            );
        }
        for q in ["foo", "p5", "3 dayz", "#", "@"] {
            assert!(
                parse(q, today, &names()).is_ok(),
                "{q:?} should parse as text"
            );
        }
        assert_eq!(one("foo"), term(Term::Text("foo".into())));
        assert_eq!(one("3 dayz"), term(Term::Text("3 dayz".into())));
    }

    #[test]
    fn colon_term_error_has_its_range() {
        let e = parse("today & due: blursday", ctx().today, &names()).unwrap_err();
        assert_eq!(e.at, Some((8, 21)));
        assert!(e.to_string().contains("blursday"), "{e}");
    }

    #[test]
    fn multi_word_names_read_whole() {
        assert_eq!(
            one("/Next Up & tomorrow"),
            and(term(Term::Section("next up".into())), term(Term::Tomorrow))
        );
        assert_eq!(
            one("#Gone today"),
            and(term(Term::Project("gone".into())), term(Term::Today))
        );
    }

    #[test]
    fn words_and_phrases_are_anded() {
        let q = "buy milk tomorrow";
        assert!(m(q, &due(task("Buy milk"), "2026-10-20")));
        assert!(!m(q, &due(task("Buy milk"), "2026-10-21")));
        assert!(!m(q, &due(task("Buy bread"), "2026-10-20")));
        assert_eq!(
            one(q),
            and(term(Term::Text("buy milk".into())), term(Term::Tomorrow))
        );
    }

    #[test]
    fn quoted_word_is_text() {
        assert!(m("\"tomorrow\"", &task("Call mom tomorrow")));
        assert!(!m("\"tomorrow\"", &due(task(""), "2026-10-20")));
    }

    #[test]
    fn quotes_keep_operators() {
        assert_eq!(one("\"a & b\""), term(Term::Text("a & b".into())));
    }

    #[test]
    fn unclosed_and_empty_quotes() {
        assert_eq!(one("\"tomorrow"), term(Term::Text("tomorrow".into())));
        assert_eq!(one("buy \"\""), term(Term::Text("buy".into())));
        let e = parse("\"\"", ctx().today, &names()).unwrap_err();
        assert_eq!(e.message, "The query is empty");
    }

    #[test]
    fn quick_add_dates_in_filters() {
        assert_eq!(
            one("in 3 days"),
            term(Term::DueOn(DateRef::On(d(2026, 10, 22))))
        );
        // Mon 10-19: Friday 10-23 is this week, so "next friday" is 10-30.
        assert_eq!(
            one("next friday"),
            term(Term::DueOn(DateRef::On(d(2026, 10, 30))))
        );
        assert_eq!(
            one("nov 30"),
            term(Term::DueOn(DateRef::On(d(2026, 11, 30))))
        );
    }

    #[test]
    fn repeat_phrase_term() {
        assert_eq!(
            one("every 2 weeks"),
            term(Term::Repeat(RepeatSpec::EveryNWeeks(2, None)))
        );
    }

    #[test]
    fn two_word_weekday_and_workday_terms() {
        assert_eq!(one("every week day"), one("every weekday"));
        assert_eq!(one("every last work day"), one("every last workday"));
        assert_eq!(
            one("every 2 week days"),
            term(Term::Text("every 2 week days".into()))
        );
    }

    #[test]
    fn unreadable_every_stays_text() {
        assert_eq!(
            one("every 5th monday"),
            term(Term::Text("every 5th monday".into()))
        );
    }

    #[test]
    fn spelled_out_ordinals_are_days_of_the_month() {
        assert_eq!(
            one("dec first"),
            term(Term::DueOn(DateRef::On(d(2026, 12, 1))))
        );
        assert_eq!(
            one("november thirtieth"),
            term(Term::DueOn(DateRef::On(d(2026, 11, 30))))
        );
        assert_eq!(
            one("every first"),
            term(Term::Repeat(RepeatSpec::Rule(Recurrence::MonthlyDay(1))))
        );
        assert_eq!(
            one("every month on the twenty-first"),
            term(Term::Repeat(RepeatSpec::Rule(Recurrence::MonthlyDay(21))))
        );
        assert_eq!(one("every second"), one("every 2nd"));
        // "first monday" is still the nth weekday.
        assert_eq!(
            one("every first monday"),
            term(Term::Repeat(RepeatSpec::Rule(
                Recurrence::MonthlyNthWeekday { nth: 1, weekday: 0 }
            )))
        );
        assert_eq!(
            one("every fifth monday"),
            term(Term::Text("every fifth monday".into()))
        );
        // "may first" is prose, not May 1st.
        assert_ne!(
            one("may first"),
            term(Term::DueOn(DateRef::On(d(2027, 5, 1))))
        );
    }

    #[test]
    fn date_and_time() {
        let five = NaiveTime::from_hms_opt(17, 0, 0).unwrap();
        assert_eq!(
            one("tomorrow at 5pm"),
            term(Term::DueAt(d(2026, 10, 20), five))
        );
        assert_eq!(one("5pm"), term(Term::DueAt(d(2026, 10, 19), five)));
    }

    #[test]
    fn time_before_date_pairs_up() {
        let today = ctx().today;
        let span = |start, end, kind| Span { start, end, kind };
        let want = one("tomorrow at 5pm");
        assert_eq!(one("5pm tomorrow"), want);
        assert_eq!(one("at 5pm tomorrow"), want);
        assert_eq!(
            spans("tomorrow at 5pm", today, &names()),
            vec![span(0, 8, SpanKind::Date), span(9, 15, SpanKind::Time)]
        );
        assert_eq!(
            spans("5pm tomorrow", today, &names()),
            vec![span(0, 3, SpanKind::Time), span(4, 12, SpanKind::Date)]
        );
        assert_eq!(
            spans("at 5pm tomorrow", today, &names()),
            vec![span(0, 6, SpanKind::Time), span(7, 15, SpanKind::Date)]
        );
    }

    #[test]
    fn old_queries_still_parse() {
        for q in [
            "today",
            "overdue | @home",
            "#Work & p1",
            "(today | overdue) & !@x",
            "due before: +3 days",
            "deadline: 2026-10-31",
            "7 days",
            "next 7 days",
            "no date, overdue",
            "search: Milk",
            "/Next Up",
        ] {
            assert!(
                parse(q, ctx().today, &names()).is_ok(),
                "{q:?} should parse"
            );
        }
    }

    #[test]
    fn next_seven_days_is_a_range() {
        assert_eq!(one("next 7 days"), term(Term::NextDays(7)));
        assert_eq!(one("7 days"), term(Term::NextDays(7)));
    }

    #[test]
    fn more_parse_forms() {
        assert_eq!(
            one("\u{201C}tomorrow\u{201D}"),
            term(Term::Text("tomorrow".into()))
        );
        assert_eq!(
            one("due before: next friday"),
            term(Term::DueBefore(DateRef::On(d(2026, 10, 30))))
        );
        assert_eq!(one("7days"), term(Term::NextDays(7)));
    }

    #[test]
    fn next_n_days_ends_before_day_n() {
        // Sundays since Oct 11; today is Monday Oct 19, so the next is Oct 25 (day 6).
        let mut weekly = due(task("w"), "2026-10-11");
        if let Some(d) = weekly.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(Recurrence::Weekly(vec![6]));
        }
        assert!(!m("next 6 days", &weekly));
        assert!(m("next 7 days", &weekly));
        // The same for a next date that is itself day N.
        let one_off = due(task("o"), "2026-10-25");
        assert!(!m("next 6 days", &one_off) && m("next 7 days", &one_off));
    }

    #[test]
    fn due_after_is_strict() {
        let t = due(task("o"), "2026-10-22");
        assert!(!m("due after: oct 22", &t));
        assert!(m("due after: oct 21", &t));
        let mut daily = due(task("d"), "2026-10-18");
        if let Some(d) = daily.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(Recurrence::Daily);
            d.until = Some("2026-10-22".into());
        }
        assert!(m("due after: oct 21", &daily));
        assert!(!m("due after: oct 22", &daily));
    }

    #[test]
    fn repeating_time_matches_a_later_day_at_that_time() {
        let mut daily = due(task("d"), "2026-10-18T17:00:00");
        if let Some(d) = daily.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(Recurrence::Daily);
        }
        assert!(m("in 3 days at 5pm", &daily));
        assert!(!m("in 3 days at 6pm", &daily));
    }

    #[test]
    fn spans_for_highlighting() {
        let today = ctx().today;
        let span = |start, end, kind| Span { start, end, kind };
        assert_eq!(
            spans("buy milk tomorrow & #Work", today, &names()),
            vec![span(9, 17, SpanKind::Date), span(20, 25, SpanKind::Project)]
        );
        assert_eq!(
            spans("\"tomorrow\" p1", today, &names()),
            vec![span(11, 13, SpanKind::Priority)]
        );
        assert_eq!(
            spans("due before: +3 days | overdue & streak", today, &names()),
            vec![
                span(0, 19, SpanKind::Keyword),
                span(22, 29, SpanKind::Keyword),
                span(32, 38, SpanKind::Keyword)
            ]
        );
        // Best effort: the bad piece has no span, the good ones still do.
        assert_eq!(
            spans("p1 & (", today, &names()),
            vec![span(0, 2, SpanKind::Priority)]
        );
    }

    #[test]
    fn new_terms_match() {
        let mut daily = due(task("water"), "2026-10-19T17:00:00");
        if let Some(d) = daily.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(Recurrence::EveryNWeeks {
                n: 2,
                days: vec![0],
                anchor: d_anchor(),
            });
        }
        assert!(m("every 2 weeks", &daily) && !m("every 3 weeks", &daily));
        assert!(m("5pm", &daily) && !m("6pm", &daily) && !m("tomorrow 5pm", &daily));
        assert!(!m("streak", &daily));
        daily.streak_enabled = true;
        assert!(m("streak", &daily));
    }

    fn rep(mut t: Task, rule: Recurrence, until: Option<&str>) -> Task {
        if let Some(d) = t.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(rule);
            d.until = until.map(String::from);
        }
        t
    }

    #[test]
    fn dates_match_occurrences() {
        let daily = rep(due(task("a"), "2026-10-19"), Recurrence::Daily, None);
        for q in [
            "today",
            "tomorrow",
            "in 3 days",
            "next 7 days",
            "due: +5 days",
            "due after: +10 days",
        ] {
            assert!(m(q, &daily), "{q}");
        }
        let ends = rep(
            due(task("a"), "2026-10-19"),
            Recurrence::Daily,
            Some("2026-10-20"),
        );
        assert!(m("tomorrow", &ends));
        assert!(!m("in 3 days", &ends));
    }

    #[test]
    fn weekly_task_in_three_days() {
        let t = rep(
            due(task("a"), "2026-10-22"),
            Recurrence::Weekly(vec![3]),
            None,
        );
        assert!(m("in 3 days", &t));
        let mut c = ctx();
        c.today = d(2026, 10, 20);
        let e = parse("in 3 days", c.today, &names()).unwrap().remove(0);
        assert!(!matches(&e, &t, &c));
    }

    #[test]
    fn overdue_is_next_date_only() {
        assert!(m(
            "overdue",
            &rep(due(task("a"), "2026-10-17"), Recurrence::Daily, None)
        ));
        assert!(!m(
            "overdue",
            &rep(due(task("a"), "2026-10-19"), Recurrence::Daily, None)
        ));
    }

    #[test]
    fn repeat_terms_match_shape() {
        let t = rep(
            due(task("a"), "2026-10-22"),
            Recurrence::EveryNWeeks {
                n: 2,
                days: vec![3],
                anchor: d(2026, 10, 1),
            },
            Some("2026-12-31"),
        );
        assert!(m("every 2 weeks", &t));
        let w = rep(
            due(task("a"), "2026-10-19"),
            Recurrence::Weekly(vec![0, 2]),
            None,
        );
        assert!(m("every monday", &w));
    }

    #[test]
    fn streak_term() {
        let mut t = due(task("a"), "2026-10-19");
        assert!(!m("streak", &t));
        t.streak_enabled = true;
        assert!(m("streak", &t));
    }

    #[test]
    fn time_term() {
        let t = due(task("a"), "2026-10-20T17:00:00");
        assert!(m("tomorrow at 5pm", &t));
        assert!(!m("tomorrow at 6pm", &t));
    }

    fn d_anchor() -> NaiveDate {
        d(2026, 10, 19)
    }

    #[test]
    fn date_terms() {
        let t_today = due(task("a"), "2026-10-19");
        let t_tomorrow = due(task("b"), "2026-10-20T09:00:00");
        let t_overdue = due(task("c"), "2026-10-01");
        let undated = task("d");
        assert!(m("today", &t_today) && !m("today", &t_tomorrow) && !m("today", &undated));
        assert!(m("tomorrow", &t_tomorrow));
        assert!(m("overdue", &t_overdue) && !m("overdue", &t_today));
        assert!(m("no date", &undated) && !m("no date", &t_today));
        assert!(m("all", &undated));
    }

    #[test]
    fn priorities() {
        let mut t = task("x");
        t.priority = Priority::P1;
        assert!(m("p1", &t) && !m("p2", &t));
        let plain = task("y");
        assert!(m("p4", &plain), "no priority is p4");
    }

    #[test]
    fn project_section_label_case_insensitive() {
        let mut t = task("x");
        t.section_id = Some(Id::from("S-NEXT"));
        t.labels = vec!["Home".into(), "errands".into()];
        assert!(m("#work", &t) && m("##WORK", &t) && !m("#home", &t));
        assert!(m("/next up", &t) && !m("/later", &t));
        assert!(m("@home", &t) && m("@ERRANDS", &t) && !m("@office", &t));
    }

    #[test]
    fn precedence_and_binds_tighter_than_or() {
        let mut overdue_low = due(task("x"), "2026-10-01");
        overdue_low.priority = Priority::None;
        let today_low = due(task("y"), "2026-10-19");
        // today | (overdue & p1): the overdue low-priority task must NOT match.
        assert!(!m("today | overdue & p1", &overdue_low));
        assert!(m("today | overdue & p1", &today_low));
        // Parentheses change it: (today | overdue) & p4 matches both.
        assert!(m("(today | overdue) & p4", &overdue_low));
    }

    #[test]
    fn not_and_parentheses() {
        let t = due(task("x"), "2026-10-19");
        assert!(m("!no date", &t));
        assert!(!m("!today", &t));
        assert!(m("!(overdue | no date)", &t));
        assert!(m("!!today", &t));
    }

    #[test]
    fn comma_makes_groups() {
        let groups = parse("today, overdue,  @home", ctx().today, &names()).unwrap();
        assert_eq!(groups.len(), 3);
    }

    #[test]
    fn deadline_terms() {
        let mut t = task("report");
        t.deadline = Some("2026-10-21".into());
        let none = task("free");
        assert!(m("deadline: +2 days", &t) && !m("deadline: today", &t));
        assert!(
            m("deadline before: +3 days", &t) && !m("deadline before: +2 days", &t),
            "strict"
        );
        assert!(m("deadline after: today", &t) && !m("deadline after: 2026-10-21", &t));
        assert!(m("no deadline", &none) && !m("no deadline", &t));
        assert!(
            !m("deadline before: +30 days", &none),
            "no deadline never matches a comparison"
        );
        assert!(m("deadline before: +7 days & p4", &t));
    }

    #[test]
    fn search_matches_content_and_description() {
        let mut t = task("Buy Milk");
        t.description = "from the corner shop".into();
        assert!(m("search: milk", &t) && m("search: corner", &t) && !m("search: bread", &t));
        assert!(
            m("search: milk shop", &t),
            "every word, anywhere (same matcher as the Search view)"
        );
    }

    #[test]
    fn due_before_after_on() {
        let t = due(task("x"), "2026-10-22");
        assert!(m("due before: +7 days", &t));
        assert!(!m("due before: 2026-10-22", &t), "before is strict");
        assert!(m("due after: tomorrow", &t));
        assert!(!m("due after: 2026-10-22", &t), "after is strict");
        assert!(m("due: 2026-10-22", &t) && m("due: +3 days", &t));
        assert!(
            !m("due before: today", &task("undated")),
            "undated never matches a date comparison"
        );
        assert!(m("due after: -1 days", &due(task("y"), "2026-10-19")));
        assert!(m("due before: yesterday", &due(task("z"), "2026-10-17")));
    }

    #[test]
    fn next_n_days() {
        let in_six = due(task("x"), "2026-10-25");
        let in_seven = due(task("y"), "2026-10-26");
        let past = due(task("z"), "2026-10-18");
        assert!(m("7 days", &in_six) && !m("7 days", &in_seven) && !m("7 days", &past));
        assert!(m("next 7 days", &in_six));
        assert!(m("1 days", &due(task("t"), "2026-10-19")), "today counts");
    }

    #[test]
    fn recurring_no_labels_subtask() {
        let mut r = due(task("x"), "2026-10-19");
        if let Some(d) = r.due.as_mut() {
            d.is_recurring = true;
            d.recurrence = Some(Recurrence::Daily);
        }
        assert!(m("recurring", &r) && !m("recurring", &task("plain")));
        let mut labelled = task("l");
        labelled.labels = vec!["home".into()];
        assert!(m("no labels", &task("n")) && !m("no labels", &labelled));
        let mut child = task("c");
        child.parent_id = Some(Id::from("PARENT"));
        assert!(m("subtask", &child) && !m("subtask", &task("top")));
    }
}
