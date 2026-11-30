# Step 16: One anchored popup, placed again on resize

**Goal:** One `AnchoredPopup` (portal on `body` + `useAnchoredPopup` + the positioned box) and an `AnchoredMenu` (an `AnchoredPopup` holding a `MenuList`) replace the hand-wired copies in eight hosts, and `useAnchoredPopup` places its popup again when the window is resized. Step file: `hig-design/16-anchored-popups.md`.

**Global constraints:** see `hig-design/process.md`. No data rules involved. Every host keeps its classes, roles, names, close rules and focus exactly; existing tests stay as they are and must pass. No visual change. Screen rules in plain `.ts` / hooks with Vitest.

**What changes in each layout:** nothing drawn changes. At every width, an open menu or popover follows its button when the window is resized or rotated (before, it stayed where it opened). The iOS keyboard changes `visualViewport`, not `window`, so it doesn't move popups (unchanged).

**Review focus:** each host unchanged (classes, `role`, click stopping, `DirectionMenu`'s Escape that stops at the menu, `ArrangePanel`'s `closeOnScroll: false` and `layoutKey`); resize with each popup open; crossing 900 px with a menu open; listeners removed on close.

## Tasks

1. **Placed again on resize** (`shell/useAnchoredPopup.ts`, `useAnchoredPopup.test.tsx`)
   - The placement runs on mount, on `layoutKey` and on `window` `resize`; the listener goes with the popup.
   - Vitest: a resize places it again; none after unmount.
2. **`AnchoredPopup` and `AnchoredMenu`** (`shell/AnchoredPopup.tsx`, `AnchoredPopup.test.tsx`)
   - `AnchoredPopup({ anchor, toggle?, close, closeOnScroll?, layoutKey?, className, children, ...div attributes })`; `AnchoredMenu({ label, items, opener?, ...the same })`.
   - Vitest: portals to `body`; passes `className`, `role`, `aria-*` and handlers; closes on Escape and an outside tap; the menu's items and name.
3. **The hosts** (the eight files above): each uses `AnchoredPopup` or `AnchoredMenu`; no other change. Their tests (`ActionPopup` via `Sidebar` / `MainPane`, `TaskMenu`, `ViewOptions`, `SortSheet`, `MovePicker`, `MovePrompt`, `NewNamesPopup`, `ArrangePanel`) pass unchanged.
4. **Verify:** layout diff against a baseline taken now (`layout-snapshot.js`), `menus.js`, `sheets.js`, `top-bar.js` (after its seed); the browser preview: each popup open while the window is resized, and across 900 px. Adversary (Sonnet). /simplify. fmt, clippy (and the iOS target), cargo test, pnpm check, check-bindings.
