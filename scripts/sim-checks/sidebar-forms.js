// Browse's forms and row menus (HIG step 9; the drawer's until step 14), changing no data:
// nothing is added, saved or deleted; every step leaves by Escape, Cancel or a
// tap outside. Screenshots (scripts/sim-check.sh <udid> this-file ...):
//   drawer@7  project@11  label@16  filter@21  rename@26  delete-project@31  delete-label@36  end@40
// The script starts 4 s after launch; each step is held until its time T (seconds since the script start).
const t0 = Date.now();
const until = async (T) => { const w = T * 1000 - (Date.now() - t0); if (w > 0) await sleep(w); };
const describe = (root) => {
  const r = root ?? document;
  const inputs = [...r.querySelectorAll('input')].map((i) => `input[placeholder="${i.placeholder}" value="${i.value}"]`);
  const buttons = [...r.querySelectorAll('button')].map((b) => `button["${b.textContent.trim()}"${b.disabled ? ' disabled' : ''}]`);
  return `${inputs.join(' ') || 'no inputs'}; ${buttons.join(' ') || 'no buttons'}`;
};
const formFor = (sel) => document.querySelector(`.sidebar ${sel}`);
const tapOutside = async () => {
  document.querySelector('.view-title').click();
  await sleep(400);
};
const closeByEscape = async (sel, label) => {
  const input = formFor(sel + ' input');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  if (!formFor(sel)) { check(`${label}: Escape closed the form`); return; }
  check(`${label}: Escape did nothing, tapping outside instead`);
  await tapOutside();
  check(`${label}: after tap outside, form ${formFor(sel) ? 'STILL OPEN' : 'closed'}`);
};
const press = async (row) => {
  const at = row.getBoundingClientRect();
  const touch = new Touch({ identifier: 1, target: row, clientX: at.left + 40, clientY: at.top + 10 });
  row.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [touch], changedTouches: [touch] }));
  await sleep(700);
  row.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch] }));
  await sleep(300);
};
const menuItem = (text) => [...document.querySelectorAll('.row-menu .menu-item')].find((b) => b.textContent.trim() === text);


await until(1);
[...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes('Browse')).click();
await sleep(1200);
const btnInfo = (b) => `{class="${b.className}" title="${b.title}" aria-label="${b.getAttribute('aria-label')}"}`;
check(`Browse open: title "${document.querySelector('.view-title')?.textContent}", Settings row ${document.querySelector('.sidebar.browse .browse-settings') ? 'present' : 'MISSING'}`);
check('section-head buttons: ' + [...document.querySelectorAll('.sidebar .section-head button')].map(btnInfo).join(' '));

const addButton = (title) => document.querySelector(`.sidebar .section-head button[title="${title}"]`);
let T = 4;
for (const [name, title] of [['project', 'Add project'], ['label', 'Add label']]) {
  await until(T);
  addButton(title).click();
  await sleep(1200);
  const f = formFor('.project-form');
  check(`Add ${name} form: ${f ? describe(f) : 'NOT FOUND'}`);
  await until(T + 4);
  await closeByEscape('.project-form', `Add ${name}`);
  T += 5;
}

await until(T);
addButton('Add filter').click();
await sleep(1200);
{
  const f = formFor('.filter-form');
  check(`Add filter form: ${f ? describe(f) : 'NOT FOUND'}`);
  check(`Add filter form fields: ${f ? [...f.querySelectorAll('input, textarea, [contenteditable]')].map((e) => `${e.tagName.toLowerCase()}.${e.className}`).join(' ') : ''}`);
  await until(T + 4);
  f?.querySelector('.btn-cancel')?.click();
  await sleep(400);
  check(`Add filter: after Cancel, form ${formFor('.filter-form') ? 'STILL OPEN' : 'closed'}`);
}
T += 5;

const projectRow = () => document.querySelector('.sidebar [data-menu-id^="project:"]');
const labelRow = () => document.querySelector('.sidebar [data-menu-id^="label:"]');
await until(T);
{
  const row = projectRow();
  check(`first project row: "${row.querySelector('.nav-name').textContent}", nav-icon ${row.querySelector('.nav-icon') ? 'present' : 'absent'}`);
  await press(row);
  check(`row menu: ${[...document.querySelectorAll('.row-menu .menu-item')].map((b) => b.textContent.trim()).join(', ') || 'NOT OPEN'}`);
  menuItem('Edit')?.click();
  await sleep(1000);
  const f = formFor('.project-form');
  check(`Rename form: ${f ? describe(f) : 'NOT FOUND'}; .nav-icon inside form ${f?.querySelector('.nav-icon') ? 'present' : 'absent'}`);
  await until(T + 4);
  await closeByEscape('.project-form', 'Rename');
}
T += 5;

for (const [name, find] of [['project', projectRow], ['label', labelRow]]) {
  await until(T);
  const row = find();
  if (!row) { check(`Delete ${name}: no ${name} row`); T += 5; continue; }
  const rowName = row.querySelector('.nav-name').textContent;
  await press(row);
  menuItem('Delete')?.click();
  await sleep(800);
  const t = document.querySelector('.row-menu .confirm-text');
  check(`Delete ${name} "${rowName}": confirm text "${t?.innerText.replace(/\n/g, ' / ')}"; ${describe(document.querySelector('.row-menu'))}`);
  await until(T + 4);
  document.querySelector('.row-menu .btn-cancel')?.click();
  await sleep(500);
  check(`Delete ${name}: after Cancel, menu ${document.querySelector('.row-menu') ? 'STILL OPEN' : 'closed'}, row ${find() ? 'still there' : 'GONE'}`);
  T += 5;
}
