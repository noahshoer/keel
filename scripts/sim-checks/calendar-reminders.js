// Calendar and reminder details (HIG step 13). Run calendar-reminders-seed.js
// first. Logs, on four screens, each held 5 s for its screenshot:
// - `cal`: the add card's Date calendar on today's month: the weekday header
//   order, then every day cell's state (past / today / chosen / other month)
//   and its color and weight, plus one line per state with its color;
// - `deadline`: the add card's deadline calendar (`.scheduler-compact` on touch), the same;
// - `rem-timed` / `rem-untimed`: the task view's Reminders picker for the seed's
//   5 PM task and its untimed one (which has a "10 min before"), and `rem-later`
//   for the 6 PM one with a "2 days before": each option's text and hint,
//   whether it's on or disabled, the leftover rows, and the note.
// Deletes the seed's tasks at the end. For dark, put
// `document.documentElement.dataset.theme = 'dark';` first.
// `t+` is seconds since launch (the scenario starts 4 s in).
//   scripts/sim-check.sh <udid> scripts/sim-checks/calendar-reminders.js cal@11 deadline@19 rem-timed@29 rem-untimed@39 rem-later@49 end@60
const q = (s) => document.querySelector(s);
const byText = (sel, t) => [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(t));
const t0 = performance.now() - 4000;
const mark = (name) => check(`${name} t+${((performance.now() - t0) / 1000).toFixed(1)}`);
const hold = async (name) => { mark(`hold ${name}`); await sleep(5000); };
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
// The add card takes Escape on its form (closes the open picker, then the card).
const escapeCard = () => q('form.editor')?.querySelector('input, textarea, [contenteditable]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
const navRow = (name) =>
  [...document.querySelectorAll('.sidebar .nav-card > div')].find((el) => el.textContent.includes(name));
const goto = async (name) => {
  if (q('.menu-btn') && !q('.app.drawer-open')) { q('.menu-btn').click(); await sleep(1000); }
  navRow(name)?.click();
  await sleep(1500);
  if (q('.app.drawer-open') && q('.drawer-scrim')) { q('.drawer-scrim').click(); await sleep(800); }
};
const stateOf = (b) => {
  const c = b.classList;
  const s = [];
  if (c.contains('other')) s.push('other');
  if (c.contains('past')) s.push('past');
  if (c.contains('is-today')) s.push('today');
  if (c.contains('selected')) s.push('chosen');
  if (c.contains('repeat-day')) s.push('repeat');
  return s.join('+') || 'plain';
};
// The cells of the month at the top of the view (the rows that are on screen).
const calendar = (name) => {
  const root = q('.scheduler');
  check(`${name}: open ${!!root}, compact ${!!q('.scheduler-compact')}, title "${q('.cal-title')?.textContent ?? '-'}"`);
  if (!root) return;
  check(`${name}: weekdays ${[...root.querySelectorAll('.cal-dow')].map((d) => d.textContent).join(' ')}`);
  const view = root.querySelector('.cal-scroll').getBoundingClientRect();
  const cells = [...root.querySelectorAll('.cal-day')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.bottom > view.top + 1 && r.top < view.bottom - 1;
  });
  const byState = new Map();
  for (const b of cells) {
    const s = getComputedStyle(b);
    const key = stateOf(b);
    const look = `${s.color} ${s.fontWeight} bg ${s.backgroundColor} opacity ${s.opacity}`;
    check(`${name}: day ${b.textContent.padStart(2)} ${key} ${look}`);
    if (!byState.has(key)) byState.set(key, look);
  }
  for (const [k, v] of byState) check(`${name}: state ${k} → ${v}`);
  const r = cells[0]?.getBoundingClientRect();
  check(`${name}: ${cells.length} cells on screen, cell ${r ? `${r.width}x${r.height}` : '-'}`);
};
const reminders = async (name) => {
  const pop = q('.reminder-pop');
  check(`${name}: open ${!!pop}`);
  if (!pop) return;
  check(`${name}: ${pop.querySelectorAll('.menu-item').length} options`);
  await sleep(500); // A task with no time reads the all-day time first.
  for (const el of pop.querySelectorAll('.menu-item, .reminder-item, .label-empty, .filter-problem')) {
    const on = el.classList.contains('checked');
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    await check(`${name}: ${el.className.split(' ')[0]} "${el.textContent.trim()}"${on ? ' on' : ''}${el.disabled ? ' disabled' : ''} role ${el.getAttribute('role') ?? '-'} color ${s.color} opacity ${s.opacity} h ${Math.round(r.height)}`);
  }
};
const openTask = async (title) => {
  const row = [...document.querySelectorAll('.task-row')].find((r) => r.querySelector('.task-content')?.textContent.trim() === title);
  row?.querySelector('.task-body')?.click();
  await sleep(2000);
  document.activeElement?.blur();
  await sleep(300);
  return !!q('.tv-sheet');
};
const closeTask = async () => {
  escape();
  await sleep(1200);
  if (q('.tv-sheet')) { q('.tv-scrim')?.click(); await sleep(1200); }
};

