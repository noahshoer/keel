# Suggest labels and projects while typing a title (issue #38)

## Intent

While a `#project` or `@label` is being typed in a task title, offer the existing
names that match, so a name can be finished with a tap or a key instead of being
spelled out (a misspelling silently becomes a new project or label).

## Approaches

For where the list sits on the phone:

- **A list above the add card** (picked): shows several names with their colors,
  reuses the pickers' placement. A long title shrinks to make room.
- Chips in the pill row: no extra height, but about three names at a time.
- A list at the cursor: covers the description and pills on a phone.

For multi-word labels (`@waiting on`), which quick add can't read:

- **Don't allow them** (picked): a label is one word, so every label can be
  typed and suggested.
- Teach quick add to read existing ones: more parser work to keep a kind of
  name Keel doesn't need.

## Label names

- Adding a label, or renaming one, to a name with spaces is refused, by the
  command and by every form, which says why.
- Labels that already have spaces keep working in the pickers and aren't
  renamed; they just aren't suggested.

## Behavior

- Where: the add card, "+ Add sub-task" (same component) and the task view title.
- The list opens on `#` or `@` at the start of a word, with all names for a bare
  sigil, and narrows as the caret's text changes. Project names may contain
  spaces; label names can't.
- Projects show the icons of the Project menu (`#`, or the Inbox's), labels
  their tag in their color.
- A match is the start of the name or of a later word in it; the name itself
  comes first, then names starting that way.
- It stays closed: with no match; for `#` after the title already has a project
  (the first one wins); for a phrase backspaced to plain text; and when the only
  match is exactly what's typed.
- Picking replaces the whole word with the sigil and the stored name, adds a
  space if none follows, and puts the caret after it. Other text doesn't move,
  and phrases kept as plain text stay plain.
- Desktop: Up / Down move, Enter or Tab pick, Escape dismisses. When the typed
  text already is a name, nothing is preselected, so Enter still saves.
- A dismissed list stays closed until a different `#` / `@` word is typed.
- Touch and pointer: tapping a row picks it; the field keeps focus and keyboard.

## Where the logic lives

- `keel-core` decides whether there's a suggestion at the caret, which names
  match and in what order, and what the title becomes when one is picked
  (exposed through `core-wasm`).
- `web/` owns the list, its placement, the highlighted row, keys and dismissal.

## Non-goals

`/section` suggestions, filter and search fields, creating a name from the list
(the save prompt already does that), fuzzy "did you mean" matching.

## Left to the builder

Row styling, how many rows before the list scrolls.
