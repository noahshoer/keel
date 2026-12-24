# Apple's formatting in descriptions

Noah, trying #48 on the iPhone: "could I just use built in Apple formatting?" The add card showed `**bold**` with its stars.

**What iOS offers.** The edit menu's Format (Bold, Italic, Underline) comes from WebKit only where the content is richly editable (`WKContentViewInteraction.mm`, `isContentRichlyEditable`): a `contenteditable`, never a textarea. It has no lists or links.

**Decisions**

- Descriptions are edited in a rich text field, in the add card and the task view, and look the same while edited. They're still stored as Markdown, so search, import and what's saved already don't change, and a description isn't rewritten until it's edited.
- Bold and Italic come from Apple's menu (or Cmd/Ctrl+B, I). Underline and Strikethrough have no mark here: hidden on iOS, ignored everywhere.
- Bullets: `- ` makes one, Enter the next, `- ` in a bullet nests it, Enter in an empty one or Backspace at its start steps out.
- Marks typed by hand become formatting once something follows them, on Enter, or on leaving the field.
- Links stay as typed while editing, so an address can be changed. In the task view a description with a link shows it formatted, and opens it, until it's tapped.
- Paste takes text only, read as Markdown.
- Styles Markdown can't mark where they are (one digit in a number, part of an address) are dropped, never left as stray stars.

- [x] `markdown::read_for_editing`, `write`, `typed_marks`
- [x] `RichText`, in the add card and the task view
- [x] keel-ios `FormatMenu`
- [x] Simulator scenario `scripts/sim-checks/rich-description.js`
