// Whether the field pickers draw as sheets: the task view says so on the
// phone layout, so a picker opens as a sheet over the view instead of a
// popover over its title (HIG step 10). The task editor sets it back to
// false, so the add card's and the sub-task editor's pickers stay above the
// keyboard. Each picker closes itself (its `setOpen(null)`), either way.
import { createContext } from "react";

export const PickerHost = createContext(false);
