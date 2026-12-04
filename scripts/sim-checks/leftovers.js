// HIG step 17: the leftovers. Run leftovers-seed.js first; this deletes what it made.
//   scripts/sim-check.sh <udid> scripts/sim-checks/leftovers-seed.js end@10
//   scripts/sim-check.sh <udid> scripts/sim-checks/leftovers.js \
//     card@8 dir-menu@12 tv-menu@19 picker@23 pick@24 addpicker@30 end@38
// (launch-relative; the script starts 4 s in, so a shot at S is the script's T = S − 4.)
// A: the Errands page with its filter shows "Zz17 Buy balloons" as its own card, not under a
//    grey head from Zz17 Home.
// B: Escape, dispatched on document.body (not inside the layer), closes only the top layer:
//    the sort direction menu over the sort sheet; the ••• menu over the task view; a picker
//    over the add card. A second Escape closes the layer under it.
// C: a pick in the Priority picker sheet slides it away. Shots land on whole seconds, so the
//    "pick" shot (about 1 s after the tap) shows the sheet gone; the slide itself is read by
//    the [check] lines, 60 ms and 500 ms after the tap.
// `hold <name>` marks when a screen is still; check each against its shot time.
const t0 = Date.now();
const until = async (T) => { const w = T * 1000 - (Date.now() - t0); if (w > 0) await sleep(w); };
const hold = async (name) => { await check(`hold ${name} t+${((Date.now() - t0) / 1000 + 4).toFixed(1)}`); };
const q = (s) => document.querySelector(s);
const text = (e) => e?.textContent?.trim().replace(/\s+/g, ' ') ?? '';
const box = (e) => { const b = e.getBoundingClientRect(); return `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
const escapeBody = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
const pass = (ok) => (ok ? 'PASS' : 'FAIL');
const invoke = (cmd, args = {}) => window.__TAURI__.core.invoke(cmd, { args });
const act = (action) => invoke('dispatch', { cmd: { uuid: crypto.randomUUID(), temp_id: null, action } });

await check(`viewport ${innerWidth}x${innerHeight} theme ${document.documentElement.dataset.theme ?? 'system'}`);
const projects = (await invoke('list_projects')).filter((p) => p.name.startsWith('Zz17 '));
const errands = projects.find((p) => p.name === 'Zz17 Errands');
await check(`seed: ${projects.map((p) => p.name).join(', ')} ${pass(projects.length === 2)}`);

// A. The Errands page.
[...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes('Browse'))?.click();
await sleep(800);
[...document.querySelectorAll('.nav-item')].find((n) => n.textContent.includes('Zz17 Errands'))?.click();
await until(3);
const cards = [...document.querySelectorAll('main.main .task-card')];
for (const c of cards) {
  const head = c.querySelector('.card-head');
  await check(`card ${box(c)}: ${head ? `grey head "${text(head)}"` : 'row'}; rows ${[...c.querySelectorAll('.task-content')].map(text).join(' | ')}`);
}
const balloons = cards.find((c) => text(c.querySelector('.task-content')).includes('Zz17 Buy balloons'));
await check(`A: "Buy balloons" heads its own card ${pass(!!balloons && !balloons.querySelector('.card-head'))}; no grey head ${pass(!q('main.main .card-head'))}`);
const ballRow = balloons?.querySelector('.task-row, .task');
await check(`A: its row's name "${ballRow?.querySelector('[role="checkbox"], .task-check, button')?.getAttribute('aria-label') ?? '-'}"`);
await hold('card');

// B. The sort direction menu over the sort sheet.
await until(6);
q('main.main .view-options')?.click();
await sleep(400);
[...document.querySelectorAll('.menu-list [role="menuitem"]')].find((i) => (i.getAttribute('aria-label') ?? i.textContent).startsWith('Sort'))?.click();
await sleep(900);
q('.arrange-panel .sort-dir')?.click();
await sleep(600);
await check(`B: sort sheet ${!!q('.arrange-panel')} dir menu ${q('.sort-dir-menu') ? box(q('.sort-dir-menu')) : 'none'}`);
await hold('dir-menu');
await until(9);
escapeBody();
await sleep(600);
await check(`B: Escape on the body closed the dir menu ${pass(!q('.sort-dir-menu'))}; sort sheet stays ${pass(!!q('.arrange-panel'))}`);
escapeBody();
await sleep(800);
await check(`B: second Escape closed the sort sheet ${pass(!q('.arrange-panel'))}`);

// B. The ••• menu over the task view.
await until(12);
[...document.querySelectorAll('main.main .task-row .task-body')].find((b) => text(b).includes('Zz17 Return library books'))?.click();
await sleep(2000);
document.activeElement?.blur();
q('.tv-more')?.click();
await sleep(500);
await check(`B: task view ${!!q('.tv-sheet .task-view')} ••• menu ${q('.menu-list') ? box(q('.menu-list')) : 'none'}`);
await hold('tv-menu');
await until(16.2);
escapeBody();
await sleep(600);
await check(`B: Escape on the body closed the ••• menu ${pass(!q('.menu-list'))}; task view stays ${pass(!!q('.tv-sheet .task-view'))}; focus on ${document.activeElement?.className || document.activeElement?.tagName}`);

// C. A single-choice pick in the Priority picker sheet.
await until(17.2);
[...document.querySelectorAll('.tv-sheet .tv-field-btn, .tv-sheet .tv-pill')].find((b) => /Priority/.test(b.textContent) || /Priority/.test(b.title ?? ''))?.click();
await sleep(1000);
const picker = q('.picker-sheet');
await check(`C: priority sheet ${picker ? box(picker) : 'none'}; choices ${[...(picker?.querySelectorAll('.menu-item') ?? [])].map(text).join(' | ')}`);
await hold('picker');
await until(19.2);
[...(picker?.querySelectorAll('.menu-item') ?? [])].find((i) => text(i).startsWith('Priority 3'))?.click();
await sleep(60);
const mid = q('.picker-sheet');
await check(`C: 60 ms after the pick the sheet is ${mid ? `still there, transform ${mid.style.transform}, transition ${mid.style.transition}` : 'gone'} ${pass(!!mid && mid.style.transform.includes('100%'))}`);
await sleep(440);
await check(`C: 500 ms after the pick the sheet is gone ${pass(!q('.picker-sheet'))}; task view stays ${pass(!!q('.tv-sheet .task-view'))}`);
const books = (await invoke('all_tasks')).find((t) => t.content === 'Zz17 Return library books');
await check(`C: the pick saved priority ${books?.priority} ${pass(books?.priority === 'P3' || books?.priority === 3 || books?.priority === 'p3')}`);
await until(22);
(q('.tv-scrim') ?? q('.tv-close'))?.click();
await sleep(900);
await check(`task view closed ${pass(!q('.tv-sheet .task-view'))}`);

// B. A picker over the add card.
await until(24);
q('main.main .add-task-row.view-add')?.click();
await sleep(700);
[...document.querySelectorAll('.editor .chips .chip-btn')].find((c) => (c.title ?? '').startsWith('Priority'))?.click();
await sleep(600);
const pop = () => q('.editor .popover, .popover.menu');
await check(`B: add card ${!!q('.editor')} priority picker ${pop() ? box(pop()) : 'none'}`);
await hold('addpicker');
await until(27);
escapeBody();
await sleep(500);
await check(`B: Escape on the body closed the add card's picker ${pass(!pop())}; card stays ${pass(!!q('.editor'))}`);
escapeBody();
await sleep(700);
await check(`B: second Escape closed the add card ${pass(!q('.editor'))}`);

// Clean up what the seed made.
await until(30);
if (errands) await act({ type: 'view_arrange', place: { kind: 'project', id: errands.id }, arrangement: { filter: '', groups: [], order: [] } });
for (const p of projects) await act({ type: 'project_delete', id: p.id });
const left = (await invoke('list_projects')).filter((p) => p.name.startsWith('Zz17 '));
await check(`cleanup: Zz17 projects left ${left.length} ${pass(left.length === 0)}`);
