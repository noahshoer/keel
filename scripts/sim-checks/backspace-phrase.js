// Issue #39: backspacing a parsed phrase. The first Backspace after a highlight turns it
// plain; every later one must leave the fragment ("frida", "fri", ...) plain, not light
// it up again. Typing the phrase back reads it as a phrase.
const set = (el, value) => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const title = () => document.querySelector(".title-input");
const marks = () => [...document.querySelectorAll(".title-mirror mark.hl")].map((m) => m.textContent);

// One Backspace at the end of the text, as WebKit does it: keydown first, and the
// delete happens only if the app didn't prevent it.
const backspace = async () => {
  const t = title();
  t.setSelectionRange(t.value.length, t.value.length);
  const down = new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, cancelable: true });
  t.dispatchEvent(down);
  if (!down.defaultPrevented) set(t, t.value.slice(0, -1));
  await sleep(150);
  t.setSelectionRange(t.value.length, t.value.length);
};

document.querySelector(".add-task-row.view-add")?.click();
await sleep(1500);
title().focus();
set(title(), "Call mom friday");
await sleep(300);
check(`typed: highlights ${JSON.stringify(marks())}`);

const seen = [];
for (let i = 0; i < 8; i++) {
  await backspace();
  seen.push(`${JSON.stringify(title().value)} -> ${JSON.stringify(marks())}`);
}
seen.forEach((s, i) => check(`backspace ${i + 1}: ${s}`));

// Back to "Call mom " and retype the phrase: it highlights again.
set(title(), "Call mom ");
await sleep(200);
set(title(), "Call mom friday");
await sleep(300);
check(`retyped: highlights ${JSON.stringify(marks())}`);
