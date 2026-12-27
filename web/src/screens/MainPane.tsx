// The main pane for every view: the markup and branches of the Dioxus
// `MainPane` (crates/ui/src/main.rs). Dated views split into keel-core's
// date groups, filters into their comma groups, projects into sections.
// Each list ends with its "+ Add task" row, as in Dioxus.

import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Loaded } from "../app/load";
import {
  canShowCompleted,
  emptyText,
  type Motion,
  pageKind,
  showsProject,
  type View,
  viewKey,
  viewPlace,
  viewSubtitle,
  viewTitle,
} from "../app/view";
import { ArrangeBar } from "../arrange/ArrangeBar";
import { ArrangedList } from "../arrange/ArrangedList";
import { ArrangePanel } from "../arrange/ArrangePanel";
import { FilterSheet } from "../arrange/FilterSheet";
import { arrangementOf, hasFilter, hasSort, placeOf } from "../arrange/place";
import { SortSheet } from "../arrange/SortSheet";
import { resetSort } from "../arrange/sortEdit";
import type { Arrangement, Card, CompletedRange, Id, Section } from "../bindings";
import { localToday } from "../clock";
import { arrangementSummary, blankValues, filterReading, pageCards } from "../core";
import { AddTask } from "../editor/AddTask";
import { arrangeView } from "../ipc/actions";
import { invoke } from "../ipc/invoke";
import { CardList } from "../lists/CardList";
import { CompletedRangeMenu } from "../lists/CompletedRangeMenu";
import { CompletedRow } from "../lists/CompletedRow";
import { emptyCompletedText } from "../lists/completedRange";
import { DropZone } from "../lists/DropZone";
import { EmptyState } from "../lists/EmptyState";
import { LocationsContext } from "../lists/locations";
import { ListScopeContext } from "../lists/presence";
import { locationsOf, locationText, rowLocationOf, showsSectionHeads } from "../lists/rowLayout";
import { SlideBox, SlideList, SlideOne } from "../lists/SlideList";
import { ShowSubtasksContext } from "../lists/showSubtasks";
import { openAndFocus } from "../shell/focus";
import { CheckCircleIcon, ChevronLeftIcon, GearIcon, PlusIcon, SearchIcon } from "../shell/icons";
import { type ListContext, type PageEditing, pageActions } from "../shell/listActions";
import { currentPlatform, searchTooltip } from "../shell/platform";
import { attachHeadScroll } from "./headScroll";
import { useHeldText } from "./heldText";
import { PageEdit } from "./PageEdit";
import { AddSection, SectionBlock } from "./SectionBlock";
import { useTitleFit } from "./titleFit";
import { ViewMenu } from "./ViewMenu";
import { ViewOptions } from "./ViewOptions";

/** A just-saved arrangement, held until the reload after its save has landed. */
type Held = { place: string; id: number; arrangement: Arrangement; settledOn: Loaded | null };

const SEARCH = viewPlace({ kind: "search" });

function contentClass(motion: Motion, swap: number): string {
  if (motion === "pop") return "content view-pop";
  if (motion === "push" || motion === "still") return "content";
  return swap % 2 === 0 ? "content view-in-a" : "content view-in-b";
}

