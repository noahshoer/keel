//! The Markdown a description can have: bold, italics, links and bullet lists.
//!
//! The description is stored as typed. [`read`] says how to show it: its lines,
//! each cut into runs of one style, without the marks. Whatever isn't one of
//! those four stays text exactly as typed, so a plain description reads the
//! same with or without this module.

use std::collections::HashMap;

use serde::Serialize;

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
#[derive(Clone, Debug, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct MarkdownLine {
    /// How deep a bullet is nested, 0 at the left; `None` for a line that isn't one.
    pub bullet: Option<usize>,
    /// Its text; empty for an empty line.
    pub runs: Vec<MarkdownRun>,
}

/// A piece of a line in one style.
#[derive(Clone, Debug, PartialEq, Serialize)]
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
        for piece in inline(text, true) {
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
    let formatted = lines.iter().any(|l| {
        l.bullet.is_some()
            || l.runs
                .iter()
                .any(|r| r.bold || r.italic || r.link.is_some())
    });
    Markdown { formatted, lines }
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

/// Cuts `text` into pieces, dropping the marks. `links` is off inside a link's
/// own text.
fn inline(text: &str, links: bool) -> Vec<Piece> {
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
fn cut(text: &str, links: bool) -> Vec<Item> {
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
        if links && c == '[' {
            if let Some((label, address, close)) = written_link(text, i, &squares, &rounds) {
                end = close;
                for mut piece in inline(&text[label.0..label.1], false) {
                    piece.start += label.0;
                    piece.end += label.0;
                    piece.link = Some(address.clone());
                    found.push(Item { piece, marks: None });
                }
            }
        } else if links && !before.is_some_and(char::is_alphanumeric) {
            if let Some((address, close)) = bare_link(text, i) {
                end = close;
                let mut piece = plain(i, close);
                piece.link = Some(address);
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
/// (CommonMark's rule, except that a `*` between two ASCII letters or digits is
/// text too, so `5*3*2` keeps its stars).
fn sides(mark: char, before: Option<char>, after: Option<char>) -> (bool, bool) {
    let space = |c: Option<char>| c.is_none_or(char::is_whitespace);
    let word = |c: Option<char>| c.is_some_and(char::is_alphanumeric);
    let ascii = |c: Option<char>| c.is_some_and(|c| c.is_ascii_alphanumeric());
    let left = !space(after) && (word(after) || !word(before));
    let right = !space(before) && (word(before) || !word(after));
    if mark == '_' {
        (
            left && (!right || !word(before)),
            right && (!left || !word(after)),
        )
    } else if ascii(before) && ascii(after) {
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
}
