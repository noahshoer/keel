# Markdown in task descriptions

Issue #48. Noah agreed to the first set: bold, italics, links and bullet lists. Headings, checklists, numbered lists, code and the rest stay plain text for now.

**What counts** (`keel_core::markdown`, tested in Rust)

- `**bold**` / `__bold__`, `*italic*` / `_italic_`, combined and nested, within one line. A `*` or `_` inside a word or a number (`snake_case`, `5*3*2`) or with spaces around it stays text.
- `[text](address)`, and an address typed on its own (`https://…`, `www.…`), without the punctuation after it. Only `http`, `https` and `mailto` open; anything else stays text.
- Lines starting with `- `, `* ` or `+ `, indented for sub-bullets.
- The stored description doesn't change: it's the text as typed, so search, import and old descriptions work as before. A description with none of the above draws exactly as it did.

**Where**

- Task view: shown formatted while it isn't being edited. A tap puts the cursor at the tapped place in the text as typed; leaving the field shows it formatted again. The field stays in the page underneath (keyboard and VoiceOver reach it, and iOS raises the keyboard inside the tap).
- List rows: the same one line, with bold and italics, bullets as `•`, and links as colored text (a tap on the row still opens the task).
- The add card shows what's typed, since the description there is always being edited.

**Links** open outside Keel, through the `open_link` command: `UIApplication.open` on iOS (keel-ios), the `open` crate on desktop. The command checks the address again with `markdown::opens`, so text in an import can't start anything else.

- [x] `keel_core::markdown`, wasm export, bindings
- [x] `open_link`
- [x] Task view and rows
- [x] Guide and AGENTS.md
