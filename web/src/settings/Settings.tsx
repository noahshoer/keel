// The Settings window (the gear in the sidebar, or in Browse's header on the phone): grouped cards of notification
// preferences, the completion mark, the Todoist import and diagnostics
// logging. A full screen on the phone, a dialog on desktop. Notifications are
// per device, so these never sync.
import { type CSSProperties, type ReactNode, useContext, useEffect, useId, useRef, useState } from "react";
import type { MenuKind, PlannedReminder, ReminderSettings, SettingMenu } from "../bindings";
import { localToday } from "../clock";
import { importLine, pickSetting, reminderMenus, upcomingWhen, weekStartMenu } from "../core";
import * as diag from "../diag";
import { setAllDayTime } from "../editor/allDayTime";
import { regionFirstDay } from "../editor/locale";
import { Menu } from "../editor/Menu";
import type { Pop } from "../editor/pop";
import { savedWeekStart, saveWeekStart } from "../editor/weekStart";
import { installPan } from "../gestures/pan";
import { NARROW_MAX } from "../gestures/sheet-rules";
import { invoke } from "../ipc/invoke";
import { COMPLETION_ICONS, type CompletionIcon, iconLabel, saveIcon } from "../lists/completion";
import { ShowSubtasksContext, saveShowSubtasks } from "../lists/showSubtasks";
import { NARROW_QUERY } from "../shell/device";
import {
  CalendarSmallIcon,
  CheckSmallIcon,
  ChevronLeftIcon,
  ClockSmallIcon,
  DoneMark,
  NoDateIcon,
  SunIcon,
  XIcon,
} from "../shell/icons";
import { useLayer } from "../shell/layers";
import { isIos, useWideLayout } from "../shell/platform";
import { THEMES, type Theme, themeName } from "../shell/theme";
import { InfoTip } from "./InfoTip";
import { blockedWarning, projectNameOf, remindersFoot, remindersShown, turnOn } from "./rules";
import { useDelayed } from "./useDelayed";

/** Loads the coming-up list (empty when it fails). */
const upcomingInto = (set: (r: PlannedReminder[]) => void): Promise<void> =>
  invoke("upcoming_reminders", {}).then(set, () => set([]));

/**
 * Settings while it loads: a spinner once loading has taken 300ms, or why it failed. The status
 * line is there from the start, so VoiceOver reads its words when they come; the timer goes
 * with this once the settings arrive.
 */
/** The activity indicator's eight spokes, in turn. */
const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7];

function Loading({ failed }: { failed: boolean }) {
  const slow = useDelayed(300);
  if (failed)
    return (
      <p className="view-sub modal-status" role="status">
        Couldn’t load settings. Open Settings again to retry.
      </p>
    );
  return (
    <>
      {slow ? (
        <div className="modal-loading" aria-hidden="true">
          {SPOKES.map((i) => (
            <i key={i} style={{ "--i": i } as CSSProperties} />
          ))}
        </div>
      ) : null}
      <p className="modal-status sr-only" role="status">
        {slow ? "Loading settings" : ""}
      </p>
    </>
  );
}

/**
 * One setting: its name on the left (with an ⓘ when it has one), its control (the children)
 * on the right. What it does is said in its card's footer, not here.
 */
function SettingRow({
  name,
  info,
  className = "setting-row",
  children,
}: {
  name: string;
  info?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="setting-text">
        <div className="setting-name">{name}</div>
        {info}
      </div>
      {children}
    </div>
  );
}

/** A card's footer: what its settings do, in a sentence or two (HIG grouped-list footer). */
function SettingFoot({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className="setting-foot" id={id}>
      {children}
    </p>
  );
}

