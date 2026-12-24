# Swiping left opens the scheduler

Noah, after trying the row swipes on the iPhone: "update tomorrow to pull up the scheduler which looks like the schedule page, with an option for postponing to next occurrence". This replaces the one-step postpone of `2026-12-23-row-swipe.md`.

## Decisions (Claude's defaults; Noah can change them)

- **The same picker, not a copy:** the task view's Date picker with its quick choices, calendar, Time and Repeat.
- **Next occurrence** is only for a repeating task: the first day it repeats on after today and after the occurrence it's on. A moved occurrence counts as its own day, so it never skips onto the one it stands in for. It's left out when the repeat ends before then.
- **Saved as it closes**, however it closes, in one change. Saving each pick would move the row, and the picker with it, mid-choice. Closed without a pick, nothing is saved.
- **Undo and the streak question stay.** Skipping an occurrence resets a running streak, as any move does.
- **Schedule… replaces Postpone** in the long-press menu, so both ways do the same.
- The row springs back as the scheduler opens (the swipe's motion is the row-swipe work's).

## Phone check

- The sheet coming up as the row settles, under a real finger.
- The Repeat step's typed field with the keyboard up.
