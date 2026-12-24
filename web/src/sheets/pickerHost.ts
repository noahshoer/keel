// Where the field pickers draw. Whether as sheets: the task view says so on the
// phone layout, so a picker opens as a sheet over the view instead of a
// popover over its title (HIG step 10). The task editor sets it back to
// false, so the add card's and the sub-task editor's pickers stay above the
// keyboard. With an anchor, a popover hangs from that instead of from the
// picker's own button (a task row's Schedule). Each picker closes itself (its
// `setOpen(null)`), either way.
import { createContext, type RefObject } from "react";

export const PickerHost = createContext<boolean | { anchor: RefObject<HTMLElement | null> }>(false);
