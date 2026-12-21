// The top bar (HIG step 15): on each kind of page, the header's controls (name,
// box, aria-label), how many taps reach Filter, Sort, Show completed, Edit and
// Delete, the active filter / sort sub-heading, the sheets and the menu open,
// and the collapsed header with a long title beside the icons. Run
// top-bar-seed.js first; this deletes what it made. Screenshots
// (scripts/sim-check.sh <udid> this-file ...; launch-relative, the script
// starts 4 s in, each screen holds from its T until the next one):
//   today@8 inbox@12 upcoming@16 project@24 filter-sheet@27 sort@32 menu@37
//   collapsed@42 label@51 filter-page@57 browse@60 search@64 end@72
// `hold <name>` marks when a screen is still; check them against the shot times.
const t0 = Date.now();
const until = async (T) => { const w = T * 1000 - (Date.now() - t0); if (w > 0) await sleep(w); };
const hold = async (name) => { await check(`hold ${name} t+${((Date.now() - t0) / 1000 + 4).toFixed(1)}`); };
const q = (s) => document.querySelector(s);
const box = (el) => { const b = el.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
const head = () => q('main.main .view-head');
const title = () => q('main.main .view-title')?.textContent?.trim() ?? '?';
const tab = (name) => [...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes(name));
const escapeIn = (el) => (el ?? document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
/** Picks an item from View options (step 15), or presses the header button of that name (before). */
const pick = async (name) => {
  const direct = [...head().querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === name);
  if (direct) { direct.click(); return; }
  q('main.main .view-head .view-options')?.click();
  await sleep(500);
  [...document.querySelectorAll('.menu-list [role^="menuitem"]')].find((i) => (i.getAttribute('aria-label') ?? i.textContent).startsWith(name))?.click();
};
const doneIn = (root) => [...(root?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Done');

const openTab = async (name) => { tab(name).click(); await sleep(1300); };
const fromBrowse = async (match) => {
  await openTab('Browse');
  if (q('main.main .back-btn')) { q('main.main .back-btn').click(); await sleep(1000); }
  const row = [...document.querySelectorAll('.sidebar.browse .nav-item')].find(match);
  if (!row) { await check('FAILED no Browse row'); return; }
  row.click();
  await sleep(1400);
};

/** Every control in the header: its class, box and name. */
const controls = async (page) => {
  const items = [...head().querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  await check(`${page} "${title()}": head ${box(head())}; ${items.length} controls: ${items.map((b) => `${b.className.replace('icon-btn ', '')} ${box(b)} "${b.getAttribute('aria-label') ?? b.textContent.trim()}"${b.hasAttribute('aria-pressed') ? ` pressed=${b.getAttribute('aria-pressed')}` : ''}`).join(' | ') || 'none'}`);
};

/** How many taps reach each action: a header button is 1, an item in a header menu 2 (Delete's question one more). */
const taps = async (page) => {
  // Exact names: the •••'s "Filter options" is not Filter.
  const direct = (name) => [...head().querySelectorAll('button')].some((b) => b.offsetParent !== null && b.getAttribute('aria-label') === name);
  const found = {};
  for (const n of ['Filter', 'Sort', 'Show completed', 'Hide completed']) if (direct(n)) found[n] = 1;
  const menus = [...head().querySelectorAll('button[aria-haspopup="menu"]')];
  for (const m of menus) {
    m.click();
    await sleep(500);
    for (const item of document.querySelectorAll('.menu-list [role^="menuitem"]')) {
      // A hinted item is named "Filter, odd": the action is the part before the comma.
      const label = (item.getAttribute('aria-label') ?? item.textContent.trim()).split(', ')[0];
      found[label] ??= label === 'Delete' ? '2+confirm' : 2;
    }
    m.click();
    await sleep(500);
  }
  await check(`${page} taps: ${Object.entries(found).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
};

const subheading = async (page) => {
  const chips = [...document.querySelectorAll('main.main .arrange-bar .arrange-chip')];
  await check(`${page} sub-heading: ${chips.length ? chips.map((c) => `"${c.textContent.trim()}" ${box(c)}`).join(' | ') : 'none'}; first card ${q('main.main .task-card') ? box(q('main.main .task-card')) : 'none'}`);
};

const page = async (name) => { await controls(name); await subheading(name); await taps(name); };

// 1–3. The tabs' first pages.
await until(1);
await openTab('Today');
await page('today');
await hold('today');
await until(5);
await openTab('Inbox');
await page('inbox');
await hold('inbox');
await until(9);
await openTab('Upcoming');
await page('upcoming');
await hold('upcoming');

// 4. The seeded project: long name, active filter and sort.
await until(13);
await fromBrowse((r) => r.textContent.includes('Zz step15'));
await page('project');
await hold('project');

// 5. Its filter sheet, keyboard up.
await until(21);
await pick('Filter');
await sleep(1100);
await check(`filter sheet: ${q('.sheet') ? box(q('.sheet')) : 'none'}; focus ${document.activeElement?.tagName}.${document.activeElement?.className}; --kb ${getComputedStyle(document.documentElement).getPropertyValue('--kb') || '-'}`);
await hold('filter-sheet');
await until(25);
escapeIn(q('.sheet textarea'));
await sleep(900);
await check(`filter sheet closed ${!q('.sheet')}; focus back on "${document.activeElement?.getAttribute('aria-label')}"`);

// 6. Its sort panel.
await until(26);
await pick('Sort');
await sleep(1000);
await check(`sort panel: ${q('.sheet') ? box(q('.sheet')) : 'none'}; title "${q('.sheet .sheet-title, .sheet h2')?.textContent ?? '?'}"`);
await hold('sort');
await until(30);
const done = doneIn(q('.sheet'));
if (done) done.click(); else escapeIn(document.activeElement);
await sleep(900);
await check(`sort closed ${!q('.sheet')}; focus back on "${document.activeElement?.getAttribute('aria-label')}"`);

// 7. Its View options menu (step 15; before it, the ••• menu).
await until(31);
const menuButton = q('main.main .view-head .view-options') ?? q('main.main .view-head .view-more');
menuButton?.click();
await sleep(900);
const menu = q('.menu-list');
await check(`menu "${menu?.getAttribute('aria-label')}" ${menu ? box(menu.parentElement) : 'none'}: ${[...(menu?.querySelectorAll('[role^="menuitem"]') ?? [])].map((i) => `${i.getAttribute('aria-label') ?? i.textContent.trim()} (${i.getAttribute('role')}${i.hasAttribute('aria-checked') ? ` checked=${i.getAttribute('aria-checked')}` : ''})`).join(', ')}`);
await hold('menu');
await until(34);
await check(`menu button expanded: ${menuButton?.getAttribute('aria-expanded')}; described by "${document.getElementById(menuButton?.getAttribute('aria-describedby') ?? '')?.textContent ?? 'nothing'}"`);
menuButton?.click();
await sleep(600);

// 8. Scrolled down the long list: the large title under the bar, the small one in it.
await until(35);
const list = q('main.main .list-scroll');
list.scrollTop = 600;
await sleep(1200);
const t = q('main.main .view-title').getBoundingClientRect();
const icons = [...head().querySelectorAll('button')].filter((b) => b.offsetParent !== null && !b.classList.contains('back-btn'));
const firstIcon = Math.min(...icons.map((b) => b.getBoundingClientRect().left));
await check(`collapsed: title under ${head().dataset.titleUnder}, title ${Math.round(t.left)}..${Math.round(t.right)} (text ${q('main.main .view-title').scrollWidth > q('main.main .view-title').clientWidth ? 'truncated' : 'whole'}), first icon at ${Math.round(firstIcon)}, clear ${t.right <= firstIcon}, head ${box(head())}`);
await hold('collapsed');

// 9. A label.
await until(39);
list.scrollTop = 0;
await fromBrowse((r) => r.dataset.menuId?.startsWith('label:'));
await page('label');
await hold('label');

// 10. The seeded filter.
await until(47);
await fromBrowse((r) => r.textContent.includes('Zz step15 filter'));
await page('filter');
await hold('filter-page');

// 11. Browse.
await until(54);
await openTab('Browse');
if (q('main.main .back-btn')) { q('main.main .back-btn').click(); await sleep(1000); }
await controls('browse');
await hold('browse');

// 12. Search.
await until(57);
q('.tab-search')?.click();
await sleep(1500);
document.activeElement?.blur();
await sleep(400);
await controls('search');
await hold('search');

// Clean up what the seed made.
await until(61);
const act = (action) => window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id: null, action } } });
const filters = await window.__TAURI__.core.invoke('list_filters', { args: {} });
for (const f of filters.filter((f) => f.name === 'Zz step15 filter')) await act({ type: 'filter_delete', id: f.id });
const projects = await window.__TAURI__.core.invoke('list_projects', { args: {} });
for (const p of projects.filter((p) => p.name.startsWith('Zz step15'))) {
  await act({ type: 'view_arrange', place: { kind: 'project', id: p.id }, arrangement: { filter: '', groups: [], order: [] } });
  await act({ type: 'project_delete', id: p.id });
}
const leftF = (await window.__TAURI__.core.invoke('list_filters', { args: {} })).filter((f) => f.name.startsWith('Zz step15')).length;
const leftP = (await window.__TAURI__.core.invoke('list_projects', { args: {} })).filter((p) => p.name.startsWith('Zz step15')).length;
await check(`cleanup: filters left ${leftF}, projects left ${leftP} ${leftF + leftP === 0 ? 'PASS' : 'FAIL'}`);
