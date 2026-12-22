// Navigation (HIG step 14): where each top-level place is reached from and how
// many taps it takes, the boxes of the header, the tab bar, the Search button,
// the + and the safe areas, and what the keyboard, the task view sheet and the
// swipes do. Changes no data (deletes the filter the seed made). Screenshots
// (scripts/sim-check.sh <udid> this-file ...; launch-relative, the script
// starts 4 s in, each screen holds 3 s from its T):
//   navigation-seed.js first, then
//   today@8 browse@13 middrag@18 search@23 taskview@28 addcard@35 edge@45 settings@50 end@88
// `hold <name>` marks when a screen is still; check them against the shot times.
// (Before step 14 the second and seventh shots were the drawer; 611a151 has that version.)
const t0 = Date.now();
const until = async (T) => { const w = T * 1000 - (Date.now() - t0); if (w > 0) await sleep(w); };
const hold = async (name) => { await check(`hold ${name} t+${((Date.now() - t0) / 1000 + 4).toFixed(1)}`); };
const r = (sel) => {
  const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
  if (!el) return `${sel}: none`;
  const b = el.getBoundingClientRect();
  return `${typeof sel === 'string' ? sel : el.className} ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`;
};
// A touch's events all go to the element it started on, as on the phone (pan.ts listens there).
let held = document.body;
const touch = (type, x, y) => {
  if (type === 'touchstart') held = document.elementFromPoint(x, y) ?? document.body;
  const t = new Touch({ identifier: 1, target: held, clientX: x, clientY: y });
  held.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true }));
};
const drag = async (x0, dx, y = 420, end = true) => {
  touch('touchstart', x0, y);
  for (let i = 1; i <= 8; i++) { await sleep(16); touch('touchmove', x0 + (dx * i) / 8, y); }
  if (end) touch('touchend', x0 + dx, y);
};
const title = () => document.querySelector('main.main .view-title')?.textContent?.trim() ?? '?';
const tab = (name) => [...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes(name));
const current = () => [...document.querySelectorAll('.tab-bar [aria-current="page"]')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')).join(',');
const barHidden = () => document.querySelector('.tab-bar')?.hidden ?? 'no bar';
const escapeIn = (el) => (el ?? document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
/** What is drawn at the bar's middle: the bar, or what covers it. */
const atBar = () => {
  const b = document.querySelector('.tab-tabs')?.getBoundingClientRect();
  if (!b) return 'no bar';
  const el = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
  if (el?.closest('.tab-bar')) return 'bar';
  const over = el?.closest('.tv-sheet, .modal-scrim, .editor, .sheet');
  return `covered by ${over ? over.className.split(' ')[0] : el?.className}`;
};

// Safe areas, through a probe padded by env().
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
document.body.append(probe);
const ps = getComputedStyle(probe);
await check(`viewport ${innerWidth}x${innerHeight}; safe top ${ps.paddingTop} bottom ${ps.paddingBottom} left ${ps.paddingLeft} right ${ps.paddingRight}`);
probe.remove();

// 1. Today.
await until(1);
await check(`page "${title()}" current ${current()}; ${r('.view-head')}; ${r('main.main .back-btn')}; ${r('.view-head .search-btn')}; ${r('.fab')}; ${r('.sidebar')}`);
await check(`bar ${r('.tab-tabs')}; ${r('.tab-search')}; tabs ${[...document.querySelectorAll('.tab-btn')].map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`).join(' / ')}`);
await hold('today');

// 2. Browse.
await until(6);
tab('Browse').click();
await sleep(1500);
const cards = [...document.querySelectorAll('.sidebar.browse .nav-card')];
await check(`browse "${title()}" current ${current()}; cards ${cards.length}: ${cards.map((c) => c.querySelectorAll('.nav-item').length).join('/')}; ${r('.view-head .settings-btn')}; fab ${!!document.querySelector('.fab')}; counts ${[...document.querySelectorAll('.sidebar.browse .nav-item .count')].map((c) => c.textContent).join(',')}`);
await hold('browse');

// 3. Search dragged in from Today, held part way.
await until(11);
tab('Today').click();
await sleep(1200);
await drag(330, -150, 420, false);
await sleep(300);
await check(`mid-drag: --push ${document.querySelector('.app')?.style.getPropertyValue('--push')}, search screen ${!!document.querySelector('.search-input')}, ghost ${!!document.querySelector('.view-ghost.push')}`);
await hold('middrag');
await sleep(2200);
touch('touchend', 180, 420);
await sleep(900);
await check(`released short and slow: page "${title()}"`);

// 4. Search by its swipe left, then its swipe right back.
await until(16);
await drag(330, -220);
await sleep(1500);
document.activeElement?.blur();
await sleep(600);
await check(`after swipe left: search ${!!document.querySelector('.search-input')}; current ${current()}; ${r('main.main .back-btn')}; title "${title()}"; fab ${!!document.querySelector('.fab')}; bar ${barHidden() ? 'hidden' : 'shown'}`);
await hold('search');
await until(20);
await drag(40, 240);
await sleep(1500);
await check(`swipe right on Search: page "${title()}" current ${current()}`);

// 5. Task view sheet over the bar.
await until(21);
document.querySelector('.task-body')?.click();
await sleep(2000);
document.activeElement?.blur();
await check(`task view: ${r('.tv-sheet')}; at the bar: ${atBar()}`);
await hold('taskview');
await until(25);
await drag(6, 250);
await sleep(1200);
await check(`edge swipe on top-level task view: sheet ${!!document.querySelector('.tv-sheet .task-view')}, back ${!!document.querySelector('.tv-back')}, page "${title()}"`);
document.querySelector('.tv-scrim')?.click();
await sleep(1500);
await check(`after scrim tap: sheet ${!!document.querySelector('.tv-sheet .task-view')}`);

// 6. Add card with the keyboard up: the bar hides.
await until(27);
document.querySelector('.fab')?.click();
await sleep(1500);
await check(`add card: ${r('.editor.on-keyboard')}; --kb ${getComputedStyle(document.documentElement).getPropertyValue('--kb') || '-'}; visualViewport ${Math.round(visualViewport.height)}; bar ${barHidden() ? 'hidden' : 'SHOWN'}`);
await hold('addcard');
await until(32);
escapeIn(document.querySelector('form.editor textarea, form.editor input'));
await sleep(800);
escapeIn(document.querySelector('form.editor textarea, form.editor input'));
await sleep(1000);
await check(`after Escape: card ${!!document.querySelector('.editor.on-keyboard')}, bar ${barHidden() ? 'hidden' : 'shown'}`);

// 7. Edge swipes: nothing on a tab's first page; Back on a page opened from Browse.
await until(33);
await drag(6, 250);
await sleep(1200);
await check(`edge swipe on Today: page "${title()}", ghost ${!!document.querySelector('.view-ghost')}`);
tab('Browse').click();
await sleep(1200);
document.querySelector('.sidebar.browse [data-menu-id^="project:"]')?.click();
await sleep(1500);
await check(`opened from Browse: "${title()}" ${r('main.main .back-btn')} current ${current()}`);
await drag(6, 250);
await sleep(1500);
await check(`edge swipe on it: page "${title()}"`);
await hold('edge');

// 8. Settings from Browse (it covers the bar).
await until(43);
document.querySelector('.view-head .settings-btn')?.click();
await sleep(1500);
await check(`settings: ${r('.modal-title')}; ${r('.modal-head .back-btn')}; at the bar: ${atBar()}`);
await hold('settings');
await until(47);
document.querySelector('.modal-head .back-btn')?.click();
await sleep(1200);

// 9. Each place from Today: what it takes to get there.
await until(48);
const fromToday = async () => { tab('Today').click(); await sleep(1000); };
// Browse shows where it was; a second tap goes to its root (a third tap in all).
const browseRoot = async () => {
  tab('Browse').click();
  await sleep(1000);
  if (title() === 'Browse') return 1;
  tab('Browse').click();
  await sleep(1000);
  return 2;
};
for (const name of ['Inbox', 'Upcoming']) {
  await fromToday();
  tab(name).click();
  await sleep(1200);
  await check(`place ${name.toLowerCase()}: 1 tap (tab); landed "${title()}"`);
}
await fromToday();
await check(`place today: 1 tap (tab; again, it scrolls to the top); landed "${title()}"`);
for (const [name, sel] of [['project', 'project:'], ['label', 'label:'], ['filter', 'filter:']]) {
  await fromToday();
  const taps = (await browseRoot()) + 1;
  const row = document.querySelector(`.sidebar.browse [data-menu-id^="${sel}"]`);
  const label = row?.querySelector('.nav-name')?.textContent ?? row?.textContent?.trim();
  row?.click();
  await sleep(1400);
  await check(`place ${name} "${label}": ${taps} taps (Browse${taps === 3 ? ' twice, it showed another page' : ''}, row); landed "${title()}"`);
}
await fromToday();
document.querySelector('.tab-search').click();
await sleep(1200);
await check(`place search: 1 tap (the Search button) or a swipe left; on Search ${!!document.querySelector('.search-input')}`);
await fromToday();
const toSettings = (await browseRoot()) + 1;
document.querySelector('.view-head .settings-btn')?.click();
await sleep(1200);
await check(`place settings: ${toSettings} taps (Browse, Settings); open ${!!document.querySelector('.modal-title')}`);
document.querySelector('.modal-head .back-btn')?.click();
await sleep(1200);
await fromToday();
// The filter navigation-seed.js made.
const act = (action) => window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id: null, action } } });
const seeded = (await window.__TAURI__.core.invoke('list_filters', { args: {} })).find((f) => f.name === 'Zz step14 nav');
if (seeded) await act({ type: 'filter_delete', id: seeded.id });
await check(`cleanup: seeded filter ${seeded ? 'deleted' : 'MISSING (run navigation-seed.js first)'}`);
