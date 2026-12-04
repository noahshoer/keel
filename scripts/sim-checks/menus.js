// The four menus (HIG step 11): a task's long press, the task view's •••, a
// sidebar row's long press and a page's •••. For each it logs the menu's box,
// its items (role, checked state, height, label and icon colors), what dims
// the page and where focus is, then tries each way of closing it. Nothing is
// deleted or changed: no item is chosen.
//
// Each menu holds still on screen for a while, so screenshots taken at fixed
// seconds line up from one build to the next. The script starts 4 s after
// launch, so a hold at script time t is a screenshot at about 4 + t s:
//
//   scripts/sim-check.sh <udid> scripts/sim-checks/menus.js \
//     tasklong@9 taskmore@21 sidebar@33 sidebarlast@42 pagemore@54 end@62
const t0 = Date.now();
const until = async (s) => { const wait = t0 + s * 1000 - Date.now(); if (wait > 0) await sleep(wait); };
const px = (v) => Math.round(v);
const box = (el) => { const r = el.getBoundingClientRect(); return `${px(r.left)},${px(r.top)} ${px(r.width)}x${px(r.height)}`; };
const MENUS = '.task-menu, .row-menu, .tv-head-actions .popover.menu, [role="menu"]';
const menu = () => document.querySelector(MENUS);
const state = () => (menu() ? 'open' : 'closed');
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
const touch = async (el, hold) => {
  const r = el.getBoundingClientRect();
  const t = new Touch({ identifier: 1, target: el, clientX: r.left + 40, clientY: r.top + r.height / 2 });
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], changedTouches: [t] }));
  await sleep(hold);
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [t] }));
};
const rightClick = (el) => {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 10 }));
};
// A tap somewhere far from the menu: what dims the page if there is one.
const outside = async () => {
  const scrim = document.querySelector('.pop-backdrop, .menu-backdrop');
  const at = scrim ?? document.querySelector('.main-head, .page-head') ?? document.body;
  const t = new Touch({ identifier: 2, target: at, clientX: 20, clientY: 20 });
  at.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t], changedTouches: [t] }));
  at.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t] }));
  at.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 20, clientY: 20 }));
  return scrim ? scrim.className : at.className || at.tagName;
};
const scroll = () => {
  const s = document.querySelector('.main-scroll, .list-scroll, .main') ?? document.scrollingElement;
  s.dispatchEvent(new Event('scroll'));
};

const describe = (name) => {
  const m = menu();
  if (!m) { check(`${name}: NO MENU`); return; }
  const cs = getComputedStyle(m);
  check(`${name}: menu ${box(m)} right gap ${px(innerWidth - m.getBoundingClientRect().right)} role ${m.getAttribute('role') ?? '-'} class ${m.className} radius ${cs.borderRadius} bg ${cs.backgroundColor}`);
  const items = [...m.querySelectorAll('button, [role^="menuitem"], .confirm-text')];
  items.forEach((it, i) => {
    const label = it.querySelector('.menu-label') ?? it;
    const icon = it.querySelector('.menu-icon, .menu-check');
    check(`${name}: item ${i + 1} ${it.getAttribute('role') ?? it.tagName.toLowerCase()} "${it.textContent.trim()}" checked ${it.getAttribute('aria-checked') ?? '-'} h ${px(it.getBoundingClientRect().height)} label ${getComputedStyle(label).color} icon ${icon ? getComputedStyle(icon).color : '-'} class ${it.className}`);
  });
  const lifted = document.querySelector('.lifted, [data-lifted]');
  const scrim = document.querySelector('.pop-backdrop, .menu-backdrop');
  const head = document.querySelector('.view-head');
  const zs = lifted ? ` z ${getComputedStyle(lifted).zIndex} over header ${head ? getComputedStyle(head).zIndex : '-'} and + ${getComputedStyle(document.querySelector('.fab') ?? document.body).zIndex}` : '';
  check(`${name}: dims ${lifted ? `lifted ${lifted.className.split(' ')[0]}${zs} shadow ${getComputedStyle(lifted).boxShadow.slice(0, 40)}` : 'no lifted row'}; scrim ${scrim ? `${scrim.className} ${getComputedStyle(scrim).backgroundColor}` : 'none'}`);
  const a = document.activeElement;
  check(`${name}: focus ${m.contains(a) ? `in menu "${a.textContent.trim()}"` : (a?.className || a?.tagName)}`);
};
// Opens, describes, holds until `holdEnd` (script seconds), then checks the
// menu is not mid-animation at the hold's middle.
const hold = async (name, holdEnd) => {
  await sleep(600);
  describe(name);
  const m = menu();
  const mid = (Date.now() - t0) / 1000 + (holdEnd - (Date.now() - t0) / 1000) / 2;
  await until(mid);
  const running = m ? m.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length : 0;
  check(`${name}: hold to ${holdEnd}s, ${running} animations running at ${mid.toFixed(1)}s, menu ${state()}`);
  await until(holdEnd);
};
const tryClose = async (name, way, open, act) => {
  await open();
  await sleep(500);
  if (!menu()) { check(`${name}: close by ${way}: did not reopen`); return; }
  const what = await act();
  await sleep(500);
  check(`${name}: close by ${way}${typeof what === 'string' ? ` (${what})` : ''}: ${state()}`);
  if (menu()) { escape(); await sleep(300); }
};