/** Which mark fills a task's circle when it's completed (this device). */
function CompletionSetting({
  icon,
  setIcon,
}: {
  icon: CompletionIcon;
  setIcon: (i: CompletionIcon) => void;
}) {
  return (
    <SettingRow className="setting-row completion-setting" name="Completion mark">
      <div className="mark-choices">
        {COMPLETION_ICONS.map((i) => (
          <button
            key={i}
            type="button"
            className={i === icon ? "mark-choice chosen" : "mark-choice"}
            title={iconLabel(i)}
            aria-pressed={i === icon}
            onClick={() => {
              saveIcon(i);
              setIcon(i);
            }}
          >
            <span className="mark-dot">
              <DoneMark icon={i} />
            </span>
            <span className="mark-name">{iconLabel(i)}</span>
          </button>
        ))}
      </div>
    </SettingRow>
  );
}

/** "Start week on": keel-core's menu, with what the region gives named on its choice. */
function WeekStartSetting({
  saved,
  open,
  setOpen,
  onPick,
}: {
  saved: string | null;
  open: Pop;
  setOpen: (p: Pop) => void;
  onPick: (value: string) => void;
}) {
  const m = weekStartMenu(saved, regionFirstDay());
  return (
    <Menu
      id="week-start"
      title="Start week on"
      icon={<CalendarSmallIcon />}
      text={m.text}
      items={m.items}
      selected={m.selected}
      open={open}
      setOpen={setOpen}
      onSelect={onPick}
    />
  );
}

/** System, Light or Dark (this device), first in Appearance. */
function ThemeSetting({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <SettingRow className="setting-row theme-setting" name="Theme">
      <fieldset className="theme-choices" aria-label="Theme">
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            className={t === theme ? "theme-choice chosen" : "theme-choice"}
            aria-pressed={t === theme}
            onClick={() => setTheme(t)}
          >
            {themeName(t)}
          </button>
        ))}
      </fieldset>
    </SettingRow>
  );
}

function Switch({
  on,
  title,
  describedBy,
  disabled = false,
  onClick,
}: {
  on: boolean;
  /** Can't be turned (the system blocks what it controls). */
  disabled?: boolean;
  title: string;
  /** The footer that explains it. */
  describedBy?: string | undefined;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={on ? "switch on" : "switch"}
      role="switch"
      aria-checked={on}
      aria-describedby={describedBy}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="knob" />
    </button>
  );
}

