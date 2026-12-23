//! The Markdown a description can have: bold, italics, links and bullet lists.
//!
//! The description is stored as typed. [`read`] says how to show it: its lines,
//! each cut into runs of one style, without the marks. Whatever isn't one of
//! those four stays text exactly as typed, so a plain description reads the
//! same with or without this module.
//!
//! While a description is edited its bold, italics and bullets show as such and
//! its links as typed, so their addresses can be changed: [`read_for_editing`]
//! gives those lines, [`write()`] turns them back into the stored text, and
//! [`typed_marks`] says when marks typed by hand become formatting.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

/// A description, ready to show.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Markdown {
    /// Whether there's any formatting; without it the text is shown as it is.
    pub formatted: bool,
    /// Its lines, in order, empty ones too.
    pub lines: Vec<MarkdownLine>,
}

/// One line of a description.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct MarkdownLine {
    /// How deep a bullet is nested, 0 at the left; `None` for a line that isn't one.
    pub bullet: Option<usize>,
    /// Its text; empty for an empty line.
    pub runs: Vec<MarkdownRun>,
}

/// A piece of a line in one style.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct MarkdownRun {
    /// The text, without marks.
    pub text: String,
    /// In bold.
    pub bold: bool,
    /// In italics.
    pub italic: bool,
    /// The address it opens.
    pub link: Option<String>,
    /// Where `text` starts in the description as a text field holds it
    /// (UTF-16 units, a line break as one). The run is the same characters there.
    pub at: usize,
}

/// Reads a description.
pub fn read(description: &str) -> Markdown {
    let lines = read_lines(description, Links::Read);
    let formatted = lines.iter().any(|l| {
        l.bullet.is_some()
            || l.runs
                .iter()
                .any(|r| r.bold || r.italic || r.link.is_some())
    });
    Markdown { formatted, lines }
}

/// A description's lines for the field it's edited in: as [`read`], but a link
/// is its text as typed, address and all.
pub fn read_for_editing(description: &str) -> Vec<MarkdownLine> {
    read_lines(description, Links::Typed)
}

/// The description these edited lines are stored as. A style Markdown can't
/// express where it is (on the middle digit of a number) is left out, and so
/// are bullets with nothing in them.
pub fn write(lines: &[MarkdownLine]) -> String {
    let mut out = Vec::new();
    for line in lines {
        let text = write_runs(&line.runs);
        match line.bullet {
            Some(_) if text.trim().is_empty() => {}
            Some(depth) => out.push(format!("{}- {}", "  ".repeat(depth), text.trim_start())),
            None => out.push(text),
        }
    }
    out.join("\n")
}

/// The line once the marks typed into it are read: `**a**` turns bold, a `- `
/// at its start a bullet (one deeper on a bullet). `None` when there are none.
pub fn typed_marks(line: &MarkdownLine) -> Option<MarkdownLine> {
    let text = write_runs(&line.runs);
    let mut read = read_for_editing(&text).into_iter().next()?;
    read.bullet = match (line.bullet, read.bullet) {
        (Some(depth), Some(_)) => Some(depth + 1),
        (depth, None) => depth,
        (None, new) => new,
    };
    let plain = |l: &MarkdownLine| l.runs.iter().map(|r| r.text.as_str()).collect::<String>();
    (read.bullet != line.bullet || plain(&read) != plain(line)).then_some(read)
}

/// What a link reads as.
#[derive(Clone, Copy, PartialEq)]
enum Links {
    /// Its text, opening its address.
    Read,
    /// What was typed, brackets and address too.
    Typed,
    /// Nothing special: inside a link's own text.
    Off,
}

