import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { PlannedReminder, ReminderSettings } from "../bindings";
import type { CommandName } from "../ipc/commands";
import { mockHandlers } from "../ipc/mock";
import { savedIcon } from "../lists/completion";
import { ShowSubtasksContext, savedShowSubtasks } from "../lists/showSubtasks";
import { stubMedia, stubMediaLive } from "../test/media";
import { loadCoreForTests } from "../test/wasm";
import { Settings } from "./Settings";

beforeAll(() => {
  loadCoreForTests();
});

afterEach(() => {
  delete window.__TAURI__;
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Call = { cmd: string; args: Record<string, unknown> };

/** The mock backend with some commands replaced; records every call. */
function backend(
  overrides: Partial<Record<CommandName, (args: Record<string, unknown>) => Promise<unknown>>> = {},
) {
  const calls: Call[] = [];
  window.__TAURI__ = {
    core: {
      invoke: (cmd, payload) => {
        const args = (payload?.["args"] ?? {}) as Record<string, unknown>;
        calls.push({ cmd, args });
        const own = overrides[cmd as CommandName];
        if (own) return own(args);
        const h = mockHandlers[cmd as CommandName] as (a: unknown) => Promise<unknown>;
        return h(args);
      },
    },
  };
  return calls;
}

const saves = (calls: Call[]) =>
  calls.filter((c) => c.cmd === "set_reminder_settings").map((c) => c.args["settings"] as ReminderSettings);

/** Renders Settings with spies for its callbacks. */
function mount(props: Partial<Parameters<typeof Settings>[0]> = {}) {
  const onClose = vi.fn();
  const onImported = vi.fn();
  const setIcon = vi.fn();
  const setTheme = vi.fn();
  render(
    <Settings
      onClose={onClose}
      onImported={onImported}
      icon="wave"
      setIcon={setIcon}
      theme="system"
      setTheme={setTheme}
      {...props}
    />,
  );
  return { onClose, onImported, setIcon, setTheme };
}

/** Renders Settings and waits until it has loaded. */
async function open(props: Partial<Parameters<typeof Settings>[0]> = {}) {
  const spies = mount(props);
  await screen.findByText("Task reminders");
  return spies;
}

const never = () => new Promise<never>(() => {});

const reminderSwitch = () => screen.getByTitle("Task reminders");
const diagSwitch = () => screen.getByTitle("Diagnostics logging");

it("shows every section with the stored values", async () => {
  backend();
  await open();
  for (const h of ["Notifications", "Appearance", "Diagnostics", "Import"])
    expect(screen.getByText(h)).toBeTruthy();
  expect(reminderSwitch().className).toBe("switch on");
  expect(reminderSwitch().getAttribute("aria-checked")).toBe("true");
  // The switch says On or Off itself; the row carries no subtitle repeating it.
  expect(screen.queryByText("On")).toBeNull();
  expect(screen.getByTitle("Default reminder").textContent).toContain("At the due time");
  expect(screen.getByTitle("Tasks without a time").textContent).toContain("9 AM");
  expect(screen.getByTitle("Daily summary").textContent).toContain("Off");
  expect(diagSwitch().getAttribute("aria-checked")).toBe("false");
  // The focus effect runs after the commit that shows the values, so wait for it.
  await waitFor(() => expect(document.activeElement).toBe(document.querySelector(".modal")));
  await waitFor(() => expect(feet()[0]).toBe("Reminders appear while Keel is open on this computer."));
});

/** Each footer's text, in page order. */
const feet = () => [...document.querySelectorAll(".setting-foot")].map((f) => f.textContent);

it("runs Notifications, Coming up, Appearance, Import, Diagnostics, each heading over a card", async () => {
  backend();
  render(
    <Settings
      onClose={() => {}}
      onImported={() => {}}
      icon="wave"
      setIcon={() => {}}
      theme="system"
      setTheme={() => {}}
    />,
  );
  await screen.findByText("Task reminders");
  const heads = [...document.querySelectorAll(".modal-section")];
  expect(heads.map((h) => h.textContent)).toEqual([
    "Notifications",
    "Coming up",
    "Appearance",
    "Import",
    "Diagnostics",
  ]);
  for (const head of heads) expect(head.nextElementSibling?.className).toBe("settings-card");
  expect(document.querySelectorAll(".settings-card")).toHaveLength(6);
  for (const row of document.querySelectorAll(".setting-row")) {
    expect(row.closest(".settings-card")).not.toBeNull();
  }
});

it("explanations sit in footers under their cards, not in the rows", async () => {
  backend({ reminders_when_closed: async () => true });
  await open();
  await waitFor(() => expect(feet()).toHaveLength(5));
  expect(document.querySelector(".setting-row .setting-hint")).toBeNull();
  expect(feet()).toEqual([
    "Reminders arrive even when Keel is closed.",
    "The default reminder is sent for each task with a due time. A task can add its own too.",
    "When off, a task shows its sub-task count instead.",
    "In Todoist, open a project → ⋯ → Manage data → Export as CSV. Each file becomes a new project.",
    "Writes a log for bug reports. Off by default.",
  ]);
  for (const foot of document.querySelectorAll(".setting-foot"))
    expect(foot.previousElementSibling?.className).toBe("settings-card");
  // The completion mark explains itself with its pictures.
  expect(screen.queryByText(/Fills the circle/)).toBeNull();
  // The page-bottom note became the switch's footer.
  expect(document.querySelector(".modal-foot")).toBeNull();
});

it("each switch is described by its footer, for VoiceOver", async () => {
  backend({ reminders_when_closed: async () => true });
  await open();
  await waitFor(() => expect(feet()).toHaveLength(5));
  const describedBy = (el: Element) =>
    document.getElementById(el.getAttribute("aria-describedby") ?? "")?.textContent;
  expect(describedBy(reminderSwitch())).toBe("Reminders arrive even when Keel is closed.");
  expect(describedBy(screen.getByTitle("Show sub-tasks in lists"))).toBe(
    "When off, a task shows its sub-task count instead.",
  );
  expect(describedBy(diagSwitch())).toBe("Writes a log for bug reports. Off by default.");
});

it("the ⓘ beside Tasks without a time opens a short note; Escape closes it before Settings", async () => {
  backend();
  const { onClose } = await open();
  const info = screen.getByRole("button", { name: "About tasks without a time" });
  expect(info.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(info);
  expect(info.getAttribute("aria-expanded")).toBe("true");
  const tip = document.querySelector(".popover.info-tip");
  expect(info.getAttribute("aria-controls")).toBe(tip?.id);
  expect(tip?.textContent).toBe(
    "Tasks without a timeSent on the due day, at the time you pick here. Deadlines with no due time get one that day too.",
  );
  fireEvent.keyDown(document.querySelector(".modal") as HTMLElement, { key: "Escape" });
  expect(document.querySelector(".popover.info-tip")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  // A second tap closes it too, and a menu opening takes its place.
  fireEvent.click(info);
  fireEvent.click(info);
  expect(document.querySelector(".popover.info-tip")).toBeNull();
  fireEvent.click(info);
  fireEvent.click(screen.getByTitle("Daily summary"));
  expect(document.querySelector(".popover.info-tip")).toBeNull();
  expect(document.querySelector(".popover.menu")).toBeTruthy();
});

it("Back closes it too, for the phone's full screen", async () => {
  backend();
  const onClose = vi.fn();
  render(
    <Settings
      onClose={onClose}
      onImported={() => {}}
      icon="wave"
      setIcon={() => {}}
      theme="system"
      setTheme={() => {}}
    />,
  );
  await screen.findByText("Task reminders");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("the delivery note follows reminders_when_closed", async () => {
  backend({ reminders_when_closed: async () => true });
  await open();
  await waitFor(() => expect(feet()[0]).toBe("Reminders arrive even when Keel is closed."));
});

it("turning reminders off saves them off and greys the group", async () => {
  const calls = backend();
  await open();
  fireEvent.click(reminderSwitch());
  await waitFor(() => expect(saves(calls)).toHaveLength(1));
  expect(saves(calls)[0]?.enabled).toBe(false);
  expect(reminderSwitch().className).toBe("switch");
  expect(document.querySelector(".setting-group")?.className).toBe("setting-group disabled"); // Out of Tab's and VoiceOver's reach too, not only the pointer's.
  expect(document.querySelector(".setting-group")?.hasAttribute("inert")).toBe(true);
  fireEvent.click(reminderSwitch());
  await waitFor(() => expect(document.querySelector(".setting-group")?.hasAttribute("inert")).toBe(false));
});

it("turning on while the system denies ends in the blocked state and saves nothing", async () => {
  const calls = backend({
    get_reminder_settings: async () => ({
      enabled: false,
      offset_minutes: 0,
      all_day_time: null,
      daily_summary: null,
    }),
    notification_permission: async () => "prompt",
    request_notification_permission: async () => "denied",
  });
  await open();
  fireEvent.click(reminderSwitch());
  await screen.findByText("Notifications are off for Keel in your system settings.");
  expect(saves(calls)).toHaveLength(0);
  expect(reminderSwitch().className).toBe("switch");
  expect(screen.queryByText(/Allow them for Keel/)).toBeNull();
});

const SAVED_ON = { enabled: true, offset_minutes: 0, all_day_time: null, daily_summary: null };
const blockedBackend = () =>
  backend({ get_reminder_settings: async () => SAVED_ON, notification_permission: async () => "denied" });

it("blocked by the system: a warning in the card, the switch off and dead, the rows inert", async () => {
  const calls = blockedBackend();
  await open();
  await screen.findByText("Notifications are off for Keel in your system settings.");
  expect(screen.getByText("No reminders will arrive until you turn them on there.")).toBeTruthy();
  expect(document.querySelector(".settings-card .setting-warning")).toBeTruthy();
  expect(reminderSwitch().className).toBe("switch");
  expect(reminderSwitch().getAttribute("aria-checked")).toBe("false");
  expect(reminderSwitch().hasAttribute("disabled")).toBe(true);
  const warning = document.querySelector(".setting-warning");
  expect(reminderSwitch().getAttribute("aria-describedby")).toBe(warning?.id);
  expect(document.querySelector(".setting-group")?.className).toBe("setting-group disabled");
  expect(document.querySelector(".setting-group")?.hasAttribute("inert")).toBe(true);
  // No gray blocked footer; the delivery note is all that's left.
  expect(feet().some((f) => f?.includes("blocked"))).toBe(false);
  fireEvent.click(reminderSwitch());
  expect(calls.some((c) => c.cmd === "request_notification_permission")).toBe(false);
  expect(saves(calls)).toHaveLength(0);
  // Desktop: no button.
  expect(screen.queryByText("Open iOS Settings")).toBeNull();
});

it("blocked on iOS: the warning names iOS Settings and a button opens Keel's page there", async () => {
  vi.stubGlobal("navigator", { platform: "iPhone", maxTouchPoints: 5, userAgent: "iPhone" });
  const calls = blockedBackend();
  await open();
  await screen.findByText("Notifications are off for Keel in iOS Settings.");
  fireEvent.click(screen.getByRole("button", { name: "Open iOS Settings" }));
  await waitFor(() => expect(calls.some((c) => c.cmd === "open_app_settings")).toBe(true));
});

it("granted: no warning, the saved switch and rows as before", async () => {
  vi.stubGlobal("navigator", { platform: "iPhone", maxTouchPoints: 5, userAgent: "iPhone" });
  backend({ get_reminder_settings: async () => SAVED_ON });
  await open();
  expect(document.querySelector(".setting-warning")).toBeNull();
  expect(screen.queryByText("Open iOS Settings")).toBeNull();
  expect(reminderSwitch().className).toBe("switch on");
  expect(reminderSwitch().hasAttribute("disabled")).toBe(false);
  expect(document.querySelector(".setting-group")?.hasAttribute("inert")).toBe(false);
});

it("turning on asks the system, then saves them on", async () => {
  const calls = backend({
    get_reminder_settings: async () => ({
      enabled: false,
      offset_minutes: 0,
      all_day_time: null,
      daily_summary: null,
    }),
    notification_permission: async () => "prompt",
  });
  await open();
  fireEvent.click(reminderSwitch());
  await waitFor(() => expect(saves(calls)).toHaveLength(1));
  expect(calls.some((c) => c.cmd === "request_notification_permission")).toBe(true);
  expect(saves(calls)[0]?.enabled).toBe(true);
});

it("two picks in a row each save the latest settings", async () => {
  const calls = backend();
  await open();
  fireEvent.click(screen.getByTitle("Default reminder"));
  fireEvent.click(screen.getByText("5 minutes before"));
  fireEvent.click(screen.getByTitle("Daily summary"));
  fireEvent.click(screen.getByText("7:30 AM"));
  await waitFor(() => expect(saves(calls)).toHaveLength(2));
  expect(saves(calls)[1]).toEqual({
    enabled: true,
    offset_minutes: 5,
    all_day_time: "09:00:00",
    daily_summary: "07:30:00",
  });
  expect(screen.getByTitle("Daily summary").textContent).toContain("7:30 AM");
});

it("a failed save shows its error", async () => {
  backend({ set_reminder_settings: () => Promise.reject("disk full") });
  await open();
  fireEvent.click(screen.getByTitle("Tasks without a time"));
  fireEvent.click(screen.getByText("No reminder"));
  await screen.findByText("disk full");
});

it("sends a test notification", async () => {
  const calls = backend();
  await open();
  // "Send" on screen, beside its row's name; VoiceOver hears the whole thing.
  fireEvent.click(screen.getByRole("button", { name: "Send test notification" }));
  await waitFor(() => expect(calls.some((c) => c.cmd === "test_notification")).toBe(true));
});

it("lists what's coming up, the daily summary by its body", async () => {
  const at = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T17:00:00`;
  };
  const upcoming: PlannedReminder[] = [
    { id: 1, task_id: "t1", at: at(new Date()), title: "Call mom", body: "" },
    { id: 2, task_id: null, at: at(new Date()), title: "Keel", body: "3 tasks due today" },
  ];
  backend({ upcoming_reminders: async () => upcoming });
  await open();
  const rows = await waitFor(() => {
    const r = document.querySelectorAll(".upcoming-list li");
    expect(r).toHaveLength(2);
    return r;
  });
  expect(rows[0]?.querySelector(".upcoming-when")?.textContent).toBe("Today 5 PM");
  expect(rows[0]?.querySelector(".upcoming-title")?.textContent).toBe("Call mom");
  expect(rows[1]?.querySelector(".upcoming-title")?.textContent).toBe("Daily summary · 3 tasks due today");
});

it("the empty list says why", async () => {
  backend();
  await open();
  expect(screen.getByText("No reminders in the next two weeks.")).toBeTruthy();
  fireEvent.click(reminderSwitch());
  await screen.findByText("Turn on reminders to see what's coming up.");
});

it("a completion mark choice is stored and passed up", async () => {
  backend();
  const { setIcon } = await open();
  const choices = document.querySelectorAll(".mark-choice");
  expect([...choices].map((c) => c.textContent)).toEqual(["Waterline", "Pine", "Pine + reflection"]);
  expect(choices[0]?.className).toBe("mark-choice chosen");
  fireEvent.click(screen.getByTitle("Pine"));
  expect(setIcon).toHaveBeenCalledWith("pine");
  expect(savedIcon()).toBe("pine");
});

it("the sub-tasks switch is off by default, and is stored and passed up", async () => {
  backend();
  const setShow = vi.fn();
  render(
    <ShowSubtasksContext value={{ show: false, setShow }}>
      <Settings
        onClose={vi.fn()}
        onImported={vi.fn()}
        icon="wave"
        setIcon={vi.fn()}
        theme="system"
        setTheme={() => {}}
      />
    </ShowSubtasksContext>,
  );
  await screen.findByText("Task reminders");
  expect(savedShowSubtasks()).toBe(false);
  const toggle = screen.getByTitle("Show sub-tasks in lists");
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(toggle);
  expect(setShow).toHaveBeenCalledWith(true);
  expect(savedShowSubtasks()).toBe(true);
});

it("the diag switch saves, and flips back when that fails", async () => {
  const calls = backend();
  await open();
  fireEvent.click(diagSwitch());
  await waitFor(() =>
    expect(calls.some((c) => c.cmd === "set_diag_enabled" && c.args["on"] === true)).toBe(true),
  );
  expect(diagSwitch().getAttribute("aria-checked")).toBe("true");
  // Back off, so the page's logging hooks aren't left on for other tests.
  fireEvent.click(diagSwitch());
  await waitFor(() => expect(diagSwitch().getAttribute("aria-checked")).toBe("false"));
});

it("a failed diag switch flips back", async () => {
  backend({ set_diag_enabled: () => Promise.reject("no") });
  await open();
  fireEvent.click(diagSwitch());
  expect(diagSwitch().getAttribute("aria-checked")).toBe("true");
  await waitFor(() => expect(diagSwitch().getAttribute("aria-checked")).toBe("false"));
});

it("imports each file in order, one line each, then reloads once", async () => {
  const calls = backend({
    import_todoist_csv: async (args) => {
      if (args["project_name"] === "Bad") return Promise.reject("not a Todoist CSV export");
      return {
        project_id: "p",
        project_name: args["project_name"],
        tasks: 2,
        sections: 1,
        labels_created: 0,
        comments: 0,
        kept_as_text: 0,
      };
    },
  });
  const { onImported } = await open();
  const input = document.querySelector<HTMLInputElement>(".file-btn input");
  expect(input?.accept).toBe(".csv,text/csv");
  expect(input?.multiple).toBe(true);
  const files = [new File(["TYPE,CONTENT\n"], "Travel.csv"), new File(["x"], "Bad.csv")];
  await act(async () => {
    fireEvent.change(input as HTMLInputElement, { target: { files } });
  });
  await waitFor(() => expect(document.querySelectorAll(".import-results li")).toHaveLength(2));
  const lines = [...document.querySelectorAll(".import-results li")];
  expect(lines.map((l) => [l.className, l.textContent])).toEqual([
    ["ok", "Travel: 2 tasks, 1 section"],
    ["bad", "Bad: not a Todoist CSV export"],
  ]);
  const sent = calls.filter((c) => c.cmd === "import_todoist_csv");
  expect(sent.map((c) => c.args["project_name"])).toEqual(["Travel", "Bad"]);
  expect(sent[0]?.args["text"]).toBe("TYPE,CONTENT\n");
  expect(onImported).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Choose CSV files")).toBeTruthy();
});

it("Escape closes an open menu first, then the dialog", async () => {
  backend();
  const { onClose } = await open();
  fireEvent.click(screen.getByTitle("Default reminder"));
  expect(document.querySelector(".popover.menu")).toBeTruthy();
  expect(document.querySelector(".pop-backdrop")).toBeTruthy();
  const modal = document.querySelector(".modal") as HTMLElement;
  fireEvent.keyDown(modal, { key: "Escape" });
  expect(document.querySelector(".popover.menu")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.keyDown(modal, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("the scrim and the × close it; a click inside doesn't", async () => {
  stubMedia({ wide: true });
  backend();
  const { onClose } = await open();
  fireEvent.click(document.querySelector(".modal") as HTMLElement);
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(within(document.querySelector(".modal-head") as HTMLElement).getByTitle("Close"));
  fireEvent.click(document.querySelector(".modal-scrim") as HTMLElement);
  expect(onClose).toHaveBeenCalledTimes(2);
});

it.each([
  [false, "Back"],
  [true, "Close"],
])("one way out (wide %s): %s", async (wide, name) => {
  stubMedia({ wide });
  backend();
  await open();
  const head = within(document.querySelector(".modal-head") as HTMLElement);
  expect(head.getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.title)).toEqual([name]);
});

it("while it loads: the title and Back at once; the status line from the start, filled with the spinner after 300 ms", async () => {
  vi.useFakeTimers();
  stubMedia({ wide: false });
  backend({ get_reminder_settings: never });
  const { onClose } = mount();
  expect(screen.getByRole("heading", { name: "Settings" })).toBeTruthy();
  expect(screen.queryByText("Loading…")).toBeNull();
  // There from the start, so VoiceOver reads it when it fills.
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("");
  await act(async () => {
    vi.advanceTimersByTime(299);
  });
  expect(status.textContent).toBe("");
  expect(document.querySelector(".modal-loading")).toBeNull();
  await act(async () => {
    vi.advanceTimersByTime(1);
  });
  expect(screen.getByRole("status")).toBe(status);
  expect(status.textContent).toBe("Loading settings");
  expect(document.querySelector(".modal-loading")).not.toBeNull();
  // HIG step 18 (B2): the iOS activity indicator, eight spokes.
  expect(document.querySelectorAll(".modal-loading > i")).toHaveLength(8);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("while it loads, Escape closes it and the screen has focus", async () => {
  stubMedia({ wide: true });
  backend({ get_reminder_settings: never });
  const { onClose } = mount();
  const modal = document.querySelector(".modal") as HTMLElement;
  await waitFor(() => expect(document.activeElement).toBe(modal));
  fireEvent.keyDown(modal, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("settings that fail to load say so instead of spinning", async () => {
  backend({ get_reminder_settings: () => Promise.reject(new Error("db locked")) });
  mount();
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe(
      "Couldn’t load settings. Open Settings again to retry.",
    ),
  );
  expect(document.querySelector(".modal-loading")).toBeNull();
});

it("keeps focus on the dismiss button when the window crosses 900px (× becomes Back)", async () => {
  backend();
  const media = stubMediaLive({ wide: true });
  await open();
  screen.getByTitle("Close").focus();
  act(() => media.setWide(false));
  const back = screen.getByRole("button", { name: "Back" });
  expect(document.activeElement).toBe(back);
});

it("Appearance starts with the theme: System, Light and Dark, the one in use pressed", async () => {
  backend();
  const { setTheme } = mount({ theme: "light" });
  const group = await screen.findByRole("group", { name: "Theme" });
  const appearance = screen.getByText("Appearance").nextElementSibling as HTMLElement;
  expect(appearance.firstElementChild?.contains(group)).toBe(true);
  const buttons = within(group).getAllByRole("button");
  expect(buttons.map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
    ["System", "false"],
    ["Light", "true"],
    ["Dark", "false"],
  ]);
  fireEvent.click(buttons[2] as HTMLElement);
  expect(setTheme).toHaveBeenCalledWith("dark");
});

it("Start week on shows Monday by default, and a pick is kept on this device", async () => {
  backend();
  localStorage.removeItem("week-start");
  try {
    await open();
    const button = screen.getByTitle("Start week on");
    expect(button.textContent).toContain("Monday");
    fireEvent.click(button);
    expect(screen.getByText("Saturday")).toBeTruthy();
    expect(screen.getByText(/^Region \(/)).toBeTruthy();
    fireEvent.click(screen.getByText("Sunday"));
    expect(localStorage.getItem("week-start")).toBe("sunday");
    expect(screen.getByTitle("Start week on").textContent).toContain("Sunday");
  } finally {
    localStorage.removeItem("week-start");
  }
});