export function Settings({
  onClose,
  onImported,
  icon,
  setIcon,
  theme,
  setTheme,
}: {
  onClose: () => void;
  /** After a batch of imports, so the lists reload. */
  onImported: () => void;
  icon: CompletionIcon;
  setIcon: (i: CompletionIcon) => void;
  theme: Theme;
  /** App applies and remembers it. */
  setTheme: (t: Theme) => void;
}) {
  const [settings, setSettings] = useState<ReminderSettings | null>(null);
  const [failed, setFailed] = useState(false);
  // The settings as last shown, so a pick right after another builds on it.
  const latest = useRef<ReminderSettings | null>(null);
  // One line per imported file.
  const [imports, setImports] = useState<Array<{ ok: boolean; text: string }>>([]);
  const [importing, setImporting] = useState(false);
  const [permission, setPermission] = useState("");
  const [whenClosed, setWhenClosed] = useState<boolean | null>(null);
  const [diagOn, setDiagOn] = useState(false);
  const [upcoming, setUpcoming] = useState<PlannedReminder[]>([]);
  const subtasks = useContext(ShowSubtasksContext);
  const [message, setMessage] = useState<string | null>(null);
  const [open, setOpen] = useState<Pop>(null);
  // This device's "Start week on"; the next calendar opened reads it.
  const [weekStart, setWeekStart] = useState(savedWeekStart);
  const modal = useRef<HTMLDivElement>(null);
  // Each footer's id, for the control it explains.
  const base = useId();
  const footId = (name: string) => `${base}-${name}`;

  const reloadUpcoming = () => upcomingInto(setUpcoming);

  // Touch: a swipe right slides Settings away, back to the sidebar under it.
  // On the phone the screen slides off to the right, as the drawer slid in
  // (the sidebar under it is already open).
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    if (leaving) return;
    if (!window.matchMedia?.(NARROW_QUERY).matches) return onClose();
    setLeaving(true);
    setTimeout(onClose, 260);
  };
  const closeNow = useRef(close);
  closeNow.current = close;
  // Escape: an open menu or InfoTip first, else the screen.
  useLayer(true, () => {
    if (open !== null) setOpen(null);
    else close();
  });
  // One way out: Back on the phone's full screen, × on the desktop dialog (from 900px).
  const wide = useWideLayout();
  const head = (
    <>
      <div className="modal-head">
        {wide ? (
          <button type="button" className="icon-btn modal-close" title="Close" onClick={close}>
            <XIcon />
          </button>
        ) : (
          <button type="button" className="icon-btn back-btn" aria-label="Back" onClick={close}>
            <ChevronLeftIcon />
          </button>
        )}
      </div>
      <h2 className="modal-title">Settings</h2>
    </>
  );
  useEffect(
    () =>
      installPan(document, (ctx) => {
        const screen = modal.current;
        const scrim = screen?.parentElement;
        if (!screen || !scrim || !ctx.inSettings || ctx.blocked || ctx.width > NARROW_MAX) return null;
        const range = screen.offsetWidth;
        return {
          dir: 1,
          range,
          onStart: () => {
            screen.style.transition = "none";
            scrim.style.transition = "none";
          },
          onMove: (p) => {
            screen.style.transform = `translateX(${p * range}px)`;
            scrim.style.opacity = String(1 - p);
          },
          // Carried on, the leaving animation takes over from where it is; otherwise it springs back.
          onEnd: (commit) => {
            if (commit) return closeNow.current();
            screen.style.transition = "transform .26s var(--ease)";
            scrim.style.transition = "opacity .26s var(--ease)";
            screen.style.transform = "";
            scrim.style.opacity = "";
            setTimeout(() => {
              screen.style.transition = "";
              scrim.style.transition = "";
            }, 260);
          },
        };
      }),
    [],
  );

  useEffect(() => {
    void (async () => {
      // A failed read leaves its part of the screen as it was; the diagnostics log says which.
      const ok = <T,>(p: Promise<T>, what: string) =>
        p.then(
          (v) => ({ v }),
          (e: unknown) => {
            diag.log(`settings: ${what} failed: ${diag.describe(e)}`);
            return null;
          },
        );
      const s = await ok(invoke("get_reminder_settings", {}), "get_reminder_settings");
      if (s) {
        latest.current = s.v;
        setSettings(s.v);
      } else setFailed(true);
      const p = await ok(invoke("notification_permission", {}), "notification_permission");
      if (p) setPermission(p.v);
      const c = await ok(invoke("reminders_when_closed", {}), "reminders_when_closed");
      if (c) setWhenClosed(c.v);
      const d = await ok(invoke("diag_enabled", {}), "diag_enabled");
      if (d) setDiagOn(d.v);
      await upcomingInto(setUpcoming);
    })();
  }, []);

  // The screen takes focus as it opens, so Escape reaches it while it loads too.
  useEffect(() => {
    modal.current?.focus();
  }, []);

  // Shows a changed copy at once, saves it, then reloads the preview.
  const save = (next: ReminderSettings) => {
    latest.current = next;
    setSettings(next);
    void (async () => {
      try {
        await invoke("set_reminder_settings", { settings: next });
        // Editors count from it once it's saved.
        setAllDayTime(next.all_day_time);
      } catch (e) {
        setMessage(String(e));
      }
      await reloadUpcoming();
    })();
  };

  // The screen, the same while it loads and once it has: Escape, the swipe back and focus work from the start.
  function shell(children: ReactNode) {
    return (
      // biome-ignore lint/a11y/useKeyWithClickEvents: Escape is the screen's layer; the scrim is a pointer target.
      // biome-ignore lint/a11y/noStaticElementInteractions: same markup as the Dioxus dialog; the scrim closes it.
      <div className={`modal-scrim${leaving ? " leaving" : ""}`} onClick={close}>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: only stops the click reaching the scrim. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: see above. */}
        <div ref={modal} className="modal" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
          {open !== null ? (
            // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the menu (the screen's layer).
            // biome-ignore lint/a11y/noStaticElementInteractions: a transparent backdrop, as in the editor.
            <div className="pop-backdrop" onClick={() => setOpen(null)} />
          ) : null}
          {head}
          {children}
        </div>
      </div>
    );
  }

  if (settings === null) return shell(<Loading failed={failed} />);

  const blocked = permission === "denied";
  const enabled = remindersShown(settings.enabled, permission);
  const ios = isIos();
  const warning = blockedWarning(ios);
  const remindersNote = remindersFoot(whenClosed);
  const remindersFootId = remindersNote !== null ? footId("reminders") : undefined;
  const menus = reminderMenus(settings);
  const pick = (kind: MenuKind) => (value: string) => {
    save(pickSetting(latest.current ?? settings, kind, value));
  };

  const toggle = () => {
    if (blocked) return;
    const s = latest.current ?? settings;
    setMessage(null);
    if (s.enabled) {
      save({ ...s, enabled: false });
      return;
    }
    // Turning on asks the OS for permission first.
    void turnOn(permission, () => invoke("request_notification_permission", {})).then((r) => {
      setPermission(r.permission);
      // A refusal shows as the blocked state (the warning), not a message.
      if (r.granted) save({ ...(latest.current ?? settings), enabled: true });
    });
  };

  const toggleDiag = () => {
    const next = !diagOn;
    setDiagOn(next);
    invoke("set_diag_enabled", { on: next }).then(
      () => diag.setActive(next),
      () => setDiagOn(!next),
    );
  };

  const importFiles = (files: File[]) => {
    if (files.length === 0) return;
    setImporting(true);
    void (async () => {
      for (const file of files) {
        const project = projectNameOf(file.name);
        let line: { ok: boolean; text: string };
        let text: string | null = null;
        try {
          text = await file.text();
        } catch {
          text = null;
        }
        if (text === null) line = { ok: false, text: `${project}: couldn't read the file` };
        else {
          try {
            line = {
              ok: true,
              text: importLine(await invoke("import_todoist_csv", { project_name: project, text })),
            };
          } catch (e) {
            line = { ok: false, text: `${project}: ${String(e)}` };
          }
        }
        setImports((l) => [...l, line]);
      }
      setImporting(false);
      onImported();
    })();
  };

  const menu = (
    id: "offset" | "allday" | "summary",
    kind: MenuKind,
    title: string,
    m: SettingMenu,
    glyph: ReactNode,
  ) => (
    <Menu
      id={id}
      title={title}
      icon={glyph}
      text={m.text}
      items={m.items}
      selected={m.selected}
      open={open}
      setOpen={setOpen}
      onSelect={pick(kind)}
    />
  );

  return shell(
    <>
      <h3 className="modal-section">Notifications</h3>
      <div className="settings-card">
        <SettingRow name="Task reminders">
          <Switch
            on={enabled}
            title="Task reminders"
            describedBy={blocked ? footId("blocked") : remindersFootId}
            disabled={blocked}
            onClick={toggle}
          />
        </SettingRow>
        {blocked ? (
          <div className="setting-warning" id={footId("blocked")}>
            <strong>{warning.title}</strong> {warning.body}
            {ios ? (
              <button
                type="button"
                className="setting-link"
                onClick={() => {
                  invoke("open_app_settings", {}).catch((e: unknown) => setMessage(String(e)));
                }}
              >
                Open iOS Settings
              </button>
            ) : null}
          </div>
        ) : null}
        {message !== null ? <div className="setting-warning">{message}</div> : null}
      </div>
      {remindersNote !== null ? <SettingFoot id={footId("reminders")}>{remindersNote}</SettingFoot> : null}
      <div className={enabled ? "setting-group" : "setting-group disabled"} inert={!enabled}>
        <div className="settings-card">
          <SettingRow name="Default reminder">
            {menu("offset", "Offset", "Default reminder", menus.offset, <ClockSmallIcon />)}
          </SettingRow>
          <SettingRow
            name="Tasks without a time"
            info={
              <InfoTip
                id="allday-info"
                title="Tasks without a time"
                text="Sent on the due day, at the time you pick here. Deadlines with no due time get one that day too."
                open={open}
                setOpen={setOpen}
              />
            }
          >
            {menu("allday", "AllDay", "Tasks without a time", menus.all_day, <CalendarSmallIcon />)}
          </SettingRow>
          <SettingRow name="Daily summary">
            {menu("summary", "Summary", "Daily summary", menus.summary, <SunIcon />)}
          </SettingRow>
        </div>
        <SettingFoot>
          The default reminder is sent for each task with a due time. A task can add its own too.
        </SettingFoot>
        <h3 className="modal-section">Coming up</h3>
        <div className="settings-card">
          <SettingRow name="Test notification">
            <button
              type="button"
              className="btn btn-cancel"
              aria-label="Send test notification"
              onClick={() => {
                invoke("test_notification", {}).catch((e: unknown) => setMessage(String(e)));
              }}
            >
              Send
            </button>
          </SettingRow>
          {upcoming.length === 0 ? (
            <div className="setting-hint upcoming-empty">
              {enabled ? "No reminders in the next two weeks." : "Turn on reminders to see what's coming up."}
            </div>
          ) : (
            <ul className="upcoming-list">
              {upcoming.map((r) => (
                <li key={r.id}>
                  <span className="upcoming-when">{upcomingWhen(r.at, localToday())}</span>
                  <span className="upcoming-title">
                    {r.task_id !== null ? r.title : `Daily summary · ${r.body}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <h3 className="modal-section">Appearance</h3>
      <div className="settings-card">
        <ThemeSetting theme={theme} setTheme={setTheme} />
        <CompletionSetting icon={icon} setIcon={setIcon} />
        <SettingRow name="Start week on">
          <WeekStartSetting
            saved={weekStart}
            open={open}
            setOpen={setOpen}
            onPick={(v) => {
              saveWeekStart(v);
              setWeekStart(v);
            }}
          />
        </SettingRow>
        <SettingRow name="Show sub-tasks in lists">
          <Switch
            on={subtasks.show}
            title="Show sub-tasks in lists"
            describedBy={footId("subtasks")}
            onClick={() => {
              saveShowSubtasks(!subtasks.show);
              subtasks.setShow(!subtasks.show);
            }}
          />
        </SettingRow>
      </div>
      <SettingFoot id={footId("subtasks")}>When off, a task shows its sub-task count instead.</SettingFoot>
      <h3 className="modal-section">Import</h3>
      <div className="settings-card">
        <SettingRow name="From Todoist">
          <label className={importing ? "btn btn-cancel file-btn busy" : "btn btn-cancel file-btn"}>
            {importing ? "Importing…" : "Choose CSV files"}
            <input
              type="file"
              accept=".csv,text/csv"
              multiple
              disabled={importing}
              aria-describedby={footId("import")}
              onChange={(e) => importFiles([...(e.currentTarget.files ?? [])])}
            />
          </label>
        </SettingRow>
        {imports.length > 0 ? (
          <ul className="import-results">
            {imports.map((l, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines are only ever appended.
              <li key={i} className={l.ok ? "ok" : "bad"}>
                {l.ok ? <CheckSmallIcon /> : <NoDateIcon />}
                <span>{l.text}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <SettingFoot id={footId("import")}>
        In Todoist, open a project → ⋯ → Manage data → Export as CSV. Each file becomes a new project.
      </SettingFoot>
      <h3 className="modal-section">Diagnostics</h3>
      <div className="settings-card">
        <SettingRow name="Diagnostics logging">
          <Switch on={diagOn} title="Diagnostics logging" describedBy={footId("diag")} onClick={toggleDiag} />
        </SettingRow>
      </div>
      <SettingFoot id={footId("diag")}>Writes a log for bug reports. Off by default.</SettingFoot>
    </>,
  );
}