await goto('Today');
check(`locale ${navigator.language}, theme ${document.documentElement.dataset.theme ?? '-'}`);

// The add card's Date calendar.
q('.add-task-row.view-add').click();
await sleep(800);
q('button[title="Date"]').click();
await sleep(500);
byText('.menu-item', 'Pick a date').click();
await sleep(1500);
calendar('cal');
await hold('cal');
escapeCard();
await sleep(800);

// The add card's deadline calendar.
q(`button[title^="Deadline"]`)?.click();
await sleep(1500);
calendar('deadline');
// A past day picked as the deadline keeps its fill's text color.
const pastDay = [...document.querySelectorAll('.scheduler .cal-day.past:not(.other)')][0];
pastDay?.click();
await sleep(400);
const picked = document.querySelector('.scheduler .cal-day.selected');
if (picked) { const s = getComputedStyle(picked); check(`deadline: picked past ${picked.textContent} ${stateOf(picked)} ${s.color} bg ${s.backgroundColor}`); }
await hold('deadline');
escapeCard();
await sleep(800);
check(`deadline closed ${!q('.scheduler')}`);
escapeCard();
await sleep(1000);
check(`add card closed ${!q('form.editor')}`);

// The task view's Reminders picker, timed then untimed.
for (const [name, title] of [['rem-timed', 'Zz13 timed'], ['rem-untimed', 'Zz13 untimed'], ['rem-later', 'Zz13 later']]) {
  check(`${name}: task view ${await openTask(title)}`);
  const btn = [...document.querySelectorAll('.tv-sheet .tv-field-btn, .tv-sheet .tv-pill')].find((b) => /Remind|before/.test(b.textContent) || /Remind/.test(b.title ?? ''));
  check(`${name}: button ${btn ? `"${btn.textContent.trim()}"` : 'none'}`);
  btn?.click();
  await sleep(1200);
  await reminders(name);
  await hold(name);
  escape();
  await sleep(800);
  await closeTask();
}

// Clean up the seed.
const act = (action) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id: null, action } } });
const projects = await window.__TAURI__.core.invoke('list_projects', { args: {} });
const inbox = projects.find((p) => p.is_inbox);
const seeded = (await window.__TAURI__.core.invoke('list_tasks', { args: { project_id: inbox.id } })).filter((t) => t.content.startsWith('Zz13 '));
for (const t of seeded) await act({ type: 'task_delete', id: t.id });
const left = (await window.__TAURI__.core.invoke('list_tasks', { args: { project_id: inbox.id } })).filter((t) => t.content.startsWith('Zz13 '));
mark('end');
check(`seed removed ${seeded.length === 3 && left.length === 0 ? 'PASS' : 'FAIL'} (${seeded.length} found, ${left.length} left)`);
