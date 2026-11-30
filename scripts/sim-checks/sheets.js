// Sheets (HIG step 10): opens Today's filter sheet and sort panel, and the task
// view's Reminders and Date pickers, records every box on each (the
// `[check] box …` lines scripts/layout-diff.sh compares) and what each sheet
// has (grabber, Done / ×, scrim), then tries each way of closing it: a swipe
// down on its top, a tap on the scrim, Escape. Changes no data: the filter is
// typed and cleared without closing on it, and the sheet is swiped, tapped or
// escaped closed (Today's saved filter is checked to be unchanged at the end).
// Each screen holds 5 s for its screenshot; `t+` in the check lines is seconds since launch (the scenario starts 4 s in).
//   scripts/sim-check.sh <udid> scripts/sim-checks/sheets.js filter-kb@9 filter@14 sort@21 reminders@32 date@40 end@48
const q = (s) => document.querySelector(s);
const half = (v) => Math.round(v * 2) / 2;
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
const settle = async () => {
  const shape = () => [...document.body.querySelectorAll('*')].map((el) => {
    const r = el.getBoundingClientRect();
    return `${half(r.x)},${half(r.y)},${half(r.width)},${half(r.height)}`;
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
// Only the boxes of what's open on top (the sheet or picker and what it hangs from), so the list behind doesn't swamp the diff.
const snap = async (screen, root) => {
  await settle();
  let n = 0;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (el.ownerSVGElement) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') continue;
    check(`box ${screen} ${pathOf(el)} ${half(r.x)},${half(r.y)},${half(r.width)},${half(r.height)} ${s.fontSize} ${s.lineHeight}`);
    n++;
  }
  check(`screen ${screen} ${n} boxes, viewport ${innerWidth}x${innerHeight}`);
};
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
// A one-finger swipe down from the element's top, as a phone sends it (on the element itself: pan.ts listens there).
const swipeDown = async (el, dy = 320) => {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y0 = r.top + 12;
  const touch = (y) => new Touch({ identifier: 7, target: el, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y });
  const fire = (type, y) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch(y)], targetTouches: type === 'touchend' ? [] : [touch(y)], changedTouches: [touch(y)] }));
  fire('touchstart', y0);
  for (let i = 1; i <= 10; i++) { await sleep(16); fire('touchmove', y0 + (dy * i) / 10); }
  fire('touchend', y0 + dy);
  await sleep(900);
};
// What a sheet has: a grabber, a Done or × button, a scrim behind it.
const anatomy = (name, sheet) => {
  const r = sheet.getBoundingClientRect();
  const btns = [...sheet.querySelectorAll('button')].slice(0, 3).map((b) => (b.getAttribute('aria-label') || b.textContent).trim()).join(' | ');
  const grab = !!sheet.querySelector('[class*="grabber"]');
  const scrim = !!q('.arrange-scrim, .sheet-scrim');
  const safe = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
  check(`${name}: top ${half(r.top)} bottom ${half(r.bottom)} of ${innerHeight} (safe-bottom ${safe}), grabber ${grab}, scrim ${scrim}, first buttons: ${btns}`);
};
const t0 = performance.now() - 4000;
const mark = (name) => check(`${name} t+${((performance.now() - t0) / 1000).toFixed(1)}`);
const hold = async (name) => { mark(`hold ${name}`); await sleep(5000); };
const navRow = (name) =>
  [...document.querySelectorAll('.sidebar .nav-card > div')].find((el) => el.textContent.includes(name));
// A tab, or a row on Browse (HIG step 14).
const tabBtn = (name) => [...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes(name));
const goto = async (name) => {
  if (tabBtn(name)) { tabBtn(name).click(); await sleep(1500); return; }
  tabBtn('Browse')?.click();
  await sleep(1200);
  navRow(name)?.click();
  await sleep(1500);
};
// Filter and Sort sit in the header's View options menu (HIG step 15).
const openPanel = async (label) => {
  q('main.main .view-options')?.click();
  await sleep(400);
  [...document.querySelectorAll('.menu-list [role="menuitem"]')]
    .find((i) => (i.getAttribute('aria-label') ?? i.textContent).startsWith(label))
    ?.click();
  await sleep(800);
  return q('.arrange-panel');
};
const arrangedBefore = JSON.stringify(await window.__TAURI__.core.invoke('list_arrangements', { args: {} }));

await goto('Today');