fn read_lines(description: &str, links: Links) -> Vec<MarkdownLine> {
    let mut lines = Vec::new();
    // The indents of the bullets this one could be under.
    let mut indents: Vec<usize> = Vec::new();
    let mut at = 0;
    for line in description.split('\n') {
        let line = line.strip_suffix('\r').unwrap_or(line);
        let (bullet, text) = match bullet(line) {
            Some((indent, text)) => {
                // Under a bullet means at least two columns further in.
                while indents.last().is_some_and(|&above| indent < above + 2) {
                    indents.pop();
                }
                indents.push(indent);
                (Some(indents.len() - 1), text)
            }
            None => {
                if !line.trim().is_empty() {
                    indents.clear();
                }
                (None, line)
            }
        };
        let start = line.len() - text.len();
        let mut runs = Vec::new();
        for piece in inline(text, links) {
            let from = start + piece.start;
            runs.push(MarkdownRun {
                text: line[from..start + piece.end].to_string(),
                bold: piece.bold,
                italic: piece.italic,
                link: piece.link,
                at: at + utf16_len(&line[..from]),
            });
        }
        at += utf16_len(line) + 1;
        lines.push(MarkdownLine { bullet, runs });
    }
    lines
}

/// Whether Keel opens this address: a web page or an email address, never a
/// file or another app.
pub fn opens(address: &str) -> bool {
    if address.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return false;
    }
    match address.split_once(':') {
        Some((scheme, rest)) if is_web(scheme) => rest
            .strip_prefix("//")
            .is_some_and(|host| host.starts_with(|c: char| c.is_alphanumeric() || c == '[')),
        Some((scheme, rest)) => scheme.eq_ignore_ascii_case("mailto") && rest.contains('@'),
        None => false,
    }
}

fn is_web(scheme: &str) -> bool {
    scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https")
}

fn utf16_len(s: &str) -> usize {
    s.encode_utf16().count()
}

/// A bullet line's indent (in columns) and its text.
fn bullet(line: &str) -> Option<(usize, &str)> {
    let rest = line.trim_start_matches([' ', '\t']);
    let indent = line[..line.len() - rest.len()]
        .chars()
        .map(|c| if c == '\t' { 4 } else { 1 })
        .sum();
    let after = rest.strip_prefix(['-', '*', '+'])?;
    let text = after.trim_start_matches([' ', '\t']);
    (text.len() < after.len() && !text.trim().is_empty()).then_some((indent, text))
}

/// Part of a line (byte range) in one style.
#[derive(Clone, Debug)]
struct Piece {
    start: usize,
    end: usize,
    bold: bool,
    italic: bool,
    link: Option<String>,
}

/// A line's parts while its `*` and `_` are being paired.
struct Item {
    piece: Piece,
    marks: Option<Marks>,
}

/// A run of `*` or `_`.
struct Marks {
    ch: char,
    /// How many there were, before any were paired.
    count: usize,
    opens: bool,
    closes: bool,
}

/// Cuts `text` into pieces, dropping the marks.
fn inline(text: &str, links: Links) -> Vec<Piece> {
    let mut items = cut(text, links);
    pair(&mut items);
    let mut out: Vec<Piece> = Vec::new();
    for Item { piece, .. } in items {
        if piece.start == piece.end {
            continue;
        }
        match out.last_mut() {
            Some(last)
                if last.end == piece.start
                    && (last.bold, last.italic, &last.link)
                        == (piece.bold, piece.italic, &piece.link) =>
            {
                last.end = piece.end;
            }
            _ => out.push(piece),
        }
    }
    out
}

