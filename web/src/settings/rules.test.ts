import { expect, it } from "vitest";
import { blockedWarning, deliveryNote, projectNameOf, remindersFoot, remindersShown, turnOn } from "./rules";

it("the switch's footer is the delivery note (a block is the warning's job)", () => {
  expect(remindersFoot(true)).toBe(deliveryNote(true));
  expect(remindersFoot(false)).toBe(deliveryNote(false));
  // Not known yet: no footer rather than a guess.
  expect(remindersFoot(null)).toBeNull();
});

it("blocked, the reminders show off and their rows are dead, whatever was saved", () => {
  expect(remindersShown(true, "denied")).toBe(false);
  expect(remindersShown(false, "denied")).toBe(false);
  expect(remindersShown(true, "granted")).toBe(true);
  expect(remindersShown(true, "prompt")).toBe(true);
  expect(remindersShown(true, "")).toBe(true);
  expect(remindersShown(false, "granted")).toBe(false);
});

it("the blocked warning names iOS Settings only on iOS", () => {
  expect(blockedWarning(true)).toEqual({
    title: "Notifications are off for Keel in iOS Settings.",
    body: "No reminders will arrive until you turn them on there.",
  });
  expect(blockedWarning(false).title).toBe("Notifications are off for Keel in your system settings.");
  expect(blockedWarning(false).body).toBe("No reminders will arrive until you turn them on there.");
});

it("the delivery note describes only this device", () => {
  const phone = deliveryNote(true);
  expect(phone.includes("closed") && !phone.includes("computer")).toBe(true);
  const desktop = deliveryNote(false);
  expect(desktop.includes("open") && !desktop.includes("iPhone")).toBe(true);
});

it("a file's project name is its last path part without .csv", () => {
  expect(projectNameOf("Travel.csv")).toBe("Travel");
  expect(projectNameOf("C:\\exports\\Home.CSV")).toBe("Home");
  expect(projectNameOf("/tmp/a/Work")).toBe("Work");
  expect(projectNameOf("Notes.csv.csv")).toBe("Notes");
  expect(projectNameOf("a.CSV.csv")).toBe("a");
});

it("turning on asks for permission only when not granted", async () => {
  let asked = 0;
  const request = async () => {
    asked += 1;
    return "granted";
  };
  expect(await turnOn("granted", request)).toEqual({ permission: "granted", granted: true });
  expect(asked).toBe(0);
  expect(await turnOn("prompt", request)).toEqual({ permission: "granted", granted: true });
  expect(asked).toBe(1);
  expect(await turnOn("prompt", async () => "denied")).toEqual({ permission: "denied", granted: false });
  expect(
    await turnOn("prompt", async () => {
      throw new Error("no");
    }),
  ).toEqual({ permission: "denied", granted: false });
});
