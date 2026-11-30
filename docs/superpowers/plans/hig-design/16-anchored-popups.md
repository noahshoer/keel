# Step 16: One anchored popup, placed again on resize

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | done (design/hig, 2026-11-29) |
| Branch | `design/hig` |
| Depends on | step 15 |
| Severity | 🟢 Minor (code health, one behavior fix) |
| Decision for Noah | none: asked for on 2026-11-29 as step 16 |
| Artifact | skipped: nothing changes how a menu looks; the only visible change is that an open menu follows its button when the window is resized |
| Plan | [2026-11-29-anchored-popups.md](../2026-11-29-anchored-popups.md) |

## Where to start in the code

- `web/src/shell/useAnchoredPopup.ts` (placing, closing)
- The eight hosts that each wire a portal + `useAnchoredPopup` + a positioned box: `shell/ActionPopup.tsx`, `lists/TaskMenu.tsx`, `screens/ViewOptions.tsx`, `arrange/SortSheet.tsx` (`DirectionMenu`), `lists/MovePicker.tsx`, `taskview/MovePrompt.tsx`, `taskview/NewNamesPopup.tsx`, `arrange/ArrangePanel.tsx` (the desktop popover)

## The step

- **Found in step 15:** ActionPopup, SortSheet's direction menu and ViewOptions each wire portal + `useAnchoredPopup` + `MenuList` by hand (and five more popups wire the first two). `useAnchoredPopup` places a popup once: a resize or rotation with a menu open leaves it where it was.
- **Change:** one `AnchoredPopup` component (portal on `body`, the hook, the box) and an `AnchoredMenu` on top of it for the `MenuList` menus; every host uses them. The hook places the popup again on a window resize. Nothing else changes: classes, roles, names, close rules (outside tap, Escape, scroll) and focus stay as they are.
- **Tests:** `useAnchoredPopup` placed again on `resize` (and its listener gone after unmount); `AnchoredPopup` portals, passes its attributes and closes as the hook does; `AnchoredMenu` draws a `MenuList`; every host's existing tests unchanged.
- **Adversary focus:** each host's look and behavior is unchanged (classes, `role`, click stopping, the sort menu's Escape that doesn't reach the sheet); resize while a menu, the Delete question, Move to… or the filter popover is open; the window crossing 900 px with a menu open; the keyboard rising (iOS: `visualViewport` changes, `window` doesn't).

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

**2026-11-29: set up.** Noah asked for the two step 15 "Found elsewhere" items as step 16. No decision or artifact (no visual change). Design review skipped for the same reason; the simulator layout diff stands in for it.

**2026-11-29: built (tasks 1–3, tests first).**
- `useAnchoredPopup` places its popup again on a window `resize` (the listener lives in the placing effect and goes with it). The iOS keyboard changes `visualViewport`, not the window, so it still doesn't move popups.
- `shell/AnchoredPopup.tsx`: `AnchoredPopup` (portal on `body`, the hook, the box with the host's class and attributes) and `AnchoredMenu` (one holding `MenuList`; the focus goes back to its toggle unless told otherwise). The eight hosts use them with no other change: ActionPopup, TaskMenu, ViewOptions, SortSheet's direction menu, MovePicker, MovePrompt, NewNamesPopup, ArrangePanel's desktop popover. Every existing test passed unchanged.

**Adversary (Sonnet).** One real defect: Biome failed on all eight hosts (unused and unsorted imports, SortSheet's indentation). My lint run had passed the file list through a zsh variable, which zsh doesn't split, so Biome never saw them; fixed with the paths written out. No behavior regressions: every host's class, role, names, click stopping, the direction menu's Escape, toggle, `closeOnScroll`, `layoutKey` and focus return match 829ceec; under StrictMode one `resize` listener stays live across `layoutKey` changes and none after close; crossing 900 px unmounts the desktop popover with its listener.

**/simplify** (Haiku reuse and efficiency, Sonnet simplification and altitude). Fixed: `AnchoredMenu` gives the focus back to its toggle by default (View options and the sort direction menu passed the same ref twice). Skipped: stopping clicks by default in `AnchoredPopup` (it would change five hosts that let clicks through today); folding the hook into `AnchoredPopup` (the hook keeps its unit tests for resize and `layoutKey`); throttling the resize placement to one per frame (one open popup, a few events per rotation); moving `StreakPopover` over (it's placed by the keyboard-aware card mechanism in `editor/popover.ts`, a different thing).

**Design review:** skipped (nothing drawn changes); the layout diff stands in for it.

**Verified.**
- Layout diff, `layout-snapshot.js` before (829ceec) and after: 2876 boxes, 0 differences (`diag-logs/step16-layout-diff.txt`).
- Simulator (final build): `menus.js` (25 checks), `sheets.js` (124), `top-bar.js` after its seed (41; the filter and sort sheets give the focus back to View options); no FAIL.
- Browser preview: the ••• menu and the View options menu open while the window goes 1100 → 960 → 820 → 1200 px: each stays under its button (right edges equal), across 900 px too.
- `cargo fmt --check`, `cargo clippy` (and the iOS target), `cargo test`, `pnpm check` (1845), `check-bindings.sh`: all exit 0.

**Phone check:** an open menu while the phone rotates (it should stay under its button).

**2026-11-29: approved** by Noah; squashed into one commit on design/hig.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