// Filter sheet: open, keyboard down, snapshot; then the three ways out.
let sheet = await openPanel('Filter');
check(`filter: open ${!!sheet}`);
if (sheet) {
  // The field takes focus as it opens: the keyboard is up (when the simulator shows one).
  await settle();
  anatomy('filter-kb', sheet);
  check(`filter-kb: --kb ${getComputedStyle(document.documentElement).getPropertyValue('--kb') || '-'}, --vv-h ${getComputedStyle(document.documentElement).getPropertyValue('--vv-h') || '-'}, focus ${document.activeElement?.tagName}`);
  await hold('filter-kb');
  document.activeElement?.blur();
  await sleep(600);
  anatomy('filter', sheet);
  await snap('filter', sheet);
  await hold('filter');
  await swipeDown(sheet.querySelector('.sheet-head, .arrange-panel-head') ?? sheet);
  check(`filter: closed by swipe down ${!q('.arrange-panel')}`);
  if (q('.arrange-panel')) { q('.sheet-scrim, .arrange-scrim')?.click(); await sleep(800); }
  check(`filter: closed (scrim as a fallback) ${!q('.arrange-panel')}`);
}

// Sort panel.
sheet = await openPanel('Sort');
check(`sort: open ${!!sheet}`);
if (sheet) {
  anatomy('sort', sheet);
  await snap('sort', sheet);
  await hold('sort');
  const done = sheet.querySelector('.sheet-done');
  check(`sort: Done ${done ? `"${done.textContent}"` : 'none'}`);
  done?.click();
  await sleep(800);
  check(`sort: closed by Done ${!q('.arrange-panel')}`);
  if (q('.arrange-panel')) { escape(); await sleep(800); }
  else { await openPanel('Sort'); escape(); await sleep(800); }
  check(`sort: closed by Escape ${!q('.arrange-panel')}`);
  if (q('.arrange-panel')) { q('.sheet-scrim, .arrange-scrim')?.click(); await sleep(800); }
}

// The task view's pickers: the first task on Today.
q('.task-row .task-body')?.click();
await sleep(2000);
document.activeElement?.blur();
await sleep(300);
const field = (re) =>
  [...document.querySelectorAll('.tv-sheet .tv-field-btn, .tv-sheet .tv-pill')].find((b) => re.test(b.textContent) || re.test(b.title ?? ''));
// The open picker: a popover in the task view (before step 10), or its own sheet over it.
const PICKER = '.tv-sheet .popover, .picker-sheet';
// `first`: the first way to close it ("swipe" or "escape"); the scrim is the fallback.
const picker = async (name, re, first) => {
  const btn = field(re);
  check(`${name}: button ${btn ? `"${btn.textContent.trim()}"` : 'none'}`);
  if (!btn) return;
  btn.click();
  await sleep(1000);
  const pop = q(PICKER);
  if (!pop) { check(`${name}: no popover`); return; }
  const r = pop.getBoundingClientRect();
  const head = q('.tv-head')?.getBoundingClientRect();
  const title = q('.tv-title')?.getBoundingClientRect();
  check(`${name}: popover ${half(r.left)},${half(r.top)} ${half(r.width)}x${half(r.height)} bottom ${half(r.bottom)} of ${innerHeight}; head ${head ? `${half(head.top)}-${half(head.bottom)}` : '-'}; title ${title ? `${half(title.top)}-${half(title.bottom)}` : '-'}; covers title ${!!title && r.top < title.bottom && r.bottom > title.top}`);
  anatomy(name, pop);
  await snap(name, pop);
  await hold(name);
  if (first === 'swipe') {
    await swipeDown(pop.querySelector('.sheet-head') ?? pop);
    check(`${name}: closed by swipe down ${!q(PICKER)}`);
  } else {
    escape();
    await sleep(700);
    check(`${name}: closed by Escape ${!q(PICKER)}`);
  }
  if (q(PICKER)) { q('.sheet-scrim, .tv-sheet .pop-backdrop')?.click(); await sleep(700); }
  check(`${name}: closed (scrim as a fallback) ${!q(PICKER)}`);
  check(`${name}: task view still open ${!!q('.tv-sheet')}`);
};
check(`taskview: open ${!!q('.tv-sheet')}`);
await picker('reminders', /Remind/, 'swipe');
await picker('date', /^(\+ )?Date$|Today|Tomorrow|Yesterday|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/, 'escape');
escape();
await sleep(1200);
if (q('.tv-sheet')) { q('.tv-scrim')?.click(); await sleep(1200); }

const arrangedAfter = JSON.stringify(await window.__TAURI__.core.invoke('list_arrangements', { args: {} }));
mark('end');
check(`arrangements unchanged ${arrangedAfter === arrangedBefore ? 'PASS' : 'FAIL'}`);
