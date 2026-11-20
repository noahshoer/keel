// HIG step 6: "Add task", "Add section" and "Add sub-task" are one button with
// one look (a dotted circle and grey text), and "Completed" is the size of the
// section headings. Reports each row's tag, classes, color and box, with a
// screenshot of each place: Today (~5 s), a project with sections (~9 s), and
// the task view of a task with sub-tasks (~13 s). Changes nothing.
const row = (el) => {
  if (!el) return 'missing';
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  const plus = el.querySelector('.plus');
  const p = plus ? getComputedStyle(plus) : null;
  return `${el.tagName} .${[...el.classList].join('.')} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)} ${s.color} ${s.fontSize}/${s.fontWeight} plus ${p ? `${p.width} ${p.borderStyle}` : 'none'}`;
};
const nav = (pred) => [...document.querySelectorAll('.nav-item')].find((n) => pred(n.textContent.trim()));

nav((t) => /^\d*Today/.test(t))?.click();
await sleep(1000);
check(`today add task: ${row(document.querySelector('.add-task-row'))}`);

// The first project page (every project has Add section), opened from the drawer.
let found = false;
for (const item of [...document.querySelectorAll('.nav-item')].filter((n) => n.querySelector('.nav-icon.hash, .hash'))) {
  // On the phone the rows sit in the drawer: open it only when it is closed (as arrange-today.js).
  if (document.querySelector('.menu-btn') && !document.querySelector('.app.drawer-open')) {
    document.querySelector('.menu-btn').click();
    await sleep(600);
  }
  item.click();
  await sleep(900);
  if (document.querySelector('.add-section-row')) {
    found = true;
    if (document.querySelector('.section-row')) break;
  }
}
check(`project page: ${found}, with sections: ${!!document.querySelector('.section-row')}`);
check(`add section: ${row(document.querySelector('.add-section-row'))}`);
const heading = document.querySelector('.section-title.section-row');
check(`section heading: ${heading ? getComputedStyle(heading).fontSize : 'missing'}`);
document.querySelector('[aria-label="Show completed"]')?.click();
await sleep(700);
const completed = document.querySelector('.completed-title');
check(`completed heading: ${completed ? getComputedStyle(completed).fontSize : 'missing'}`);
await sleep(2500);

const parent = [...document.querySelectorAll('.task-row')].find((r) => r.querySelector('.task-subtasks')) ?? document.querySelector('.task-row');
parent?.querySelector('.task-body')?.click();
await sleep(2000);
check(`add sub-task: ${row(document.querySelector('.tv-add-sub'))}`);
const sub = document.querySelector('.tv-sub .check');
check(`sub-task circle x: ${sub ? Math.round(sub.getBoundingClientRect().x) : 'none'}, add circle x: ${Math.round(document.querySelector('.tv-add-sub .plus')?.getBoundingClientRect().x ?? -1)}`);
