// The task that was just given a new date (`saveEdit`, so from the scheduler or
// the task view). If the reload takes it off the list, it zaps away like a
// completed one, only upright (`useSlide`, `data-zap` in app.css); if it stays,
// nothing happens. Whether it stays is the list's to say, so this only
// remembers which task it was, long enough for the reload to land.

/** How long after the save its row still zaps. */
export const POSTPONED_MS = 1000;

let last: { id: string; until: number } | null = null;

export function markPostponed(id: string): void {
  last = { id, until: Date.now() + POSTPONED_MS };
}

/** Its date is being put back: it goes as anything else does. */
export function forgetPostponed(): void {
  last = null;
}

const current = (): string | null => (last !== null && Date.now() < last.until ? last.id : null);

export const justPostponed = (): boolean => current() !== null;

/** Whether `el` is the postponed task's row, or a card going with it (not the search results, one card of many tasks). */
export function wasPostponed(el: HTMLElement): boolean {
  const id = current();
  if (id === null) return false;
  if (el.dataset["menuId"] === id) return true;
  if (!el.matches(".task-card:not(.task-rows)")) return false;
  return [...el.querySelectorAll<HTMLElement>("[data-menu-id]")].some((row) => row.dataset["menuId"] === id);
}
