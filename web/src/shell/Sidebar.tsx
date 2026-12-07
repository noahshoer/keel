// The sidebar, with the markup and class names of crates/ui/src/sidebar.rs
// so app.css applies unchanged: the fixed views, then projects, labels and
// filters, each with its add form and row actions. The gear opens Settings.
// On the phone layout it is the Browse tab's page instead (`browse`, HIG step
// 14): no brand row, fixed views or search field (those are tabs), and a
// Settings row at the end; the main pane's list is what scrolls.

import { Children, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Loaded } from "../app/load";
import { holdWhileFieldFocused } from "../app/pageHold";
import { UPCOMING_DAYS, type View } from "../app/view";
import type { Id, Label } from "../bindings";
import { localToday } from "../clock";
import { existingLabel, labelNameProblem, sidebarCounts } from "../core";
import { labelTagColor } from "../editor/labelColors";
import { addFilter, addLabel, addProject } from "../ipc/actions";
import type { CompletionIcon } from "../lists/completion";
import { ShowSubtasksContext } from "../lists/showSubtasks";
import { Settings } from "../settings/Settings";
import { FORM_TOGGLE } from "./clickOutside";
import { useDrawerKeyboard } from "./drawerKeyboard";
import { FilterForm, FilterRow } from "./FilterForm";
import { filterProblems } from "./filterQuery";
import { openAndFocus } from "./focus";
import {
  GearIcon,
  HashSmallIcon,
  InboxIcon,
  Logo,
  PlusIcon,
  SearchIcon,
  TagIcon,
  TodayIcon,
  UpcomingIcon,
} from "./icons";
import { filterActions, type ListContext, labelActions, projectActions } from "./listActions";
import { ManagedRow } from "./ManagedRow";
import { NameForm, type NameNote } from "./NameForm";
import { currentPlatform, searchTooltip, useWideLayout } from "./platform";
import type { Theme } from "./theme";

/** What a label form says about a typed name: taken (adding waits, renaming merges), or one no label can have. */
const labelNote =
  (labels: Label[], renaming: Id | null) =>
  (name: string): NameNote => {
    const taken = existingLabel(labels, name, renaming);
    if (taken === null) {
      const problem = labelNameProblem(name);
      return problem === null ? null : { text: problem, blocks: true };
    }
    return renaming === null
      ? { text: `You already have a label called “${taken}”.`, blocks: true }
      : { text: `Saving merges this label into “${taken}”.`, blocks: false };
  };

const navClass = (active: boolean) => (active ? "nav-item active" : "nav-item");

