// The app's frame and state, as the Dioxus `App` (crates/ui/src/main.rs):
// which view is showing, reloads after each change, Show completed, the tab
// bar on the phone layout (HIG step 14; the sidebar from 701 px up), the
// Search and Browse push / pop motion, and the task view's sheet.
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CompletedRange, OpenRequest, SearchScope } from "../bindings";
import { localToday } from "../clock";
import { log } from "../diag";
import { AddCard } from "../editor/AddTask";
import { addDefaults } from "../editor/addDefaults";
import { afterKeyboardMove } from "../editor/keyboardAnchor";
import { installDrag } from "../gestures/drag";
import { installLongPress } from "../gestures/long-press";
import { installRowSwipe } from "../gestures/row-swipe";
import { installSheet } from "../gestures/sheet";
import { backSwipe, searchSwipe } from "../gestures/sheet-rules";
import { installSwipe } from "../gestures/swipe";
import { invoke } from "../ipc/invoke";
import { DEFAULT_RANGE } from "../lists/completedRange";
import { CompletionIconContext, savedIcon } from "../lists/completion";
import { ShowSubtasksContext, savedShowSubtasks } from "../lists/showSubtasks";
import { UndoToast } from "../lists/UndoToast";
import { ghost, ghostGo } from "../screens/ghost";
import { MainPane } from "../screens/MainPane";
import { SearchPane } from "../screens/SearchPane";
import { clearPush, installSearchDrag } from "../screens/searchDrag";
import { Settings } from "../settings/Settings";
import { isTouch, prefersReducedMotion } from "../shell/device";
import { useTabLayout } from "../shell/platform";
import { Sidebar } from "../shell/Sidebar";
import { TabBar } from "../shell/TabBar";
import { applyTheme, savedTheme, type Theme } from "../shell/theme";
import { installUnderPage } from "../shell/underPage";
import { TaskNavProvider } from "../taskview/nav";
import { useTaskNav } from "../taskview/nav-context";
import { prune as pruned, top } from "../taskview/stack";
import { TaskSheet } from "../taskview/TaskSheet";
import { watchDayChange } from "./dayChange";
import { useHeldNames } from "./heldNames";
import { type Loaded, useLoaded } from "./load";
import { openRequestDone, viewOf, watchOpenRequests } from "./openRequest";
import { watchOutsideChanges } from "./outsideChanges";
import { holdPage } from "./pageHold";
import { useSearchFocus } from "./searchFocus";
import { isSearchShortcut, isTyping } from "./shortcuts";
import {
  backOf,
  forgetGone,
  remember,
  type Tab,
  type TabMemory,
  tabOf,
  tapTab,
  viewExists,
  wideView,
} from "./tabs";
import { type Motion, sameView, searchScopeFor, type View, viewKey, viewMotion, viewPlace } from "./view";