/// Cuts a line into text, links and runs of marks.
fn cut(text: &str, links: Links) -> Vec<Item> {
    let mut items = Vec::new();
    let plain = |start: usize, end: usize| Piece {
        start,
        end,
        bold: false,
        italic: false,
        link: None,
    };
    let squares = closings(text, '[', ']');
    let rounds = closings(text, '(', ')');
    let mut from = 0;
    let mut i = 0;
    let mut before: Option<char> = None;
    while let Some(c) = text[i..].chars().next() {
        let mut end = i + c.len_utf8();
        let mut found = Vec::new();
        if links != Links::Off && c == '[' {
            if let Some((label, address, close)) = written_link(text, i, &squares, &rounds) {
                end = close;
                if links == Links::Typed {
                    found.push(Item {
                        piece: plain(i, close),
                        marks: None,
                    });
                }
                let inner = match links {
                    Links::Read => inline(&text[label.0..label.1], Links::Off),
                    _ => Vec::new(),
                };
                for mut piece in inner {
                    piece.start += label.0;
                    piece.end += label.0;
                    piece.link = Some(address.clone());
                    found.push(Item { piece, marks: None });
                }
            }
        } else if links != Links::Off && !before.is_some_and(char::is_alphanumeric) {
            if let Some((address, close)) = bare_link(text, i) {
                end = close;
                let mut piece = plain(i, close);
                piece.link = (links == Links::Read).then_some(address);
                found.push(Item { piece, marks: None });
            }
        }
        if found.is_empty() && matches!(c, '*' | '_') {
            end = text.len() - text[i..].trim_start_matches(c).len();
            let (opens, closes) = sides(c, before, text[end..].chars().next());
            found.push(Item {
                piece: plain(i, end),
                marks: Some(Marks {
                    ch: c,
                    count: end - i,
                    opens,
                    closes,
                }),
            });
        }
        if !found.is_empty() {
            items.push(Item {
                piece: plain(from, i),
                marks: None,
            });
            items.append(&mut found);
            from = end;
        }
        before = text[..end].chars().next_back();
        i = end;
    }
    items.push(Item {
        piece: plain(from, text.len()),
        marks: None,
    });
    items
}

/// Whether marks between these two characters can open and close emphasis
/// (CommonMark's rule, except that a `*` between two digits is text too, so
/// `5*3*2` keeps its stars).
fn sides(mark: char, before: Option<char>, after: Option<char>) -> (bool, bool) {
    let space = |c: Option<char>| c.is_none_or(char::is_whitespace);
    let word = |c: Option<char>| c.is_some_and(char::is_alphanumeric);
    let digit = |c: Option<char>| c.is_some_and(|c| c.is_ascii_digit());
    let left = !space(after) && (word(after) || !word(before));
    let right = !space(before) && (word(before) || !word(after));
    if mark == '_' {
        (
            left && (!right || !word(before)),
            right && (!left || !word(after)),
        )
    } else if digit(before) && digit(after) {
        (false, false)
    } else {
        (left, right)
    }
}

/// Pairs the marks, styles what's between them and takes the used ones out
/// (CommonMark's "process emphasis"). Marks left over stay text.
fn pair(items: &mut [Item]) {
    let mut open: Vec<usize> = Vec::new();
    for close in 0..items.len() {
        let Some((ch, count, opens, closes)) = items[close]
            .marks
            .as_ref()
            .map(|m| (m.ch, m.count, m.opens, m.closes))
        else {
            continue;
        };
        while closes && items[close].piece.start < items[close].piece.end {
            let matching = open.iter().rposition(|&o| {
                items[o].marks.as_ref().is_some_and(|m| {
                    // A run that could go either way only pairs when the
                    // lengths can't be mistaken for another nesting.
                    let unsure = (m.closes || opens)
                        && (m.count + count) % 3 == 0
                        && (m.count % 3 != 0 || count % 3 != 0);
                    m.ch == ch && !unsure
                })
            });
            let Some(position) = matching else { break };
            let opener = open[position];
            let left = items[opener].piece.end - items[opener].piece.start;
            let here = items[close].piece.end - items[close].piece.start;
            let used = if left >= 2 && here >= 2 { 2 } else { 1 };
            for item in &mut items[opener + 1..close] {
                item.piece.bold |= used == 2;
                item.piece.italic |= used == 1;
            }
            items[opener].piece.end -= used;
            items[close].piece.start += used;
            // Marks in between can't pair across this one any more.
            open.truncate(if left == used { position } else { position + 1 });
        }
        if opens && items[close].piece.start < items[close].piece.end {
            open.push(close);
        }
    }
}