function SectionHead({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) {
  return (
    <div className="section-head">
      {title}
      <button type="button" className="icon-btn" title={add} onClick={onAdd} {...{ [FORM_TOGGLE]: "" }}>
        <PlusIcon size={16} />
      </button>
    </div>
  );
}

/** A rounded card of sidebar rows; an empty list draws none. */
function NavCard({ children }: { children: React.ReactNode }) {
  return Children.toArray(children).length > 0 ? <div className="nav-card">{children}</div> : null;
}

export function Sidebar({
  view,
  setView,
  renameView,
  holdName,
  loaded,
  theme,
  setTheme,
  icon,
  setIcon,
  searchQuery,
  setSearchQuery,
  onChanged,
  browse = false,
}: {
  view: View;
  setView: (v: View) => void;
  renameView: (v: View) => void;
  holdName: ListContext["holdName"];
  loaded: Loaded;
  theme: Theme;
  /** Picked in Settings; App applies it. */
  setTheme: (t: Theme) => void;
  /** The completion mark, chosen in Settings. */
  icon: CompletionIcon;
  setIcon: (i: CompletionIcon) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onChanged: () => void;
  /** The phone layout's Browse page, inside the main pane's list. */
  browse?: boolean;
}) {
  const wide = useWideLayout();
  const aside = useRef<HTMLElement>(null);
  // What scrolls: the drawer itself, or on Browse the main pane's list around it.
  const scroller = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    scroller.current = browse ? (aside.current?.closest<HTMLElement>(".list-scroll") ?? null) : aside.current;
  }, [browse]);
  const keyboard = useDrawerKeyboard(scroller);
  // On Browse the page holds still while one of its fields has the keyboard, as it did
  // while the drawer was open, so WebKit revealing the field doesn't shift the page.
  useEffect(() => (browse && aside.current ? holdWhileFieldFocused(aside.current) : undefined), [browse]);
  const [showSettings, setShowSettings] = useState(false);
  const [adding, setAdding] = useState<"project" | "label" | "filter" | null>(null);
  const projectField = useRef<HTMLInputElement>(null);
  const labelField = useRef<HTMLInputElement>(null);
  const filterField = useRef<HTMLInputElement>(null);
  const toggle = (what: "project" | "label" | "filter", field: React.RefObject<HTMLInputElement | null>) =>
    openAndFocus(() => setAdding((a) => (a === what ? null : what)), field);
  // Every change reloads; a failed one too (the backend's state is the truth).
  const then = (p: Promise<unknown>) => p.then(onChanged, onChanged);
  const context: ListContext = {
    view,
    setView,
    renameView,
    holdName,
    settle: then,
    all: loaded.all,
    sections: loaded.sections,
    labels: loaded.labels,
  };
  const day = new Date().getDate();
  // A wasm call serializes every task, and a desktop search re-renders this per keystroke.
  const today = localToday();
  const { show: showSubtasks } = useContext(ShowSubtasksContext);
  const counts = useMemo(
    () =>
      sidebarCounts(
        loaded.all,
        loaded.projects,
        loaded.sections,
        loaded.labels,
        loaded.arrangements,
        today,
        UPCOMING_DAYS,
        showSubtasks,
      ),
    [loaded.all, loaded.projects, loaded.sections, loaded.labels, loaded.arrangements, today, showSubtasks],
  );
  const ofProject = (id: Id) => counts.projects.find((c) => c.project_id === id)?.count ?? 0;
  // Saved filters whose query no longer reads (a project, section or label it names is gone).
  const { filters, projects, sections, labels } = loaded;
  const filterProblemOf = useMemo(
    () => filterProblems(filters, { projects, sections, labels }),
    [filters, projects, sections, labels],
  );
  const countOf = { inbox: ofProject(loaded.inbox.id), today: counts.today, upcoming: counts.upcoming };

  const fixed = (kind: "inbox" | "today" | "upcoming", icon: React.ReactNode, label: string) => (
    // biome-ignore lint/a11y/useKeyWithClickEvents: same markup as the Dioxus sidebar (div rows); "/" and Cmd+K open Search.
    // biome-ignore lint/a11y/noStaticElementInteractions: see above.
    <div className={navClass(view.kind === kind)} onClick={() => setView({ kind })}>
      <span className={`nav-icon ${kind}`}>{icon}</span>
      {label}
      {countOf[kind] > 0 ? <span className="count">{countOf[kind]}</span> : null}
    </div>
  );

  return (
    <aside
      ref={aside}
      className={browse ? "sidebar browse" : "sidebar"}
      style={{ "--keyboard-inset": `${keyboard}px` } as React.CSSProperties}
    >
      {browse ? null : (
        <div className="brand">
          <div className="brand-mark" title="Keel">
            <Logo size={36} />
          </div>
          <span className="brand-name">Keel</span>
          <button
            type="button"
            className="icon-btn settings-btn"
            title="Settings"
            onClick={() => setShowSettings(true)}
          >
            <GearIcon />
          </button>
        </div>
      )}
      {/* In body, not the drawer: iOS WebKit clips a fixed element to a scrolling
          ancestor once it overflows (a long drawer, or large text), and Settings
          showed only as wide as the drawer. */}
      {showSettings
        ? createPortal(
            <Settings
              onClose={() => setShowSettings(false)}
              onImported={onChanged}
              icon={icon}
              setIcon={setIcon}
              theme={theme}
              setTheme={setTheme}
            />,
            document.body,
          )
        : null}
      {wide && !browse ? (
        <div className="sidebar-search">
          <span className="sidebar-search-icon">
            <SearchIcon />
          </span>
          {/* On desktop results fill the main area; the phone reaches Search from the header or a swipe left. */}
          <input
            className="sidebar-search-input"
            type="search"
            placeholder="Search"
            title={searchTooltip(currentPlatform())}
            spellCheck={false}
            value={searchQuery}
            onFocus={view.kind !== "search" ? () => setView({ kind: "search" }) : undefined}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearchQuery("");
            }}
          />
        </div>
      ) : null}
      {browse ? null : (
        <div className="nav-card">
          {fixed("inbox", <InboxIcon />, "Inbox")}
          {fixed("today", <TodayIcon day={day} />, "Today")}
          {fixed("upcoming", <UpcomingIcon />, "Upcoming")}
        </div>
      )}

      <SectionHead title="My Projects" add="Add project" onAdd={() => toggle("project", projectField)} />
      {adding === "project" ? (
        <NameForm
          icon={<HashSmallIcon />}
          iconClass="hash"
          placeholder="Project name"
          submitText="Add"
          field={projectField}
          onSubmit={(n) => void then(addProject(n)).then(() => setAdding(null))}
          onClose={() => setAdding(null)}
        />
      ) : null}
      <NavCard>
        {loaded.projects
          .filter((p) => !p.is_inbox)
          .map((p) => {
            const actions = projectActions(p, context);
            return (
              <ManagedRow
                key={p.id}
                name={p.name}
                count={ofProject(p.id)}
                icon={<HashSmallIcon />}
                iconClass="hash"
                active={view.kind === "project" && view.id === p.id}
                warning={actions.warning}
                menuId={`project:${p.id}`}
                onOpen={() => setView({ kind: "project", id: p.id, name: p.name })}
                onRename={actions.rename}
                onDelete={actions.remove}
              />
            );
          })}
      </NavCard>

      <SectionHead title="Labels" add="Add label" onAdd={() => toggle("label", labelField)} />
      {adding === "label" ? (
        <NameForm
          icon={
            <span className="nav-tag">
              <TagIcon />
            </span>
          }
          iconClass="label"
          placeholder="Label name"
          submitText="Add"
          field={labelField}
          noteFor={labelNote(loaded.labels, null)}
          onSubmit={(n) => void then(addLabel(n)).then(() => setAdding(null))}
          onClose={() => setAdding(null)}
        />
      ) : null}
      <NavCard>
        {loaded.labels.map((l) => {
          const actions = labelActions(l, context);
          return (
            <ManagedRow
              key={l.id}
              name={l.name}
              icon={
                <span className="nav-tag" style={{ color: labelTagColor(l.color) }}>
                  <TagIcon />
                </span>
              }
              iconClass="label"
              active={view.kind === "label" && view.name === l.name}
              warning={actions.warning}
              menuId={`label:${l.id}`}
              renameNote={labelNote(loaded.labels, l.id)}
              onOpen={() => setView({ kind: "label", name: l.name })}
              onRename={actions.rename}
              onDelete={actions.remove}
            />
          );
        })}
      </NavCard>

      <SectionHead title="Filters" add="Add filter" onAdd={() => toggle("filter", filterField)} />
      {adding === "filter" ? (
        <FilterForm
          initialName=""
          initialQuery=""
          submitText="Add filter"
          nameRef={filterField}
          names={loaded}
          onSave={(name, query) => {
            setAdding(null);
            addFilter(name, query).then((res) => {
              const id = Object.values(res.id_mapping)[0];
              if (id !== undefined) setView({ kind: "filter", id, name, query });
              onChanged();
            }, onChanged);
          }}
          onCancel={() => setAdding(null)}
        />
      ) : null}
      <NavCard>
        {loaded.filters.map((f) => {
          const actions = filterActions(f, context);
          return (
            <FilterRow
              key={f.id}
              filter={f}
              active={view.kind === "filter" && view.id === f.id}
              warning={actions.warning}
              problem={filterProblemOf.get(f.id)}
              names={loaded}
              onOpen={() => setView({ kind: "filter", id: f.id, name: f.name, query: f.query })}
              onSave={actions.save}
              onDelete={actions.remove}
            />
          );
        })}
      </NavCard>
      {browse ? (
        <div className="nav-card">
          <button type="button" className="nav-item browse-settings" onClick={() => setShowSettings(true)}>
            <span className="nav-icon gear">
              <GearIcon />
            </span>
            <span className="nav-name">Settings</span>
          </button>
        </div>
      ) : null}
    </aside>
  );
}
