# Add Task: fields in Shortcuts, and a widget that always opens the card

Noah (Jan 1): the Add Task widget should open Keel with the add card up, and a shortcut should be able to set the project, priority, due date and so on.

**Add Task's fields**
- Optional: Project, Date, Time, Repeat, Priority, Deadline, Labels, Description. Shortcuts made before keep working, since only the text is required.
- The text is still read as quick add. A field is applied as the add card's pick (`editor::apply_pick`), so it takes the same phrase out of the title. Unlike in the card, a date keeps a typed repeat and its streak, which start from it: nobody is there to see them go.
- A repeat is words, read as the Repeat menu reads them.
- A project, label or repeat Keel can't use is an error, and nothing is added.
- Reminders and sections have no field.

**The widget**
- It already asked for the card, and did open it in the simulator. Not reproduced: the phone wasn't at hand.
- The likely cause is in the code: reading the request also cleared it. iOS freezes the page with Keel in the background, which a simulator doesn't do the same way. An answer lost while the page wakes was lost for good, and Tauri then sends the command a second time, which found nothing.
- Now reading leaves it (`open_request`), the page says when it has opened it (`open_request_done`), and until then Rust tells it again every half second, for 10 seconds.

**To check on an iPhone**
- [ ] The Add Task widget and control, with Keel just used, in the background for a while, and closed.
- [ ] Each field, set and with Ask Each Time; a text handed to Project.
- [ ] A shortcut made before this still runs.