/// `[label](address)` starting at `at`: the label's range, the address, and
/// where the whole ends.
fn written_link(
    text: &str,
    at: usize,
    squares: &HashMap<usize, usize>,
    rounds: &HashMap<usize, usize>,
) -> Option<((usize, usize), String, usize)> {
    let label = (at + 1, *squares.get(&at)?);
    if text[label.0..label.1].trim().is_empty() {
        return None;
    }
    let paren = label.1 + 1;
    let end = *rounds.get(&paren)?;
    let typed = text[paren + 1..end].trim();
    let address = if starts_with_www(typed) {
        format!("https://{typed}")
    } else {
        typed.to_string()
    };
    opens(&address).then_some((label, address, end + 1))
}

/// Where each `open` bracket closes, by where it is. Found once per line, so a
/// line of brackets stays quick to read.
fn closings(text: &str, open: char, close: char) -> HashMap<usize, usize> {
    let mut waiting = Vec::new();
    let mut ends = HashMap::new();
    for (i, c) in text.char_indices() {
        if c == open {
            waiting.push(i);
        } else if c == close {
            if let Some(at) = waiting.pop() {
                ends.insert(at, i);
            }
        }
    }
    ends
}

/// An address typed on its own at `at`, and where it ends.
fn bare_link(text: &str, at: usize) -> Option<(String, usize)> {
    let rest = &text[at..];
    let web = ["http://", "https://"].iter().any(|p| starts_with(rest, p));
    if !web && !starts_with_www(rest) {
        return None;
    }
    let mut address = rest
        .split(|c: char| c.is_whitespace() || matches!(c, '<' | '>' | '"'))
        .next()?;
    // The punctuation around an address isn't part of it.
    while let Some(last) = address.chars().next_back() {
        let extra = match last {
            ')' => address.matches(')').count() > address.matches('(').count(),
            ']' => address.matches(']').count() > address.matches('[').count(),
            _ => matches!(
                last,
                '.' | ',' | ';' | ':' | '!' | '?' | '\'' | '*' | '_' | '~' | '’' | '”' | '…'
            ),
        };
        if !extra {
            break;
        }
        address = &address[..address.len() - last.len_utf8()];
    }
    let target = if web {
        address.to_string()
    } else if starts_with_www(address) {
        format!("https://{address}")
    } else {
        return None;
    };
    opens(&target).then_some((target, at + address.len()))
}

fn starts_with(text: &str, prefix: &str) -> bool {
    text.get(..prefix.len())
        .is_some_and(|start| start.eq_ignore_ascii_case(prefix))
}

/// `www.` and at least a letter after it.
fn starts_with_www(text: &str) -> bool {
    starts_with(text, "www.") && text[4..].starts_with(char::is_alphanumeric)
}

/// A character of an edited line, with its styles: bold, italic.
type Styled = (char, [bool; 2]);

