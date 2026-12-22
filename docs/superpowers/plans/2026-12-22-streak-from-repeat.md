# Streak from Repeat in the task view (issue #37)

The add card offers a streak as soon as a task repeats. In the task view it was only in the ••• menu.

**Decisions**

- The Repeat menu (its row, and the date card's Repeat step) has a **Track streak** switch once the task repeats, between the next days and the choices. It saves at once and the menu stays open, so the repeat can still be changed. With no repeat there's nothing to track, so it isn't there.
- Choosing a repeat closes the menu, so a **+ Streak** pill then takes the "+ Repeat" pill's place, as the add card's Streak pill appears once a task repeats. One tap turns the streak on; its row, where the goal is, replaces the pill.
- A streak is one flag on the task and counts by the task's own repeat, so turning it on twice can't make a second. Both controls keep a goal that was set before.
- The add card keeps its own Streak pill and gets no switch.

**Steps**

- [x] `keel-core`: `field_layout` takes whether the task keeps a streak and gives `Missing::Streak` ("+ Streak") for a repeating task without one; bindings.
- [x] `RepeatChoices`: the switch, from `TypedRepeat.streak`, which only the task view gives.
- [x] `TaskView`: both turn it on or off through `setStreak`, then reload.
- [x] Guide: Streaks, "On a task you already have".

**Review of the Repeat menu** (Noah asked for one before merging)

- [x] The task's own repeat takes its preset's place in the choices; it used to move to the end once set.
- [x] The switch is set off from the choices by a line on desktop.
- [x] In the phone's sheet: the field's focus ring is inside it, where it isn't cut off, and one line, not two, sits under the calendar's Back.
- [x] On desktop the field's icon is the switch's size, so their texts line up, as does "No repeat yet" with the choices.
