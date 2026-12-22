// Every visible element's box on four screens, one `[check] box …` line each,
// so two builds can be compared with scripts/layout-diff.sh (Dynamic Type: the
// default text size must keep today's layout to the half pixel). The screens:
// Today, the view of the first task with sub-tasks (or the first task) and its
// description field, the add
// card with a typed title, and Settings. Also runs pasted into a browser console
// after defining `check` (e.g. console.log) and `sleep`.
const half = (v) => Math.round(v * 2) / 2;
// Classes that only say what a moment of animation or scrolling is doing, left out
// of the element's key so two runs line up.
const TRANSIENT = /^(pills-run-|keyboard-|drawer-|view-(in|out|open|push|swap)|dragging|pressed|lifted|closing|opening)/;
const pathOf = (el) => {
  const parts = [];
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const tag = e.tagName.toLowerCase();
    const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter((c) => c && !TRANSIENT.test(c)).sort().join('.') : '';
    const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.tagName === e.tagName) : [e];
    parts.unshift(`${tag}${cls ? `.${cls}` : ''}:${same.indexOf(e) + 1}`);
  }
  return parts.join('>');
};
// Waits until nothing on the page has moved for 300ms (drawers, sheets and pill
// rows animate at their own pace), up to 8s.
const settle = async () => {
  const shape = () => [...document.body.querySelectorAll('*')].map((el) => {
    const r = el.getBoundingClientRect();
    return `${half(r.x)},${half(r.y)},${half(r.width)},${half(r.height)},${el.scrollLeft},${el.scrollTop}`;
  }).join('|');
  let last = shape();
  let still = 0;
  for (let t = 0; t < 8000 && still < 300; t += 100) {
    await sleep(100);
    const now = shape();
    still = now === last ? still + 100 : 0;
    last = now;
  }
};
const snap = async (screen) => {
  await settle();
  let n = 0;
  for (const el of document.body.querySelectorAll('*')) {
    // An icon's box counts; the shapes inside it don't (WebKit snaps their boxes
    // to whole pixels on its own, a pixel either way, with nothing moving).
    if (el.ownerSVGElement) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    const scroll = el.scrollLeft || el.scrollTop ? ` scroll ${el.scrollLeft},${el.scrollTop}` : '';
    check(`box ${screen} ${pathOf(el)} ${half(r.x)},${half(r.y)},${half(r.width)},${half(r.height)} ${s.fontSize} ${s.lineHeight}${scroll}`);
    n++;
  }
  check(`screen ${screen} ${n} boxes, root ${getComputedStyle(document.documentElement).fontSize}, text-size ${document.documentElement.dataset.textSize ?? '-'}`);
};
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

await snap('today');

const parent = [...document.querySelectorAll('.task-row')].find((r) => r.querySelector('.task-subtasks')) ?? document.querySelector('.task-row');
parent?.querySelector('.task-body')?.click();
await sleep(2000);
document.activeElement?.blur();
await sleep(300);
await snap('taskview');
// The description field open (its line height is set apart from its font size at 900px and up).
[...document.querySelectorAll('.tv-pill')].find((p) => /Description/.test(p.textContent))?.click();
await sleep(800);
document.activeElement?.blur();
await snap('description');
escape();
await sleep(1500);

document.querySelector('.fab')?.click();
await sleep(1500);
const title = document.querySelector('.on-keyboard textarea.title-input');
if (title) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(title, 'Call the dentist to move my cleaning appointment today 5pm p2 @errand');
  title.dispatchEvent(new Event('input', { bubbles: true }));
}
await sleep(1000);
title?.blur();
await sleep(300);
await snap('addcard');
escape();
await sleep(1000);
escape();
await sleep(1000);

// Browse (HIG step 14), then Settings from its gear.
[...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes('Browse'))?.click();
await sleep(1500);
await snap('browse');
document.querySelector('.view-head .settings-btn')?.click();
await sleep(1500);
await snap('settings');
