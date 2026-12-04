// The narrow layout's tab bar (HIG step 14): Inbox · Today · Upcoming · Browse
// in a capsule floating over the list, and Search as a round button at its
// trailing end. It hides while the keyboard is up (the keyboard would cover
// it, and WebKit may scroll the page). What each tap shows is app/tabs.ts.
import { TABS, type Tab } from "../app/tabs";
import { useKeyboard } from "../editor/keyboardAnchor";
import { BrowseIcon, InboxIcon, SearchIcon, TodayIcon, UpcomingIcon } from "./icons";

type BarTab = (typeof TABS)[number];

/** Each tab's name and icon (Today's shows the date). */
const TAB_LOOK: Record<BarTab, { name: string; icon: (day: number) => React.ReactNode }> = {
  inbox: { name: "Inbox", icon: () => <InboxIcon /> },
  today: { name: "Today", icon: (day) => <TodayIcon day={day} /> },
  upcoming: { name: "Upcoming", icon: () => <UpcomingIcon /> },
  browse: { name: "Browse", icon: () => <BrowseIcon /> },
};

/** The bar as drawn: `current` is the tab showing; `hidden` while the keyboard is up. */
export function TabBarView({
  current,
  day,
  hidden,
  onTab,
}: {
  current: Tab;
  day: number;
  hidden: boolean;
  onTab: (tab: Tab) => void;
}) {
  const page = (t: Tab) => (t === current ? "page" : undefined);
  return (
    <div className="tab-bar" hidden={hidden} data-keyboard={hidden ? "up" : undefined}>
      <nav className="tab-tabs" aria-label="Tabs">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={t === current ? "tab-btn on" : "tab-btn"}
            aria-current={page(t)}
            onClick={() => onTab(t)}
          >
            {TAB_LOOK[t].icon(day)}
            <span className="tab-label">{TAB_LOOK[t].name}</span>
          </button>
        ))}
      </nav>
      <button
        type="button"
        className={current === "search" ? "tab-search on" : "tab-search"}
        aria-label="Search"
        aria-current={page("search")}
        onClick={() => onTab("search")}
      >
        <SearchIcon />
      </button>
    </div>
  );
}

/** The bar, hidden while the keyboard is up. */
export function TabBar(props: { current: Tab; day: number; onTab: (tab: Tab) => void }) {
  const { up } = useKeyboard(true);
  return <TabBarView {...props} hidden={up} />;
}