export function MainPane({
  loaded,
  showCompleted,
  onToggleCompleted,
  completedRange,
  onCompletedRange,
  tabLayout,
  onBack,
  onOpenSearch,
  onOpenSettings,
  setView,
  renameView,
  holdName,
  motion,
  swap,
  addNow,
  onAddOpened,
  onChanged,
  children,
}: {
  loaded: Loaded;
  showCompleted: boolean;
  onToggleCompleted: () => void;
  /** How far back the completed list reaches (issue #53). */
  completedRange: CompletedRange;
  onCompletedRange: (range: CompletedRange) => void;
  /** The phone layout, with the tab bar: no search button in the header (Search is a tab). */
  tabLayout: boolean;
  /** The header's Back, where the page has one (app/tabs.ts `backOf`, or Search on the wider layouts). */
  onBack: (() => void) | null;
  onOpenSearch: () => void;
  /** The gear in Browse's header; the wider layouts have it in the sidebar. */
  onOpenSettings: () => void;
  setView: (v: View) => void;
  renameView: (v: View) => void;
  holdName: ListContext["holdName"];
  motion: Motion;
  /** Bumped when a different view lands; alternates the fade-in. */
  swap: number;
  /** Opens the page's add card without a tap; `onAddOpened` says it did. */
  addNow: boolean;
  onAddOpened: () => void;
  onChanged: () => void;
  /** The Search pane in the Search view, Browse's page in the Browse view. */
  children?: React.ReactNode;
}) {
  const { view } = loaded;
  const today = localToday();
  const { show: showSubtasks } = useContext(ShowSubtasksContext);
  // Once per view: keel-core's rule, through wasm.
  const toggle = useMemo(() => canShowCompleted(view, loaded.inbox.id), [view, loaded.inbox.id]);
  const heldTitle = useHeldText(viewTitle(view));
  const fullTitle = heldTitle.text;
  const title = useTitleFit(fullTitle);
  // On the phone the page's large title is the first thing in the list, and scrolls with it (headScroll.ts).
  const largeTitle = useTitleFit<HTMLDivElement>(fullTitle);
  const head = useRef<HTMLDivElement>(null);
  const listScroll = useRef<HTMLDivElement>(null);
  const place = viewPlace(view);
  const previous = useRef<string | null>(null);
  const left = useRef({ place, top: 0 });
  // A different view opens at the top with the full title; coming back from
  // Search returns to where the list was. Attaching draws the header from the
  // scroll position at once, so it doesn't animate into place.
  useLayoutEffect(() => {
    const list = listScroll.current;
    if (!list || !head.current) return;
    const back = previous.current === SEARCH && left.current.place === place;
    list.scrollTop = back ? left.current.top : 0;
    previous.current = place;
    const detach = attachHeadScroll(list, head.current);
    if (place === SEARCH) return detach;
    // Recorded as it scrolls: by the time a change of view lands, the new content
    // may already have clamped the position.
    const record = () => {
      left.current = { place, top: list.scrollTop };
    };
    record();
    list.addEventListener("scroll", record, { passive: true });
    return () => {
      list.removeEventListener("scroll", record);
      detach();
    };
  }, [place]);
  const heldSubtitle = useHeldText(viewSubtitle(view, today));
  const subtitle = heldSubtitle.text;
  const actions = pageActions(loaded, {
    view,
    setView,
    renameView,
    holdName,
    settle: (p) => p.then(onChanged, onChanged),
    all: loaded.all,
    sections: loaded.sections,
    labels: loaded.labels,
  });
  // By place, so it doesn't outlive the page it was opened on.
  const [editingPlace, setEditingPlace] = useState<string | null>(null);
  const edited = editingPlace === place && actions !== null ? actions.editing : null;
  // What's saved shows at once, in the frame the field goes.
  const editing: PageEditing | null =
    edited?.kind === "name"
      ? {
          ...edited,
          rename: (name) => {
            heldTitle.hold(name);
            edited.rename(name);
          },
        }
      : edited?.kind === "filter"
        ? {
            ...edited,
            save: (name, query) => {
              heldTitle.hold(name);
              heldSubtitle.hold(query);
              edited.save(name, query);
            },
          }
        : null;
  // The open filter or sort panel, by place, so it doesn't outlive its page; with it, the
  // filter being typed before it's saved (`preview`), which goes when the panel does.
  const [panelState, setPanelState] = useState<{
    place: string;
    which: "filter" | "sort";
    preview: Arrangement | null;
  } | null>(null);
  const here = panelState?.place === place ? panelState : null;
  const panel = here?.which ?? null;
  const preview = here?.preview ?? null;
  const setPanel = (which: "filter" | "sort" | null) =>
    setPanelState(which ? { place, which, preview: null } : null);
  const filterField = useRef<HTMLTextAreaElement>(null);
  const openFilter = () => openAndFocus(() => setPanel("filter"), filterField);
  // View options: the filter and sort panels hang from it, and closing one puts the focus back on it.
  const viewButton = useRef<HTMLButtonElement>(null);
  const openPanel = useRef(panel);
  openPanel.current = panel;
  const closePanel = useCallback(() => {
    const which = openPanel.current;
    setPanelState(null);
    if (which !== null) viewButton.current?.focus();
  }, []);
  const stopEditing = () => setEditingPlace(null);
  const titleField = useRef<HTMLInputElement>(null);
  // What the project's ••• calls to open the "Add section" field at the end of the page.
  const addSectionOpener = useRef<(() => void) | null>(null);
  const [querySlot, setQuerySlot] = useState<HTMLElement | null>(null);
  const locationsValue = useMemo(
    () => ({ projects: loaded.projects, sections: loaded.sections, all: loaded.all }),
    [loaded.projects, loaded.sections, loaded.all],
  );
  // A saved filter naming something that's gone (a deleted project, say) still
  // runs; the page says why that part is empty. keel-core's reading, with the
  // same names the query field checks against.
  const filterQuery = view.kind === "filter" ? subtitle : "";
  const queryProblem = useMemo(
    () =>
      filterQuery === ""
        ? null
        : filterReading(filterQuery, today, loaded.projects, loaded.sections, loaded.labels).problem,
    [filterQuery, today, loaded.projects, loaded.sections, loaded.labels],
  );
  const locations = locationsOf([...loaded.all, ...loaded.completed], loaded.projects, loaded.sections);
  const namesProject = showsProject(view);
  const search = view.kind === "search";
  // Search and Browse bring their own page (children) and have no tasks of their own.
  const own = search || view.kind === "browse";
  const projectId = view.kind === "project" ? view.id : view.kind === "inbox" ? loaded.inbox.id : null;
  const projectSections: Section[] = useMemo(
    () => (projectId === null ? [] : loaded.sections.filter((s) => s.project_id === projectId)),
    [loaded.sections, projectId],
  );
  const empty = loaded.tasks.length === 0;
  const [big, small] = emptyText(view);
  // What "+ Add task" starts with: the view's project (else the Inbox), today
  // in dated views, the label in a label view. Keyed by the view, so a new
  // view starts with a closed row.
  const addRow = (
    <AddTask
      key={`add-${viewKey(view)}`}
      main
      openNow={addNow}
      onOpened={onAddOpened}
      defaults={blankValues(
        projectId ?? loaded.inbox.id,
        null,
        view.kind === "today" || view.kind === "upcoming" ? today : "",
        view.kind === "label" ? [view.name] : [],
      )}
      projects={loaded.projects}
      sections={loaded.sections}
      labels={loaded.labels}
      onChanged={onChanged}
    />
  );
  // The page's saved arrangement, or the filter being typed over it.
  const arrangePlace = placeOf(view, loaded);
  const stored = arrangementOf(arrangePlace, loaded.arrangements);
  // What was just saved shows until the reload that follows the save has landed (and, in the
  // sort panel, is what the next edit builds on), so quick edits and a closing draft don't
  // flash or lose the old value.
  const [held, setHeld] = useState<Held | null>(null);
  const saved = held?.place === place ? held.arrangement : stored;
  const arrangement = preview ?? saved;
  const loadedNow = useRef(loaded);
  loadedNow.current = loaded;
  useEffect(() => {
    if (held !== null && (held.place !== place || (held.settledOn !== null && held.settledOn !== loaded)))
      setHeld(null);
  }, [held, place, loaded]);
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const saves = useRef(0);
  const filterSet = hasFilter(arrangement);
  const sortSet = hasSort(arrangement);
  const arranged = filterSet || sortSet;
  // What View options says the sort is (keel-core's summary), as the chip does.
  const sortSummary = useMemo(
    () => (sortSet ? arrangementSummary(arrangement) : null),
    [sortSet, arrangement],
  );
  const headed = arrangement.groups.length > 0;
  const rowPage = { names: namesProject, sectionHeads: showsSectionHeads(arrangement.groups) };
  // Completed rows follow the open rows' rule, as text.
  const completedLocation = (id: Id) => {
    const l = rowLocationOf(locations, id, rowPage);
    return l === null ? null : locationText(l);
  };
  // How keel-core draws the page: its groups (date groups, sections, comma groups or the
  // arrangement's headings), their cards and the numbers their headings show. Once per change.
  const kind = pageKind(view, loaded.inbox.id);
  const page = useMemo(
    () =>
      kind === null
        ? null
        : pageCards(
            {
              kind,
              tasks: loaded.tasks,
              filter_groups: loaded.filterGroups,
              arrangement: arranged ? arrangement : null,
              show_subtasks: showSubtasks,
            },
            loaded.all,
            loaded.projects,
            loaded.sections,
            loaded.labels,
            today,
          ),
    [kind, loaded, arranged, arrangement, showSubtasks, today],
  );
  // Why the last save didn't go through, until the next one does.
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  // Saves reach the backend in the order they were made. A new filter is checked by the backend
  // first, however the panel closed; one it turns down isn't saved, and the page says why.
  const saveArrangement = (next: Arrangement) => {
    if (!arrangePlace) return;
    const id = ++saves.current;
    const check = hasFilter(next) && next.filter.trim() !== saved.filter.trim();
    setHeld({ place, id, arrangement: next, settledOn: null });
    const settle = () => {
      setHeld((h) => (h !== null && h.id === id ? { ...h, settledOn: loadedNow.current } : h));
      onChanged();
    };
    saving.current = saving.current
      .then(() => (check ? invoke("check_filter", { query: next.filter }) : undefined))
      .then(() => arrangeView(arrangePlace, next))
      .then(
        () => {
          setSaveProblem(null);
          settle();
        },
        (e: unknown) => {
          setSaveProblem(`Couldn’t save how this page is arranged: ${String(e)}`);
          settle();
        },
      );
  };
  // A filter that matched nothing says so; the page's own empty text is for pages with no tasks.
  const nothingMatches = page?.nothing_matches ?? false;
  const groups = page?.groups ?? [];
  const list = (cards: Card[], fresh = false) => (
    <CardList
      fresh={fresh}
      cards={cards}
      today={today}
      locations={locations}
      page={rowPage}
      labels={loaded.labels}
      reminders={loaded.reminders}
      onChanged={onChanged}
    />
  );

  // Typing a filter or picking a sort redraws the page at once; only its tasks' own comings and goings slide.
  const scope = JSON.stringify([arranged ? arrangement : null, showSubtasks]);

  let body: React.ReactNode;
  if (own) {
    body = children;
  } else if (nothingMatches) {
    body = (
      <>
        <p className="view-sub arrange-empty">No tasks match this filter.</p>
        {addRow}
      </>
    );
  } else if (headed) {
    body = (
      <>
        <ArrangedList
          groups={groups}
          today={today}
          locations={locations}
          page={rowPage}
          labels={loaded.labels}
          reminders={loaded.reminders}
          onChanged={onChanged}
        />
        {addRow}
      </>
    );
  } else if (view.kind === "filter" || view.kind === "today" || view.kind === "upcoming") {
    body = (
      <>
        <SlideList
          items={groups.map((group) => ({
            key: group.key,
            node: ({ fresh, leaving }) => {
              const h = group.heading;
              const title =
                h.kind === "query" && h.titled ? (
                  <>
                    <span className="mono">{h.query}</span>
                    <span className="muted">{group.count}</span>
                  </>
                ) : h.kind === "day" && h.title !== null ? (
                  <>
                    {h.title}
                    <span className="muted">{h.muted}</span>
                  </>
                ) : null;
              // A day that empties goes piece by piece: its cards and its heading each close.
              return (
                <div>
                  <SlideOne
                    fresh={fresh}
                    show={!leaving && title !== null}
                    node={(slide) => (
                      <SlideBox slide={slide} className="section-title">
                        {title}
                      </SlideBox>
                    )}
                  />
                  {list(leaving ? [] : group.cards, fresh)}
                </div>
              );
            },
          }))}
        />
        {addRow}
      </>
    );
  } else {
    const unsectionedBlock = (
      <>
        {list(groups.find((g) => g.heading.kind === "plain")?.cards ?? [])}
        {addRow}
      </>
    );
    body = (
      <>
        {projectId !== null && projectSections.length > 0 ? (
          <DropZone
            project={projectId}
            section={null}
            name={loaded.projects.find((p) => p.id === projectId)?.name ?? "Inbox"}
            onChanged={onChanged}
          >
            {unsectionedBlock}
          </DropZone>
        ) : (
          unsectionedBlock
        )}
        {groups.flatMap((group) => {
          const h = group.heading;
          const section = h.kind === "section" ? projectSections.find((s) => s.id === h.id) : undefined;
          if (h.kind !== "section" || section === undefined) return [];
          return [
            <SectionBlock
              key={section.id}
              section={section}
              cards={group.cards}
              count={group.count}
              all={loaded.all}
              page={rowPage}
              loaded={loaded}
              today={today}
              reminders={loaded.reminders}
              onChanged={onChanged}
            />,
          ];
        })}
        {projectId !== null ? (
          <AddSection
            key={`add-section-${projectId}`}
            projectId={projectId}
            onChanged={onChanged}
            opener={addSectionOpener}
          />
        ) : null}
      </>
    );
  }

  return (
    <LocationsContext.Provider value={locationsValue}>
      <main className={motion === "push" ? "main view-push" : "main"}>
        <div className={contentClass(motion, swap)}>
          <div ref={head} className="view-head">
            {/* Holds the top row's height even with no buttons in it, so every title starts in the same place. */}
            <span className="head-row" aria-hidden="true" />
            {onBack !== null ? (
              <button type="button" className="icon-btn back-btn" aria-label="Back" onClick={onBack}>
                <ChevronLeftIcon />
              </button>
            ) : null}
            <h1
              ref={title.ref}
              className="view-title"
              hidden={editing !== null}
              aria-label={title.text === fullTitle ? undefined : fullTitle}
            >
              {title.text}
            </h1>
            {/* Today's date stays with its small title in the top bar (phone only, app.css). */}
            {view.kind === "today" && subtitle ? (
              <p className="head-sub" aria-hidden="true">
                {subtitle}
              </p>
            ) : null}
            {editing ? (
              <PageEdit
                editing={editing}
                field={titleField}
                querySlot={querySlot}
                names={loaded}
                onClose={stopEditing}
              />
            ) : null}
            {arrangePlace !== null || toggle ? (
              <ViewOptions
                button={viewButton}
                arrange={
                  arrangePlace === null
                    ? null
                    : { filter: filterSet ? arrangement.filter : null, sort: sortSummary }
                }
                completed={toggle ? { shown: showCompleted } : null}
                panelOpen={panel !== null}
                onClosePanel={() => {
                  // The button doesn't count as outside the panel, so keeping a filter draft that reads is done here.
                  if (panel === "filter" && preview !== null && preview.filter.trim() !== saved.filter.trim())
                    saveArrangement(preview);
                  closePanel();
                }}
                onFilter={openFilter}
                onSort={() => setPanel("sort")}
                onToggleCompleted={onToggleCompleted}
              />
            ) : null}
            {panel === "filter" ? (
              <FilterSheet
                initial={saved.filter}
                names={loaded}
                filters={loaded.filters}
                counts={{ shown: page?.shown ?? 0, total: page?.total ?? 0 }}
                anchor={viewButton}
                fieldRef={filterField}
                onDraft={(query) =>
                  setPanelState(
                    (p) => p && { ...p, preview: query === null ? null : { ...saved, filter: query } },
                  )
                }
                onSave={(query) => saveArrangement({ ...saved, filter: query })}
                onFilterAdded={onChanged}
                onClose={closePanel}
              />
            ) : null}
            {panel === "sort" ? (
              <ArrangePanel
                title="Sort"
                leading={{
                  label: "Reset",
                  name: "Reset to default",
                  run: () => saveArrangement(resetSort(saved)),
                }}
                anchor={viewButton}
                onClose={closePanel}
                layoutKey={`${arrangement.groups.length}|${arrangement.order.length}`}
              >
                <SortSheet arrangement={saved} place={arrangePlace} onChange={saveArrangement} />
              </ArrangePanel>
            ) : null}
            {search ? (
              <button
                type="button"
                className="view-toggle"
                title="Completed tasks are hidden by default"
                aria-label={showCompleted ? "Hide completed" : "Show completed"}
                aria-pressed={showCompleted}
                onClick={onToggleCompleted}
              >
                <CheckCircleIcon />
                <span className="view-toggle-label">
                  {showCompleted ? "Hide completed" : "Show completed"}
                </span>
              </button>
            ) : null}
            {actions ? (
              <ViewMenu
                label={actions.menuName}
                warning={actions.warning}
                onEdit={() => {
                  // At the top, where the title is at its full size on the phone.
                  if (listScroll.current) listScroll.current.scrollTop = 0;
                  openAndFocus(() => setEditingPlace(place), titleField);
                }}
                onDelete={actions.remove}
                lead={
                  view.kind === "project" && !headed
                    ? {
                        label: "Add section",
                        icon: <PlusIcon size={20} />,
                        run: () => addSectionOpener.current?.(),
                      }
                    : undefined
                }
              />
            ) : null}
            {view.kind === "browse" ? (
              <button
                type="button"
                className="icon-btn settings-btn"
                title="Settings"
                aria-label="Settings"
                onClick={onOpenSettings}
              >
                <GearIcon />
              </button>
            ) : null}
            {search || tabLayout ? null : (
              <button
                type="button"
                className="icon-btn search-btn"
                title={searchTooltip(currentPlatform())}
                aria-label="Search"
                onClick={onOpenSearch}
              >
                <SearchIcon />
              </button>
            )}
          </div>
          <div ref={listScroll} className={search && !tabLayout ? "list-scroll" : "list-scroll fab-room"}>
            {/* Keyed by the view, so a view lands as it is: only later changes animate (lists/presence.ts). */}
            <ListScopeContext.Provider value={scope}>
              <div key={viewKey(view)} className="list-body">
                <div ref={largeTitle.ref} className="large-title" aria-hidden="true">
                  {largeTitle.text}
                </div>
                {editing?.kind === "filter" ? (
                  <div ref={setQuerySlot} className="view-edit-query" />
                ) : subtitle ? (
                  <p className={view.kind === "filter" ? "view-sub mono" : "view-sub"}>{subtitle}</p>
                ) : null}
                {loaded.filterError === null && queryProblem !== null && editing === null ? (
                  <p className="filter-problem view-problem">{queryProblem}</p>
                ) : null}
                <ArrangeBar
                  arrangement={arrangement}
                  problem={page?.filter_problem ?? null}
                  onOpen={(which) => (which === "filter" ? openFilter() : setPanel(which))}
                  onClearFilter={() => saveArrangement({ ...arrangement, filter: "" })}
                  onResetSort={() => saveArrangement(resetSort(arrangement))}
                />
                {saveProblem !== null ? (
                  <p className="filter-problem view-problem arrange-save-problem">{saveProblem}</p>
                ) : null}
                {loaded.filterError !== null ? (
                  <div className="filter-problem big-problem">{`This filter can’t run: ${loaded.filterError}`}</div>
                ) : own ? null : (
                  <EmptyState
                    show={empty && projectSections.length === 0 && !nothingMatches}
                    big={big}
                    small={small}
                  />
                )}
                {body}
                {showCompleted && toggle ? (
                  <>
                    <div className="section-title completed-title">
                      Completed
                      <span className="muted">{loaded.completed.length}</span>
                      <CompletedRangeMenu
                        range={completedRange}
                        ranges={loaded.completedRanges}
                        onPick={onCompletedRange}
                      />
                    </div>
                    {loaded.completed.length === 0 ? (
                      <p className="view-sub">
                        {/* Project and label pages list only the range picked (issues #47, #53). */}
                        {loaded.completedRanges.length > 0
                          ? emptyCompletedText(completedRange)
                          : "No completed tasks here yet."}
                      </p>
                    ) : null}
                    {/* Today lists a repeating task once per completion, each with its own time. */}
                    <ListScopeContext.Provider value={String(loaded.completedReach)}>
                      <SlideList
                        items={loaded.completed.map((task) => ({
                          key: `done-${task.id}-${task.completed_at}`,
                          node: (slide) => (
                            <SlideBox slide={slide} className="task-card">
                              <CompletedRow
                                task={task}
                                today={today}
                                location={completedLocation(task.id)}
                                onChanged={onChanged}
                              />
                            </SlideBox>
                          ),
                        }))}
                      />
                    </ListScopeContext.Provider>
                  </>
                ) : null}
              </div>
            </ListScopeContext.Provider>
          </div>
        </div>
      </main>
    </LocationsContext.Provider>
  );
}
