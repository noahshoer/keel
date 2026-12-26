# Postponed tasks zap away

Noah: a postponed task should leave the way a completed one does, and vertically if it should look different.

**Decision:** the same switch-off, turned upright. The row is squashed from the sides to a standing line, which shrinks to a dot, at the completion's pace (`OFF_MS`), so the two can be told apart.

- [x] `saveEdit` remembers the task whose date it changed (`lists/postponed.ts`), so the scheduler, the long-press menu and the task view all count.
- [x] `useSlide` zaps that row (`data-zap` in `app.css`) only when the reload takes it off the list, with its whole card when completing it would. One that stays on the page (a project, say) just shows its new date.
- [x] What comes and goes with it (an emptied heading, the task's row under its new day) waits for the gap to start closing, so it all moves together.
- [x] Undo, deleting and moving slide as before. Reduced motion fades.

Any new date counts, an earlier one or none too: whether a date is "later" isn't the screen's to decide.
