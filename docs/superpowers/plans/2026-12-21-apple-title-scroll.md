# Apple-style title scroll (phone)

Noah, 2026-12-21: the title that shrinks with the scroll still felt buggy after two tries, first predicting the scroll and then a CSS scroll timeline. We're switching to the way iOS's own large titles work.

## Why

The shrinking title was drawn from JavaScript, which hears about the list's scroll late and unevenly: whole points, sometimes only every few frames. iOS moves the list on its own, off the main thread, so a title drawn from script can never stay exactly with it. In the Apple style, the large title is part of the list, so iOS scrolls it along with the list on the same frame. Script only flips two states, and the CSS transitions animate those flips on their own time.

## What it does (phone layout: ≤700px, coarse pointer)

- **Top bar.** The header keeps a fixed height (`--head-top`): Back on the left, the page's buttons on the right, and a small title centered between them (17px, semibold, cut short with an ellipsis).
- **Large title.** It's the first thing in the list (`.large-title`, in `.list-body`) and scrolls with the list. A pull down past the top moves it down with the list.
- **Small title.** It fades in (0.2s) once the large title has gone under the top bar, and fades out when the large title comes back.
- **Line under the bar.** The fade under the top bar comes on (0.2s) once the list starts going under it. It's no longer scaled to the scroll position.
- **Edit.** Edit already goes to the top of the page. While editing, the title field sits exactly where the large title was (the header grows by the title row) and the large title is hidden.
- **Accessibility.** The header's `h1` stays the page's heading. The large title is `aria-hidden`.

At 701px and up nothing changes: the large title is hidden and the header's title is drawn as it is today.

## Code

- `headScroll.ts`
  - Removed: the spring and the per-frame variables (`--head-collapse`, `--title-move`, `--title-lift`, `--title-scale-to`, `--title-trim`).
  - New pure rules: `titleUnder(scrollTop, largeHeight)` and `listUnder(scrollTop)`.
  - `attachHeadScroll` sets `data-title-under` and `data-list-under` on the header from scroll events, with no frame loop.
  - It measures the large title's height again when the text size or the window changes.
- `MainPane.tsx`: draws the large title (with its own `useTitleFit`) at the top of `.list-body`.
- `app.css`
  - Phone: the header is the top row only, the list's `padding-top` is `--head-top`, the large title is styled, and the small title fades.
  - Removed: `--title-shift`, the collapse rules and `--head-h`.
  - The fade under the bar becomes a toggled transition.
- Tests: `headScroll.test.ts` is rewritten for the toggles; the CSS tests in `contrast.test.ts` and `tabBar.test.ts` are updated.
- Simulator scenarios that read `--head-collapse` (`head-collapse.js`, `top-bar.js`) are updated to the new attributes.