// 1. A task's long press, on Today.
const rows = [...document.querySelectorAll('.task')];
const task = rows.find((r) => r.querySelector('.task-subtasks')) ?? rows[0];
check(`page ${document.querySelector('.page-title, h1')?.textContent ?? '?'}, ${rows.length} tasks, chose "${task?.querySelector('.task-content')?.textContent}"`);
await touch(task.querySelector('.task-body'), 700);
await hold('tasklong', 7);
escape();
await sleep(400);
await tryClose('tasklong', 'outside tap', () => rightClick(task.querySelector('.task-body')), outside);
await tryClose('tasklong', 'Escape', () => rightClick(task.querySelector('.task-body')), escape);
await tryClose('tasklong', 'scroll', () => rightClick(task.querySelector('.task-body')), scroll);
check(`tasklong: right click opens ${(rightClick(task.querySelector('.task-body')), await sleep(400), state())}`);
escape();
await sleep(400);

// 2. The task view's ••• on a task with sub-tasks ("Done with sub-tasks").
await until(11);
task.querySelector('.task-body').click();
await sleep(2500);
const more = () => document.querySelector('.tv-more');
check(`taskview: ${document.querySelector('.tv-title, .task-view textarea')?.value ?? '?'}, ••• ${more() ? box(more()) : 'missing'}`);
more()?.click();
await hold('taskmore', 19);
await tryClose('taskmore', '••• again', () => {}, () => more().click());
await tryClose('taskmore', 'Escape', () => more().click(), escape);
await tryClose('taskmore', 'outside tap', () => more().click(), outside);
check(`taskmore: view still open ${!!document.querySelector('.task-view')}`);
escape();
await sleep(1200);
if (document.querySelector('.task-view')) { document.querySelector('.tv-close')?.click(); await sleep(1200); }

// 3. A sidebar row's long press: the first row, then the last (opens above).
await until(24);
document.querySelector('.menu-btn').click();
await sleep(800);
const navRows = [...document.querySelectorAll('.sidebar .nav-item[data-menu-id]')];
const first = navRows[0];
await touch(first, 650);
await hold('sidebar', 31);
escape();
await sleep(400);
await tryClose('sidebar', 'outside tap', () => first.dispatchEvent(new Event('keel-row-press')), outside);
await tryClose('sidebar', 'Escape', () => first.dispatchEvent(new Event('keel-row-press')), escape);
await tryClose('sidebar', 'scroll', () => first.dispatchEvent(new Event('keel-row-press')), scroll);
check(`sidebar: right click opens ${(rightClick(first), await sleep(400), state())}`);
escape();
await sleep(400);
const last = navRows[navRows.length - 1];
last.scrollIntoView({ block: 'end' });
const bar = document.querySelector('.sidebar');
check(`sidebarlast: sidebar ${bar.scrollHeight} tall in ${bar.clientHeight}, viewport ${innerHeight}`);
await sleep(300);
await touch(last, 650);
await hold('sidebarlast', 40);
const lr = last.getBoundingClientRect();
const mr = menu()?.getBoundingClientRect();
check(`sidebarlast: row ${px(lr.top)}-${px(lr.bottom)}, menu ${mr ? `${px(mr.top)}-${px(mr.bottom)} (${mr.bottom <= lr.top ? 'above' : 'below'})` : 'none'}`);
escape();
await sleep(400);

// 4. A project page's •••.
document.querySelector('.sidebar').scrollTop = 0;
first.click();
await sleep(1500);
const viewMore = () => document.querySelector('.view-more');
check(`page: ${document.querySelector('.page-title, h1')?.textContent ?? '?'}, ••• ${viewMore() ? box(viewMore()) : 'missing'}`);
await until(46);
viewMore()?.click();
await hold('pagemore', 52);
await tryClose('pagemore', '••• again', () => {}, () => viewMore().click());
await tryClose('pagemore', 'outside tap', () => viewMore().click(), outside);
await tryClose('pagemore', 'Escape', () => viewMore().click(), escape);
await tryClose('pagemore', 'scroll', () => viewMore().click(), scroll);
check('done');
