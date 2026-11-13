# Step 14: Navigation

> Part of the HIG design roadmap. Read `process.md` in this folder first (the loop, constraints and status values); you don't need the other step files or the full critique.

| | |
|---|---|
| Status | todo |
| Branch | `design/hig` |
| Depends on | steps 1–2 (sizes settle first) |
| Severity | 🟡 Moderate |
| Decision for Noah | **Tab bar or drawer** |
| Artifact | — |
| Plan | — |

## Where to start in the code

- `web/src/screens/MainPane.tsx`, `web/src/app/App.tsx`
- `web/src/shell/Sidebar.tsx`, `drawerDrag.ts`, `web/src/gestures/pan.ts`
- `web/src/screens/searchDrag.ts` (Search swipe), `web/src/gestures/sheet-rules.ts` (edge Back)
- the `.float-btns` / `.view-head` rules in `app.css`

Paths were checked on 2026-11-13; confirm them before relying on them.

## The step

- **Finding:** Inbox, Today and Upcoming are behind ☰ on iPhone. HIG: Tab bars, for an app's top-level places.
- **Artifact:** a clickable prototype of both: the drawer as today, and a tab bar (Inbox · Today · Upcoming · Browse, where Browse holds projects, labels, filters and Settings). Show the floating + over each, Search's place, and the edge swipe.
- **Decision:** tab bar or drawer. If the drawer stays, mark this step done and record why.
- **If the tab bar wins:** its own spec in `docs/superpowers/specs/` before the plan (it touches `MainPane`, the drawer gestures, Search's swipe, the safe area and the keyboard), then the loop as usual. Desktop keeps the sidebar.
- **Adversary focus:** the keyboard up (the bar must hide or sit under it); deep links from notifications; the Search swipe and the edge Back; the task view sheet over the bar.

## Log

Record decisions (with the date), artifact and plan links, adversary and design-review results, what was verified where, and the phone checks still open.

### Found elsewhere

Problems noticed during this step that belong to another step or a new issue.
