# Add Task asks for the project, due date and priority

Noah (Jan 1, evening): the action should be like Todoist's Create Task, and both Siri and a run of the shortcut should ask for the project, due date and priority. All the fields stay for someone building a shortcut.

- The action reads "Add Task Name in Project", with the other fields under it. New: Section, which Todoist's has.
- After the task's name, it asks for the project, when it's due and the priority, in that order, each only if neither the name nor a field says it (`spoken::add_asks`). With only the Inbox, no project is asked for.
- The due date is asked for in words, read as quick add, so one answer can hold a date, a time and a repeat, or "no date". A date picker has no way to say there is none. An answer Keel can't read is asked again, twice; then the task is added without a date, and the answer says so.
- The words need a parameter of their own, since iOS only asks for one that's in the action ("Due in Words"). The Due Date, Time and Repeat fields win over it.
- "Ask for What's Missing" turns the questions off, for automations. It's on by default.

**To check**
- [x] Simulator (iPhone 17, iOS 26.1, Jan 1): the action's layout; a run with nothing set, with a name that says part of it, with "no date" and an empty answer, with an unreadable date, canceled halfway; every field set; asking turned off.
- [x] Labels: a tap offers the labels to choose from, as in Todoist's.
- [ ] Simulator: after three unreadable dates the task is saved without one. Siri doesn't open there.
- [ ] iPhone: Siri asks each question by voice and takes a spoken project, date and priority.
