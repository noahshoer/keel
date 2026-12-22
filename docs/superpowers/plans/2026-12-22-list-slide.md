# Smoother list slide

Issue #35: the rows below a task that leaves a list should glide into its place, whatever made it leave.

**What jumped** (measured frame by frame at 390 px, mock data):

- Completing the last overdue task moved the rows below by up to 191 px in one frame. Its heading vanished with the reload, and since date groups were keyed by position (`day-0`, `day-1`), Today's group took Overdue's key and its cards were drawn again from nothing.
- A deleted, moved or re-dated task was gone in one frame (101 px).
- The gap after a completion closed in 0.18 s, then the heading and the Completed list moved after it.
- Completing the first search result switched off the whole results card.

**Decision:** animate real heights rather than drawn positions. The layout is always true, so rows can't overlap or be left behind however many go at once.

- [x] `keel-core`: a date group's key says what it is (`overdue`, `today`, the date).
- [x] `useSlides` keeps what went for a moment, inert and in its place, while it closes; `SlideList`, `SlideBox` and `SlideOne` draw cards, sub-task rows, headings, Completed rows and search results with it.
- [x] One pace: 0.32 s, easing in and out. The switch-off's gap uses it too.
- [x] The completion is saved as the row starts switching off, and the list reloads just before the gap closes, so the heading and the Completed list move with it. Going to another page during the switch-off no longer loses the completion.
- [x] A repeating task that stays on the page opens again with its next date instead of popping back.
- [x] Reduced motion: a row fades, and nothing slides.
- [x] A changed filter, sort, search or completed range redraws at once.

After: at most about 20 px in a frame in the same checks.

Not covered: deleting a section, and the editor opening and closing on desktop.