/// An edited line's text with its marks.
fn write_runs(runs: &[MarkdownRun]) -> String {
    let mut wanted: Vec<Styled> = runs
        .iter()
        .flat_map(|r| r.text.chars().map(|c| (c, [r.bold, r.italic])))
        .collect();
    // Marks don't take a space on their inner side, so the spaces at either
    // end of a styled stretch go outside it.
    for style in 0..2 {
        for backwards in [false, true] {
            let mut inside = false;
            let mut trim = |at: usize| {
                let (c, styles) = &mut wanted[at];
                styles[style] &= inside || !c.is_whitespace();
                inside = styles[style];
            };
            if backwards {
                (0..runs_len(runs)).rev().for_each(&mut trim);
            } else {
                (0..runs_len(runs)).for_each(&mut trim);
            }
        }
    }
    if let Some(text) = marked(&wanted) {
        return text;
    }
    // Styles that overlap can't nest, but words can carry them one by one.
    let mut apart = wanted.clone();
    let mut start = 0;
    while start < apart.len() {
        let space = |w: &&Styled| w.0.is_whitespace();
        let len = wanted[start..].iter().take_while(space).count();
        let next = wanted.get(start + len).map(|w| w.1);
        if len > 0 && start > 0 && next != Some(wanted[start - 1].1) {
            for w in &mut apart[start..start + len] {
                w.1 = [false; 2];
            }
        }
        start += len + 1;
    }
    if let Some(text) = marked(&apart) {
        return text;
    }
    // Some style doesn't survive: keep those that do, one stretch at a time.
    let mut kept: Vec<Styled> = wanted.iter().map(|&(c, _)| (c, [false; 2])).collect();
    let mut text: String = kept.iter().map(|&(c, _)| c).collect();
    let mut start = 0;
    while start < wanted.len() {
        let styles = wanted[start].1;
        let len = wanted[start..].iter().take_while(|w| w.1 == styles).count();
        for style in (0..2).filter(|&s| styles[s]) {
            let before = kept.clone();
            for k in &mut kept[start..start + len] {
                k.1[style] = true;
            }
            match marked(&kept) {
                Some(with) => text = with,
                None => kept = before,
            }
        }
        start += len;
    }
    text
}

fn runs_len(runs: &[MarkdownRun]) -> usize {
    runs.iter().map(|r| r.text.chars().count()).sum()
}

/// The text with marks for its styles, if it reads back with them.
fn marked(wanted: &[Styled]) -> Option<String> {
    // `_` tells italics from bold where the two touch.
    ["*", "_"]
        .iter()
        .find_map(|italic| marked_with(wanted, ["**", italic]))
}

fn marked_with(wanted: &[Styled], marks: [&str; 2]) -> Option<String> {
    let mut out = String::new();
    // Where each character went, and which bytes are marks.
    let mut places = Vec::new();
    let mut added = Vec::new();
    let mut open: Vec<usize> = Vec::new();
    let end_of = |style: usize, from: usize| {
        let on = wanted[from..].iter().take_while(|w| w.1[style]).count();
        from + on
    };
    let mut put = |out: &mut String, style: usize| {
        added.push(out.len());
        out.push_str(marks[style]);
    };
    for i in 0..=wanted.len() {
        let styles = wanted.get(i).map_or([false; 2], |w| w.1);
        // Closing one closes what was opened inside it.
        while open.iter().any(|&s| !styles[s]) {
            if let Some(style) = open.pop() {
                put(&mut out, style);
            }
        }
        // What goes on longest goes outside.
        let mut starting: Vec<usize> = (0..2)
            .filter(|&s| styles[s] && !open.contains(&s))
            .collect();
        starting.sort_by_key(|&s| std::cmp::Reverse(end_of(s, i)));
        for style in starting {
            put(&mut out, style);
            open.push(style);
        }
        if let Some((c, _)) = wanted.get(i) {
            places.push(out.len());
            out.push(*c);
        }
    }
    // Marks the text already had may style some of it, or go themselves.
    let plain: String = wanted.iter().map(|w| w.0).collect();
    let before = inline(&plain, Links::Typed);
    let after = inline(&out, Links::Typed);
    let mut read = places.iter().zip(plain.char_indices()).zip(wanted);
    let right = read.all(|((&place, (typed, _)), (_, styles))| {
        match (piece_at(&after, place), piece_at(&before, typed)) {
            (Some(p), typed) => (0..2).all(|s| {
                let had = typed.is_some_and(|t| [t.bold, t.italic][s]);
                [p.bold, p.italic][s] == (styles[s] || had)
            }),
            (None, typed) => typed.is_none(),
        }
    });
    let gone = added.iter().all(|&mark| piece_at(&after, mark).is_none());
    (right && gone).then_some(out)
}

