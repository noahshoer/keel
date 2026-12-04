// Moving a sort row by its grip (HIG step 12, option A): where a dragged row
// lands, how far the rows it passes make room, and the grip's keys (it's an
// adjustable control for VoiceOver: its swipe up and down send the arrows).

/**
 * The index a row dragged from `from` drops at: how many of the other rows'
 * centres (`centres`, as they were when the drag began) its centre `y` is past.
 */
export function reorderTarget(from: number, centres: number[], y: number): number {
  return centres.filter((c, i) => i !== from && c < y).length;
}

/** How far row `i` moves (px) while the row from `from` is held over `to`; `h` is a row's height. */
export function shiftOf(i: number, from: number, to: number, h: number): number {
  if (from < to && i > from && i <= to) return -h;
  if (to < from && i >= to && i < from) return h;
  return 0;
}

/**
 * Where a grip's key moves its row of `count`: up (or right, VoiceOver's
 * increment) one up, down (or left) one down, Home and End to the ends;
 * null when it stays.
 */
export function gripKey(key: string, index: number, count: number): number | null {
  let to: number;
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      to = index - 1;
      break;
    case "ArrowDown":
    case "ArrowLeft":
      to = index + 1;
      break;
    case "Home":
      to = 0;
      break;
    case "End":
      to = count - 1;
      break;
    default:
      return null;
  }
  return to === index || to < 0 || to >= count ? null : to;
}
