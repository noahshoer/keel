// Filter and sort contents (HIG step 12): on Today, the filter sheet's hint and
// example chips (their boxes, sizes and text), the count line (or what replaces
// it) for an empty, a valid, an invalid and an empty-match query, a chip put in
// mid-query, and each saved filter's row (a broken one made for the run: its
// ⚠ in the sheet and the drawer); the sort panel empty and with two order
// levels (each row's controls and their names, the default-order line), the
// direction menu, and a touch drag on a grip inside the sheet that swipes to
// close; and Today grouped by priority (the headings). Every screen holds 5 s
// for its screenshot, after the layout has settled.
//
// Run scripts/sim-checks/filter-sort-seed.js first (a saved filter naming a
// project it then deletes); this run deletes that filter at the end. Otherwise
// it changes data only through view_arrange on Today and puts back what it
// found (it stops first if Today already carries an arrangement). The filter is typed and set back to the
// saved one before the sheet closes.
//   scripts/sim-check.sh <udid> scripts/sim-checks/filter-sort.js <label@secs …>
// The `hold <screen> t+…` lines give the seconds since launch to pick them from.
const q = (s) => document.querySelector(s);
const half = (v) => Math.round(v * 2) / 2;
const invoke = (cmd, args = {}) => window.__TAURI__.core.invoke(cmd, { args });
const place = { kind: 'today' };
const act = (action, temp_id = null) => invoke('dispatch', { cmd: { uuid: crypto.randomUUID(), temp_id, action } });
const send = (arrangement) => act({ type: 'view_arrange', place, arrangement });
const t0 = performance.now() - 4000;
const mark = (name) => check(`${name} t+${((performance.now() - t0) / 1000).toFixed(1)}`);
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
const hold = async (name) => { await settle(); mark(`hold ${name}`); await sleep(5000); };
const box = (el) => {
  if (!el) return 'none';
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return `${half(r.x)},${half(r.y)} ${half(r.width)}x${half(r.height)} ${s.fontSize}/${s.lineHeight} ${s.fontFamily.split(',')[0]} color ${s.color}`;
};
const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const navRow = (name) =>
  [...document.querySelectorAll('.sidebar .nav-card > div')].find((el) => el.textContent.includes(name));
const goto = async (name) => {
  if (q('.menu-btn') && !q('.app.drawer-open')) { q('.menu-btn').click(); await sleep(1000); }
  navRow(name)?.click();
  await sleep(1500);
  if (q('.app.drawer-open') && q('.drawer-scrim')) { q('.drawer-scrim').click(); await sleep(800); }
};
const reopen = async () => { await goto('Inbox'); await goto('Today'); };
const openPanel = async (label) => {
  [...document.querySelectorAll('.arrange-btn')].find((b) => b.getAttribute('aria-label') === label)?.click();
  await sleep(1200);
  return q('.arrange-panel');
};
const closePanel = async () => {
  q('.arrange-panel .sheet-done')?.click();
  await sleep(900);
  if (q('.arrange-panel')) { q('.sheet-scrim, .arrange-scrim')?.click(); await sleep(900); }
};
const setField = (field, value) => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, value);
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

await goto('Today');
const found = await invoke('list_arrangements');
const today = found.find((p) => p.place.kind === 'today');
if (today) { check(`SKIPPED Today already arranged (${JSON.stringify(today.arrangement)}); nothing changed`); return; }

// The broken saved filter scripts/sim-checks/filter-sort-seed.js made (run it first); removed at the end.
const BROKEN = 'Zz step12 broken';
const filterId = (await invoke('list_filters')).find((f) => f.name === BROKEN)?.id;
check(`seeded broken filter ${filterId ?? 'MISSING (run filter-sort-seed.js first)'}`);

// The saved filters, and whether each one's query still reads (the backend's word).
const filters = await invoke('list_filters');
check(`saved filters: ${filters.length}`);
for (const f of filters) {
  let ok = 'reads';
  try { await invoke('check_filter', { query: f.query }); } catch (e) { ok = `broken: ${e}`; }
  check(`saved filter "${f.name}" "${f.query}" ${ok}`);
}