/// The piece the byte at `place` is in; `None` for a mark.
fn piece_at(pieces: &[Piece], place: usize) -> Option<&Piece> {
    let i = pieces.partition_point(|p| p.end <= place);
    pieces.get(i).filter(|p| p.start <= place)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The text back with its styles as tags, bullets as `•` per level.
    fn show(text: &str) -> String {
        let md = read(text);
        // Every run is where it says it is.
        let units: Vec<u16> = text.replace("\r\n", "\n").encode_utf16().collect();
        for run in md.lines.iter().flat_map(|l| &l.runs) {
            let there = &units[run.at..run.at + utf16_len(&run.text)];
            assert_eq!(String::from_utf16_lossy(there), run.text, "in {text:?}");
        }
        let line = |l: &MarkdownLine| {
            let mut out = l.bullet.map_or(String::new(), |d| "•".repeat(d + 1));
            for r in &l.runs {
                let mut s = r.text.clone();
                if r.italic {
                    s = format!("<i>{s}</i>");
                }
                if r.bold {
                    s = format!("<b>{s}</b>");
                }
                if let Some(link) = &r.link {
                    s = format!("<{link}|{s}>");
                }
                out += &s;
            }
            out
        };
        md.lines.iter().map(line).collect::<Vec<_>>().join("\n")
    }

    fn stays(text: &str) {
        assert_eq!(show(text), text);
        assert!(!read(text).formatted, "{text:?}");
    }

    #[test]
    fn bold_and_italics() {
        assert_eq!(show("a **b c** d"), "a <b>b c</b> d");
        assert_eq!(show("__b__ _i_ *i*"), "<b>b</b> <i>i</i> <i>i</i>");
        assert_eq!(show("***both***"), "<b><i>both</i></b>");
        assert_eq!(
            show("**b *both* b**"),
            "<b>b </b><b><i>both</i></b><b> b</b>"
        );
        assert_eq!(show("*i **both***"), "<i>i </i><b><i>both</i></b>");
        assert_eq!(show("(**b**), \"*i*\"."), "(<b>b</b>), \"<i>i</i>\".");
        assert_eq!(show("**重要**です"), "<b>重要</b>です");
        assert!(read("a **b**").formatted);
    }

    #[test]
    fn unpaired_marks_stay_text() {
        for text in [
            "2 * 3 * 4",
            "5*3*2 = 30",
            "snake_case_name and __init",
            "**not closed",
            "a* b*",
            "* ",
            "**",
            "****",
            "see note *",
            "**one line\nto the next**",
        ] {
            stays(text);
        }
        assert_eq!(show("**a*"), "*<i>a</i>");
        assert_eq!(show("*a **b*"), "*a *<i>b</i>");
    }

    #[test]
    fn written_links() {
        assert_eq!(
            show("See [the *docs*](https://a.com/x_(y)) now"),
            "See <https://a.com/x_(y)|the ><https://a.com/x_(y)|<i>docs</i>> now"
        );
        assert_eq!(show("**[a](www.b.com)**"), "<https://www.b.com|<b>a</b>>");
        assert_eq!(show("[me](mailto:a@b.com)"), "<mailto:a@b.com|me>");
        for text in [
            "[x]",
            "[x] (see a.com)",
            "[ ](x)",
            "array[0](1)",
            "[a](file:///etc/passwd)",
            "[a](javascript:alert(1))",
            "[a](shortcuts://run)",
        ] {
            stays(text);
        }
    }

    #[test]
    fn typed_addresses() {
        assert_eq!(
            show("Go to https://a.com/b_c_d?x=1*2, then"),
            "Go to <https://a.com/b_c_d?x=1*2|https://a.com/b_c_d?x=1*2>, then"
        );
        assert_eq!(
            show("(https://a.com/x_(y))"),
            "(<https://a.com/x_(y)|https://a.com/x_(y)>)"
        );
        assert_eq!(
            show("**https://a.com**"),
            "<https://a.com|<b>https://a.com</b>>"
        );
        assert_eq!(show("www.a.com."), "<https://www.a.com|www.a.com>.");
        assert_eq!(show("🎉 HTTPS://A.com"), "🎉 <HTTPS://A.com|HTTPS://A.com>");
        for text in [
            "https://",
            "www.",
            "xhttps://a.com",
            "http://...",
            "a@b.com",
        ] {
            stays(text);
        }
    }

    #[test]
    fn bullets() {
        assert_eq!(
            show("Buy:\n- milk\n* **eggs**\n+ tea"),
            "Buy:\n•milk\n•<b>eggs</b>\n•tea"
        );
        assert_eq!(
            show("- a\n  - b\n\t- c\n    - d\n - e\n\n  - f\ntext\n  - g"),
            "•a\n••b\n•••c\n•••d\n•e\n\n•f\ntext\n•g"
        );
        for text in [
            "-milk",
            "-",
            "- ",
            "2 - 1",
            "1. one",
            "• milk",
            "-5 degrees",
        ] {
            stays(text);
        }
    }

    #[test]
    fn plain_text_keeps_every_character() {
        stays("");
        stays("Passport,\n\n  charger  \n\tkeys # not a heading\n> or a quote `x`");
        assert_eq!(show("a\r\n**b**\r\nc"), "a\n<b>b</b>\nc");
    }

    #[test]
    fn a_long_description_of_marks_reads_quickly() {
        for piece in ["*a ", "a* ", "_a_ *", "[", "[a](", "**a* ", "https://a)"] {
            let started = std::time::Instant::now();
            read(&piece.repeat(1_000));
            let took = started.elapsed();
            assert!(took.as_secs() < 3, "{piece:?}: {took:?}");
        }
    }

    #[test]
    fn only_web_and_email_addresses_open() {
        for ok in [
            "https://a.com",
            "HTTP://a",
            "mailto:a@b.com",
            "http://[::1]/",
        ] {
            assert!(opens(ok), "{ok}");
        }
        for no in [
            "",
            "a.com",
            "file:///c:/x.exe",
            "C:\\x.exe",
            "https:a",
            "https://",
            "https://a b",
            "https://a\n",
            "mailto:",
        ] {
            assert!(!opens(no), "{no}");
        }
    }

    /// Runs from `<b>` / `<i>` text.
    fn runs(tagged: &str) -> Vec<MarkdownRun> {
        let mut out = Vec::new();
        let (mut bold, mut italic) = (false, false);
        for part in tagged.split_inclusive('>') {
            let (text, tag) = part.split_once('<').unwrap_or((part, ""));
            if !text.is_empty() {
                out.push(MarkdownRun {
                    text: text.into(),
                    bold,
                    italic,
                    link: None,
                    at: 0,
                });
            }
            match tag {
                "b>" => bold = true,
                "/b>" => bold = false,
                "i>" => italic = true,
                "/i>" => italic = false,
                _ => {}
            }
        }
        out
    }

    fn line(bullet: Option<usize>, tagged: &str) -> MarkdownLine {
        MarkdownLine {
            bullet,
            runs: runs(tagged),
        }
    }

    #[test]
    fn styles_are_written_as_marks_that_read_back() {
        for (tagged, written) in [
            ("a <b>b c</b> d", "a **b c** d"),
            ("<b>a </b>b", "**a** b"),
            ("a<i> b </i>c", "a *b* c"),
            ("<b> </b>", " "),
            (
                "un<b>frigging</b>ly and <i>half</i>way",
                "un**frigging**ly and *half*way",
            ),
            ("<b>a <i>b</i> c</b>", "**a *b* c**"),
            ("<i>a <b>b</b></i>", "*a **b***"),
            ("<b><i>both</i></b>", "***both***"),
            ("<b>a</b><i>b</i>", "**a***b*"),
            (
                "<b>see [a](https://a.com)</b>",
                "**see [a](https://a.com)**",
            ),
            ("2 * 3 snake_case", "2 * 3 snake_case"),
            // Not in the middle of a number or an address; the rest stays.
            ("1<b>2</b>3 <b>four</b>", "123 **four**"),
            ("https://a.com/<b>x</b>y <i>z</i>", "https://a.com/xy *z*"),
        ] {
            assert_eq!(write(&[line(None, tagged)]), written, "{tagged}");
        }
    }

    /// Each character that isn't a space with its styles.
    fn styles(line: &MarkdownLine) -> Vec<(char, bool, bool)> {
        let mut out = Vec::new();
        for r in &line.runs {
            let chars = r.text.chars().filter(|c| !c.is_whitespace());
            out.extend(chars.map(|c| (c, r.bold, r.italic)));
        }
        out
    }

    #[test]
    fn every_mix_of_styles_keeps_its_text() {
        // Four pieces, each plain, bold, italic or both, touching or spaced.
        let touching = ["ab", "cd", "ef", "gh"];
        let spaced = ["ab ", "cd ", "ef ", "gh"];
        for text in [touching, spaced, ["1", "2.", "(", "x)"]] {
            let mut exact = 0;
            for mix in 0..256usize {
                let runs = (0..4)
                    .map(|i| MarkdownRun {
                        text: text[i].into(),
                        bold: (mix >> (2 * i)) & 1 == 1,
                        italic: (mix >> (2 * i)) & 2 == 2,
                        link: None,
                        at: 0,
                    })
                    .collect();
                let line = MarkdownLine { bullet: None, runs };
                let read = read_for_editing(&write(std::slice::from_ref(&line)));
                let back: String = read[0].runs.iter().map(|r| r.text.as_str()).collect();
                assert_eq!(back, text.concat(), "{mix}");
                // Never a style that wasn't there.
                for (got, want) in styles(&read[0]).iter().zip(styles(&line)) {
                    assert!(got.1 <= want.1 && got.2 <= want.2, "{mix} {text:?}");
                }
                exact += usize::from(styles(&read[0]) == styles(&line));
            }
            println!("{text:?}: {exact} of 256 kept every style");
            if text == spaced {
                assert_eq!(exact, 256);
            }
        }
    }

    #[test]
    fn bullets_are_written_with_their_depth() {
        let lines = [
            line(None, "Buy"),
            line(Some(0), "<b>milk</b>"),
            line(Some(1), "oat"),
            line(Some(0), ""),
            line(None, ""),
            line(None, "end"),
        ];
        assert_eq!(write(&lines), "Buy\n- **milk**\n  - oat\n\nend");
    }

    #[test]
    fn a_description_opened_for_editing_shows_links_as_typed() {
        let text = "**b** [a *c*](https://a.com/b_c)\n- https://a.com/_x_\n\n  plain ";
        let lines = read_for_editing(text);
        assert_eq!(lines[0].runs[1].text, " [a *c*](https://a.com/b_c)");
        assert_eq!(lines[1].bullet, Some(0));
        assert!(lines.iter().flat_map(|l| &l.runs).all(|r| r.link.is_none()));
        assert_eq!(write(&lines), text);
        assert_eq!(write(&read_for_editing("")), "");
    }

    #[test]
    fn marks_typed_by_hand_become_formatting() {
        assert_eq!(typed_marks(&line(None, "milk")), None);
        assert_eq!(typed_marks(&line(None, "<b>milk </b>")), None);
        assert_eq!(typed_marks(&line(None, "- ")), None);
        let bold = typed_marks(&line(None, "a **b** ")).unwrap();
        assert_eq!(bold.runs[1].text, "b");
        assert!(bold.runs[1].bold);
        let bullet = typed_marks(&line(None, "- <b>m</b>")).unwrap();
        assert_eq!(
            (bullet.bullet, bullet.runs[0].text.as_str()),
            (Some(0), "m")
        );
        assert!(bullet.runs[0].bold);
        assert_eq!(typed_marks(&line(Some(1), "- m")).unwrap().bullet, Some(2));
        assert_eq!(typed_marks(&line(Some(1), "*m* ")).unwrap().bullet, Some(1));
        assert_eq!(typed_marks(&line(None, "[a](https://a.com) ")), None);
    }
}
