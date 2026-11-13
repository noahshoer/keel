// Text sizes at the simulator's current text size (Dynamic Type): the root,
// Inter, the level, list rows, badges, the check circle, the screen title, the
// task view, the add card and Settings, and no sideways scroll anywhere.
// Timed for scripts/sim-dynamic-type.sh's screenshots: today@6 view@9 card@12
// settings@17 (the scenario starts 4s after launch; Settings slides in slower at the largest sizes).
const f = (sel) => { const e = document.querySelector(sel); if (!e) return '-'; const s = getComputedStyle(e); return `${s.fontSize}/${s.fontWeight}`; };
const w = (sel) => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().width * 10) / 10 : '-'; };
const sideways = (where) => check(`no sideways scroll ${where} ${document.documentElement.scrollWidth <= innerWidth}`);
const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

check(`root ${getComputedStyle(document.documentElement).fontSize}`);
check(`body font ${getComputedStyle(document.body).fontFamily.split(',')[0]}`);
check(`inter loaded ${document.fonts.check('17px Inter')}`);
check(`text-size ${document.documentElement.dataset.textSize ?? '-'}`);
check(`title ${f('.view-title')}`);
check(`list row name ${f('.task-row .task-content')}, list count ${f('.task-row .task-count')}`);
check(`badge ${f('.task-row .task-when')}`);
check(`check ${w('.task-row .check')}`);
sideways('today');

await sleep(2500);
const parent = [...document.querySelectorAll('.task-row')].find((r) => r.querySelector('.task-subtasks')) ?? document.querySelector('.task-row');
parent?.querySelector('.task-body')?.click();
await sleep(2500);
check(`view title ${f('.tv-title textarea')}, field row ${f('.tv-field-btn')}, sub-task name ${f('.tv-sub-body .task-content')}, sub-task count ${f('.tv-sub-body .task-count')}, add sub-task ${f('.tv-add-sub')}`);
sideways('task view');
escape();
await sleep(500);

document.querySelector('.fab')?.click();
await sleep(1000);
const title = document.querySelector('.on-keyboard textarea.title-input');
if (title) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(title, 'Call the dentist to move my cleaning appointment today 5pm p2 @errand');
  title.dispatchEvent(new Event('input', { bubbles: true }));
}
await sleep(1500);
check(`card title ${f('.on-keyboard .title-input')}, pill ${f('.on-keyboard .chip-btn')} height ${Math.round(document.querySelector('.on-keyboard .chip-btn')?.getBoundingClientRect().height ?? 0)}`);
sideways('add card');
escape();
await sleep(300);
escape();
await sleep(200);

document.querySelector('.menu-btn')?.click();
await sleep(800);
document.querySelector('.settings-btn')?.click();
await sleep(1500);
const menuRow = document.querySelector('.setting-row:not(:has(> .switch))');
check(`settings row ${menuRow ? getComputedStyle(menuRow).flexDirection : '-'}, setting name ${f('.setting-name')}`);
sideways('settings');