try {
  // The drawer's row for it.
  if (q('.menu-btn')) { q('.menu-btn').click(); await sleep(1000); }
  const drawerRow = [...document.querySelectorAll('.sidebar .nav-item')].find((r) => r.textContent.includes(BROKEN));
  const warn = drawerRow?.querySelector('.nav-warn');
  check(`drawer: broken filter row ${box(drawerRow)} warn ${warn ? `"${warn.getAttribute('aria-label')}" ${box(warn)}` : 'none'}`);
  await hold('drawer-broken');
  if (q('.app.drawer-open') && q('.drawer-scrim')) { q('.drawer-scrim').click(); await sleep(800); }

  // Filter sheet.
  const sheet = await openPanel('Filter');
  check(`filter: open ${!!sheet}`);
  if (sheet) {
    const field = sheet.querySelector('textarea');
    document.activeElement?.blur();
    await sleep(600);
    const report = (screen) => {
      check(`${screen}: field ${box(sheet.querySelector('.filter-field'))}`);
      check(`${screen}: hint ${box(sheet.querySelector('.filter-hint'))} "${text(sheet.querySelector('.filter-hint'))}"`);
      for (const chip of sheet.querySelectorAll('.filter-example')) check(`${screen}: example ${box(chip)} pill ${box(chip.firstElementChild)} class "${chip.firstElementChild?.className}" "${text(chip)}"`);
      check(`${screen}: problem ${box(sheet.querySelector('.filter-problem'))} "${text(sheet.querySelector('.filter-problem'))}"`);
      check(`${screen}: count ${box(sheet.querySelector('.filter-count'))} "${text(sheet.querySelector('.filter-count'))}"`);
      check(`${screen}: save-as ${!!sheet.querySelector('.filter-save-as')}, invalid ${field?.getAttribute('aria-invalid')}`);
    };
    report('filter-empty');
    for (const row of sheet.querySelectorAll('.sort-list .sort-choice')) {
      check(`filter-empty: saved row ${box(row)} "${text(row)}" class "${row.className}" warn ${!!row.querySelector('.filter-row-warn')}`);
    }
    check(`filter-empty: title "${text(sheet.querySelector('.sheet-title'))}"`);
    await hold('filter-empty');
    const queries = [
      ['filter-valid', 'today & p1'],
      ['filter-invalid', 'today & #Nowhere'],
      ['filter-syntax', 'today & ('],
      ['filter-nomatch', '"zzqx no such words"'],
    ];
    for (const [screen, query] of queries) {
      setField(field, query);
      await sleep(800);
      field.blur();
      report(screen);
      await hold(screen);
    }
    // A chip put in mid-word: the caret inside "today", then a tap on p1.
    setField(field, 'today & overdue');
    await sleep(500);
    field.focus();
    field.setSelectionRange(2, 2);
    const p1 = [...sheet.querySelectorAll('.filter-example')].find((c) => text(c) === 'p1');
    p1?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    p1?.click();
    await sleep(500);
    check(`chip mid-query: "${field.value}" caret ${field.selectionStart} focus ${document.activeElement === field} ${field.value === 'today & p1 & overdue' && field.selectionStart === 10 ? 'PASS' : 'FAIL'}`);
    field.blur();
    // Back to the saved (empty) filter, so closing saves nothing.
    setField(field, '');
    await sleep(500);
    await closePanel();
    check(`filter: closed ${!q('.arrange-panel')}`);
  }

  // Sort panel, empty.
  const sortRows = (screen, panel) => {
    check(`${screen}: sections "${[...panel.querySelectorAll('.sort-section')].map(text).join(' | ')}"`);
    for (const p of panel.querySelectorAll('.sort-sheet > p, .sort-default')) check(`${screen}: line ${box(p)} "${text(p)}"`);
    for (const row of panel.querySelectorAll('.sort-row')) {
      const controls = [...row.querySelectorAll('button, [role="button"], [role="slider"]')]
        .map((b) => `${b.getAttribute('aria-label') ?? text(b)}${b.disabled || b.getAttribute('aria-disabled') === 'true' ? ' (off)' : ''}${b.getAttribute('aria-valuetext') ? ` [${b.getAttribute('aria-valuetext')}]` : ''} ${half(b.getBoundingClientRect().width)}x${half(b.getBoundingClientRect().height)}`);
      check(`${screen}: row "${text(row.querySelector('.sort-name'))}" ${box(row)} controls [${controls.join('; ')}]`);
    }
    check(`${screen}: add buttons "${[...panel.querySelectorAll('.sort-add')].map(text).join(' | ')}"`);
  };
  let panel = await openPanel('Sort');
  check(`sort: open ${!!panel}`);
  if (panel) {
    sortRows('sort-empty', panel);
    await hold('sort-empty');
    await closePanel();
  }

  // Sort panel with two order levels (the second reversed) and one heading.
  await send({ filter: '', groups: ['project'], order: [{ field: 'due_date', reversed: false }, { field: 'priority', reversed: true }] });
  await reopen();
  panel = await openPanel('Sort');
  if (panel) {
    sortRows('sort-two', panel);
    await hold('sort-two');
    // The direction menu of the first level.
    const dir = panel.querySelector('.sort-dir');
    dir?.click();
    await sleep(600);
    const menu = q('.sort-dir-menu');
    check(`dir-menu: ${menu ? box(menu) : 'none'} items "${[...(menu?.querySelectorAll('[role="menuitemcheckbox"]') ?? [])].map((i) => `${text(i)}=${i.getAttribute('aria-checked')}`).join(' | ')}" over the sheet ${menu ? Number(getComputedStyle(menu).zIndex) > Number(getComputedStyle(panel).zIndex) : '-'}`);
    await hold('dir-menu');
    menu?.querySelector('[role="menuitemcheckbox"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(800);
    check(`dir-menu: Escape closes the menu ${!q('.sort-dir-menu')} and leaves the sheet ${!!q('.arrange-panel')} ${!q('.sort-dir-menu') && q('.arrange-panel') ? 'PASS' : 'FAIL'}`);
    // A finger on the first order level's grip drags it below the second, as the phone sends it:
    // touches (which the sheet's swipe listens to) and the pointer events WebKit makes from them.
    const grips = [...panel.querySelectorAll('.sort-list')[1].querySelectorAll('.sort-grip')];
    const grip = grips[0];
    const r = grip.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y0 = r.top + r.height / 2;
    const sheetTop = panel.getBoundingClientRect().top;
    const touch = (y) => new Touch({ identifier: 9, target: grip, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y });
    const fireTouch = (type, y) => grip.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [touch(y)], targetTouches: type === 'touchend' ? [] : [touch(y)], changedTouches: [touch(y)] }));
    const firePointer = (type, y) => grip.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y }));
    fireTouch('touchstart', y0); firePointer('pointerdown', y0);
    for (let i = 1; i <= 10; i++) {
      await sleep(16);
      const y = y0 + (60 * i) / 10;
      fireTouch('touchmove', y); firePointer('pointermove', y);
    }
    await sleep(100);
    const lifted = panel.querySelector('.sort-row.dragging');
    check(`drag: row lifted ${!!lifted} ${box(lifted)}; sheet moved ${half(panel.getBoundingClientRect().top - sheetTop)} px`);
    mark('hold drag (mid-drag)');
    await sleep(2500);
    fireTouch('touchend', y0 + 60); firePointer('pointerup', y0 + 60);
    await sleep(1200);
    const after = (await invoke('list_arrangements')).find((p) => p.place.kind === 'today');
    check(`drag: order now ${JSON.stringify(after?.arrangement.order.map((o) => o.field))} ${JSON.stringify(after?.arrangement.order.map((o) => o.field)) === '["priority","due_date"]' ? 'PASS' : 'FAIL'}; sheet open ${!!q('.arrange-panel')} ${q('.arrange-panel') ? 'PASS' : 'FAIL'}`);
    if (q('.arrange-panel')) sortRows('sort-dragged', q('.arrange-panel'));
    await hold('sort-dragged');
    await closePanel();
  }

  // Today grouped by priority: the headings.
  await send({ filter: '', groups: ['priority'], order: [] });
  await reopen();
  const heads = [...document.querySelectorAll('.section-title')].map(text);
  check(`priority-groups: headings "${heads.join(' | ')}" ${heads.some((h) => h.startsWith('No priority')) && !heads.some((h) => h.startsWith('Priority 4')) ? 'PASS' : 'FAIL'}`);
  window.scrollTo(0, 0);
  await hold('priority-groups');
} finally {
  await send({ filter: '', groups: [], order: [] });
  if (filterId) await act({ type: 'filter_delete', id: filterId });
}
await reopen();
const after = await invoke('list_arrangements');
mark('end');
check(`arrangements back as found ${JSON.stringify(after) === JSON.stringify(found) ? 'PASS' : 'FAIL'}`);
const filtersAfter = await invoke('list_filters');
check(`broken filter removed ${filtersAfter.some((f) => f.name === BROKEN) ? 'FAIL' : 'PASS'}`);
