// Issue #34: "week day" / "work day" read as "weekday" / "workday". Types each phrase
// into Today's add card (highlight and Repeat pill), saves one task, and reads it back
// through search. Adds a task named "Two word check" to the simulator's data.
const set = (el, value) => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const title = () => document.querySelector(".title-input");
const marks = () => [...document.querySelectorAll(".title-mirror mark.hl")].map((m) => m.textContent);
const repeat = () => document.querySelector('.editor .chips [title^="Repeat"]')?.textContent;

document.querySelector(".add-task-row.view-add")?.click();
await sleep(1500);
title().focus();
for (const text of [
  "Standup every weekday",
  "Standup every week day",
  "Standup every week days",
  "Standup every workday",
  "Standup every work day",
  "Standup every first work day",
  "Standup every last work day",
  "Plan every week day trip",
  "Water every 2 week days",
  "Log work day notes",
  // First and last weekday are working days of the month; other counts stay text.
  "Report every first weekday",
  "Report every last week day",
  "Report every month on the first weekday",
  "Report every second weekday",
]) {
  set(title(), text);
  await sleep(500);
  check(`${JSON.stringify(text)}: marks ${JSON.stringify(marks())}, repeat ${JSON.stringify(repeat())}`);
}

set(title(), "Two word check every work day");
await sleep(2500);
title().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
await sleep(1500);
document.querySelector(".editor-scrim")?.click();
await sleep(1000);

const search = (query) => window.__TAURI__.core.invoke("search", { args: { query } });
const saved = (await search("Two word check")).open[0];
check(`saved: ${JSON.stringify(saved?.content)} due ${JSON.stringify(saved?.due)}`);
for (const query of ["every work day", "every week day", "every weekday"]) {
  const found = (await search(query)).open.some((t) => t.content === "Two word check");
  check(`search ${JSON.stringify(query)} finds it: ${found}`);
}