export function App() {
  const [view, setViewState] = useState<View>({ kind: "today" });
  const [reloadKey, setReloadKey] = useState(0);
  const [showCompleted, setShowCompleted] = useState(false);
  // How far back a page's completed list reaches; each page opens on the week (issue #53).
  const [completedRange, setCompletedRange] = useState<CompletedRange>(DEFAULT_RANGE);
  const tabLayout = useTabLayout();
  // The wide layouts have no Browse page: widening on it shows Today.
  if (!tabLayout && wideView(view) !== view) setViewState(wideView(view));
  // Where each tab was (Browse's last page).
  const tabMemory = useRef<TabMemory>({ browse: { kind: "browse" } });
  tabMemory.current = remember(tabMemory.current, view);
  const [icon, setIcon] = useState(savedIcon);
  // The widgets' circles fill with it too.
  useEffect(() => {
    invoke("set_completion_mark", { mark: icon }).catch((e) => console.error(`completion mark: ${e}`));
  }, [icon]);
  const [showSubtasks, setShowSubtasks] = useState(savedShowSubtasks);
  const subtasks = useMemo(() => ({ show: showSubtasks, setShow: setShowSubtasks }), [showSubtasks]);
  const [theme, setTheme] = useState<Theme>(savedTheme);
  // Opened from the sidebar's gear, or the one in Browse's header on the phone.
  const [showSettings, setShowSettings] = useState(false);
  // Applied and remembered on every change (main.tsx applies the saved one before the first paint).
  // iOS paints past the page's end (under the keyboard's corners) in the list's color.
  const underPage = useRef<ReturnType<typeof installUnderPage> | null>(null);
  // The same for Search dragged in: "drag" while Search is being brought in, "cancel" while the page it came from is wanted back.
  const pushDrag = useRef<"drag" | "cancel" | null>(null);
  useEffect(() => {
    underPage.current = installUnderPage(document, window);
    return underPage.current.uninstall;
  }, []);
  useEffect(() => {
    applyTheme(theme);
    underPage.current?.sync();
  }, [theme]);
  const { loaded, error } = useLoaded(view, showCompleted ? completedRange : null, reloadKey);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  // Today and Upcoming depend on the date: reload when it rolls over.
  useEffect(() => watchDayChange(reload), [reload]);
  // Shortcuts and Siri add tasks without the page.
  useEffect(() => watchOutsideChanges(reload), [reload]);
  // A widget asks for a page: held until the lists that name it have loaded.
  const [openRequest, setOpenRequest] = useState<OpenRequest | null>(null);
  useEffect(() => watchOpenRequests(setOpenRequest), []);
  // The page whose add card opens as soon as it has landed (the Add Task widget).
  const [addOn, setAddOn] = useState<View | null>(null);
  const addOpened = useCallback(() => setAddOn(null), []);
  // The Add Task widget's card when its page isn't the one showing: it opens
  // at once, and the page lands behind it.
  const [addCard, setAddCard] = useState<View | null>(null);
  // Kept across visits to the Search view.
  const [searchQuery, setSearchQuery] = useState("");
  // Where the Search screen's Back goes.
  const beforeSearch = useRef(view);
  if (view.kind !== "search") beforeSearch.current = view;
  // What the search is limited to: the project or label it was opened from,
  // taken each time Search opens, and dropped with the chip's ×.
  const [searchScope, setSearchScope] = useState<SearchScope | null>(null);
  const [inSearch, setInSearch] = useState(false);
  if ((view.kind === "search") !== inSearch) {
    setInSearch(view.kind === "search");
    if (view.kind === "search") setSearchScope(searchScopeFor(beforeSearch.current));
  }

  // Touch: a long press shows a row's actions.
  useEffect(() => installLongPress(document), []);
  useEffect(() => installDrag(document, window), []);
  // Touch: a task row dragged right completes it, dragged left postpones it.
  useEffect(() => installRowSwipe(document), []);
  // Touch: a swipe left opens Search from any other page, and a swipe right
  // goes back from Search or from a page opened from Browse; both follow the
  // finger (screens/searchDrag.ts). On a tab's first page a swipe right does
  // nothing. A drag that starts on a task row is the row's, except from the
  // screen's edges (`rowSwipes`). Installed once, so the handlers read the view through refs.
  const viewNow = useRef(view);
  viewNow.current = view;
  const tabLayoutNow = useRef(tabLayout);
  tabLayoutNow.current = tabLayout;
  /** Where Back goes from `v`, or null where there is none (reads refs only, so it never changes). */
  const backFrom = useCallback(
    (v: View): View | null =>
      v.kind === "search" ? beforeSearch.current : tabLayoutNow.current ? backOf(v) : null,
    [],
  );
  const openSearchNow = useRef<() => void>(() => {});
  const goBackNow = useRef<() => void>(() => {});
  goBackNow.current = () => {
    const back = backFrom(view);
    if (back !== null) setView(back);
  };
  // While a page is dragged back: "drag" until the page behind has landed, "cancel" while it is wanted back.
  const panGhost = useRef<"drag" | "cancel" | null>(null);
  // Search and Browse's pages slide in and out: a still copy of the page being
  // left is taken as the view is asked for, before React draws anything for the
  // new one (taken after, its header had already lost the back button and its
  // place: the title flashed on Back). The wide layout's own correction (above)
  // only brings `requested` up to date.
  const requested = useRef<View>(view);
  useEffect(() => {
    requested.current = view;
  }, [view]);
  const setView = useCallback((v: View) => {
    const before = requested.current;
    if (before !== v) {
      requested.current = v;
      if (viewPlace(before) !== viewPlace(v)) setCompletedRange(DEFAULT_RANGE);
      const motion = viewMotion(before, v);
      if (motion !== "fade" && panGhost.current === null) ghost(motion);
    }
    setViewState(v);
  }, []);
  useEffect(() => {
    if (openRequest === null || loaded === null) return;
    setOpenRequest(null);
    openRequestDone(openRequest.id);
    log(`open request ${openRequest.id}: ${openRequest.place.kind}${openRequest.add ? ", add" : ""}`);
    const wanted = viewOf(openRequest.place, loaded);
    if (wanted === null) return;
    setShowSettings(false);
    // Asked again with its card still open: what's typed stays.
    if (openRequest.add && addCard !== null && sameView(addCard, wanted)) return;
    const elsewhere = !sameView(loaded.view, wanted);
    const go = () => {
      if (!sameView(requested.current, wanted)) setView(wanted);
    };
    if (openRequest.add && elsewhere && isTouch()) {
      setAddOn(null);
      setAddCard(wanted);
      // Drawing the page would hold up the keyboard and the card riding it.
      afterKeyboardMove(go);
      return;
    }
    go();
    setAddCard(null);
    setAddOn(openRequest.add ? wanted : null);
  }, [openRequest, loaded, addCard, setView]);
  // The page dragged back, wanted again if the drag is let go short.
  const draggedFrom = useRef<View | null>(null);
  useEffect(
    () =>
      installSearchDrag(document, {
        hasBack: () => backFrom(viewNow.current) !== null,
        canPush: () => viewNow.current.kind !== "search",
        leave: () => {
          const from = viewNow.current;
          const back = backFrom(from);
          if (back === null) return;
          draggedFrom.current = from;
          panGhost.current = "drag";
          setView(back);
        },
        cancel: () => {
          const from = draggedFrom.current;
          if (from === null) {
            // Nowhere to go back to: never leave the dragged copy over the page.
            for (const g of document.querySelectorAll(".view-ghost")) g.remove();
            return;
          }
          panGhost.current = "cancel";
          // The page was never left on screen: when it lands again it doesn't slide in.
          if (landedView.current === null || !sameView(landedView.current, from)) renamedTo.current = from;
          setView(from);
        },
        push: () => {
          pushDrag.current = "drag";
          setView({ kind: "search" });
        },
        pushed: () => {
          pushDrag.current = null;
          document.querySelector<HTMLInputElement>(".search-input")?.focus();
        },
        pushCancel: () => {
          pushDrag.current = "cancel";
          // The page it came from was never left on screen: when it lands again it doesn't slide in.
          if (landedView.current?.kind === "search") renamedTo.current = beforeSearch.current;
          setView(beforeSearch.current);
        },
      }),
    [backFrom, setView],
  );
  useEffect(
    () =>
      installSwipe(document, (s) => {
        // With motion the pages follow the finger (screens/searchDrag.ts); these are the reduced-motion forms.
        if (!prefersReducedMotion()) return;
        if (searchSwipe(s, viewNow.current.kind !== "search")) openSearchNow.current();
        else if (backSwipe(s, backFrom(viewNow.current) !== null)) goBackNow.current();
      }),
    [backFrom],
  );

  // Opens Search and focuses the box: the screen's, or the sidebar's on
  // desktop, where the screen has none.
  const focusSearch = useSearchFocus(view, loaded);
  const openSearch = useCallback(() => {
    setView({ kind: "search" });
    focusSearch();
  }, [setView, focusSearch]);
  openSearchNow.current = openSearch;
  // "/" (when not typing) or Ctrl/Cmd+K does too.
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (!isSearchShortcut(ev, isTyping(document.activeElement))) return;
      ev.preventDefault();
      openSearch();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openSearch]);

  // Each time a different view's data lands, the page fades in again
  // (`swap` alternates the animation so it restarts).
  const [swap, setSwap] = useState<{ key: string | null; n: number; motion: Motion }>({
    key: null,
    n: 0,
    motion: "fade",
  });
  const held = useHeldNames(loaded);
  const { holdName } = held;
  const landedView = useRef<View | null>(null);
  // The open view under its new name is the same page: it doesn't fade in again.
  const renamedTo = useRef<View | null>(null);
  const renameView = (v: View) => {
    renamedTo.current = v;
    setView(v);
  };
  useEffect(() => {
    const landed = loaded?.view ?? null;
    if (landed !== null) {
      // A page dragged back: its copy goes once the page it is wanted back as has landed.
      const from = draggedFrom.current;
      if (panGhost.current === "cancel" && from !== null && sameView(landed, from)) {
        panGhost.current = null;
        draggedFrom.current = null;
        requestAnimationFrame(() => {
          for (const g of document.querySelectorAll(".view-ghost")) g.remove();
        });
      } else if (panGhost.current === "drag" && (from === null || !sameView(landed, from))) {
        // The page behind has landed, but the finger may still be down: `draggedFrom` stays for a
        // let-go-short `cancel` (forgetting it here left the copy on screen for good, over a page
        // it hid: the app looked frozen). The next drag's `leave` replaces it.
        panGhost.current = null;
      }
      if (pushDrag.current === "cancel" && landed.kind !== "search") {
        pushDrag.current = null;
        requestAnimationFrame(() => clearPush());
      }
    }
    if (landed === null || (landedView.current !== null && sameView(landedView.current, landed))) return;
    const before = landedView.current;
    landedView.current = landed;
    if (renamedTo.current !== null && sameView(renamedTo.current, landed)) {
      renamedTo.current = null;
      return;
    }
    // Search dragged in is placed by the drag as it lands: no slide of its own.
    const pushing = pushDrag.current === "drag" && landed.kind === "search";
    const motion = before === null ? "fade" : pushing ? "still" : viewMotion(before, landed);
    setSwap((s) => ({ key: viewKey(landed), n: s.n + 1, motion }));
    // After the new page renders, the left-behind copy moves off.
    if (motion !== "fade" && motion !== "still") requestAnimationFrame(() => ghostGo());
  }, [loaded]);

  // A tap on the tab bar (app/tabs.ts): another tab shows where it was; the one
  // showing scrolls to the top, Browse goes back to its root, Search focuses.
  const onTab = (tab: Tab) => {
    // Browse's page may be gone since (deleted from its own •••).
    const lists = loaded ?? { projects: [], labels: [], filters: [] };
    tabMemory.current = forgetGone(tabMemory.current, (v) => viewExists(v, lists));
    const { view: next, effect } = tapTab(tabMemory.current, view, tab);
    if (effect === "top")
      document
        .querySelector(".list-scroll")
        ?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    if (next.kind === "search") openSearch();
    else if (!sameView(next, view)) setView(next);
  };

  let body: React.ReactNode;
  if (error !== null) {
    body = (
      <main className="main">
        <div className="error">{`Error: ${error}`}</div>
      </main>
    );
  } else if (loaded === null) {
    body = (
      <main className="main">
        <div className="content">
          <p className="view-sub">Loading…</p>
        </div>
      </main>
    );
  } else {
    const sidebar = (browse: boolean) => (
      <Sidebar
        browse={browse}
        view={view}
        setView={setView}
        renameView={renameView}
        holdName={holdName}
        loaded={held.sidebar ?? loaded}
        onOpenSettings={() => setShowSettings(true)}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onChanged={reload}
      />
    );
    // The button's Back: none on a tab's first page, nor on the phone's Search
    // (a tab; its swipe right still goes back to where it was opened from).
    const back = tabLayout && view.kind === "search" ? null : backFrom(view);
    body = (
      <>
        {tabLayout ? null : sidebar(false)}
        <TaskSheet loaded={loaded} onChanged={reload} />
        <MainPane
          loaded={held.page ?? loaded}
          showCompleted={showCompleted}
          onToggleCompleted={() => setShowCompleted((c) => !c)}
          completedRange={completedRange}
          onCompletedRange={setCompletedRange}
          tabLayout={tabLayout}
          onBack={back === null ? null : () => setView(back)}
          onOpenSearch={openSearch}
          onOpenSettings={() => setShowSettings(true)}
          setView={setView}
          renameView={renameView}
          holdName={holdName}
          motion={swap.motion}
          swap={swap.n}
          addNow={addOn !== null && sameView(loaded.view, addOn)}
          onAddOpened={addOpened}
          onChanged={reload}
        >
          {loaded.view.kind === "search" ? (
            <SearchPane
              query={searchQuery}
              setQuery={setSearchQuery}
              scope={searchScope}
              setScope={setSearchScope}
              today={localToday()}
              showCompleted={showCompleted}
              loaded={loaded}
              reloadKey={reloadKey}
              onChanged={reload}
            />
          ) : loaded.view.kind === "browse" ? (
            sidebar(true)
          ) : null}
        </MainPane>
        {addCard !== null ? (
          <AddCard
            key={viewKey(addCard)}
            defaults={addDefaults(addCard, loaded.inbox.id, localToday())}
            projects={loaded.projects}
            sections={loaded.sections}
            labels={loaded.labels}
            onClose={() => setAddCard(null)}
            onChanged={reload}
          />
        ) : null}
        {tabLayout ? <TabBar current={tabOf(view)} day={new Date().getDate()} onTab={onTab} /> : null}
        {/* In body, not the page: iOS WebKit clips a fixed element to a scrolling
            ancestor once it overflows (a long drawer, or large text), and Settings
            showed only as wide as the drawer. */}
        {showSettings
          ? createPortal(
              <Settings
                onClose={() => setShowSettings(false)}
                onImported={reload}
                icon={icon}
                setIcon={setIcon}
                theme={theme}
                setTheme={setTheme}
              />,
              document.body,
            )
          : null}
      </>
    );
  }

  return (
    <CompletionIconContext value={icon}>
      <ShowSubtasksContext value={subtasks}>
        <TaskNavProvider all={loaded?.all ?? []}>
          <Frame loaded={loaded} leaveTask={openRequest !== null}>
            {body}
            <UndoToast onChanged={reload} />
          </Frame>
        </TaskNavProvider>
      </ShowSubtasksContext>
    </CompletionIconContext>
  );
}

