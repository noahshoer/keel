// Issue #36: a sub-task's circle in the task view plays a list row's
// completion. Opens a task with at least two open sub-tasks, ticks the first:
// the circle fills, the row switches off like an old TV and the row below
// rises into its place, and only then is it completed. With "Show completed"
// on, a tick fills and the row stays, done. Both are reopened at the end.
const rows = () => [...document.querySelectorAll('.tv-sheet .task-view:not(.tv-under) .tv-sub')];
const open = () => rows().filter((r) => !r.classList.contains('done'));
const name = (r) => r?.querySelector('.task-content')?.textContent ?? '?';
// A list task whose count says at least two sub-tasks are open ("0 of 3").
const host = [...document.querySelectorAll('.task')].find((t) => {
  const m = /(\d+)\s*of\s*(\d+)/.exec(t.querySelector('.task-count')?.textContent ?? '');
  return m && Number(m[2]) - Number(m[1]) >= 2;
});
if (!host) throw new Error('no task with two open sub-tasks on the first page');
host.querySelector('.task-body').click();
await sleep(2500);
check(`opened "${document.querySelector('.tv-title textarea')?.value}" with ${open().length} open: ${open().map(name).join(', ')}`);

// 1. Hidden completed: fill, switch off, collapse, then gone.
const first = open()[0];
const next = open()[1];
const firstName = name(first);
const nextTop0 = Math.round(next.getBoundingClientRect().top);
first.querySelector('.check').click();
const t0 = performance.now();
const samples = [];
while (performance.now() - t0 < 1100) {
  const anims = first.isConnected ? first.getAnimations().map((a) => a.animationName).join('+') : '';
  const fill = first.isConnected ? getComputedStyle(first.querySelector('.check')).backgroundColor : '';
  samples.push(`${Math.round(performance.now() - t0)}ms ${first.isConnected ? first.className.replace('tv-sub', '').trim() || 'idle' : 'gone'} [${anims}] h=${first.isConnected ? first.offsetHeight : 0} fill=${fill} next+${nextTop0 - Math.round(next.getBoundingClientRect().top)}`);
  await sleep(40);
}
for (let i = 0; i < samples.length; i += 6) check(`timeline ${samples.slice(i, i + 6).join(' | ')}`);
await sleep(800);
check(`after: "${firstName}" listed=${rows().some((r) => name(r) === firstName)} next rose ${nextTop0 - Math.round(next.getBoundingClientRect().top)}px; open now ${open().map(name).join(', ')}`);

// 2. Shown completed: fill, no switch-off, the row comes back done.
document.querySelector('.tv-toggle').click();
await sleep(600);
const stay = open()[0];
const stayName = name(stay);
stay.querySelector('.check').click();
await sleep(200);
check(`shown: mid-fill "${stayName}" ${stay.className}`);
await sleep(1200);
const back = rows().find((r) => name(r) === stayName);
check(`shown: after "${stayName}" ${back?.className} (switched off: ${!!back?.className.includes('switch-off')})`);

// Reopen both, so the test data is as it was.
for (const n of [stayName, firstName]) {
  rows().find((r) => name(r) === n)?.querySelector('.check').click();
  await sleep(900);
}
check(`reopened: open ${open().map(name).join(', ')}`);