/** The `.app` element, inside the task view's nav: its classes and the sheet's listeners. */
function Frame({
  loaded,
  leaveTask,
  children,
}: {
  loaded: Loaded | null;
  /** A widget asked for a page: an open task view closes (saving first). */
  leaveTask: boolean;
  children: ReactNode;
}) {
  const nav = useTaskNav();
  // Touch: the task sheet follows the finger between its two heights and
  // closes past a threshold (through the view, which saves first). Installed
  // once: removing it would drop a slide-close still under way.
  const askClose = useRef(nav.askClose);
  askClose.current = nav.askClose;
  useEffect(() => installSheet(document, window, () => askClose.current()), []);
  const taskOpen = nav.stack.length > 0;
  useEffect(() => {
    if (leaveTask && taskOpen) askClose.current();
  }, [leaveTask, taskOpen]);
  // A deleted task's view closes, and every view above it.
  const { prune } = nav;
  useEffect(() => {
    if (loaded !== null) prune(loaded.all);
  }, [loaded, prune]);

  // Open while a task on the stack still exists, judged from the stack as
  // pruned against this load (the same pass the sheet draws from).
  const viewOpen = loaded !== null && top(pruned(nav.stack, loaded.all)) !== null;
  useEffect(() => (viewOpen ? holdPage() : undefined), [viewOpen]);
  return <div className={`app${viewOpen ? " view-open" : ""}`}>{children}</div>;
}
