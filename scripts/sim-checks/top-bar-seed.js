// For top-bar.js (HIG step 15): a saved filter (the test data has none) and a
// project with a long name and enough tasks to scroll, carrying an active
// filter and sort, so the header can be read on every kind of page.
// top-bar.js deletes all of it.
//   scripts/sim-check.sh <udid> scripts/sim-checks/top-bar-seed.js end@10
const act = (action, temp_id = null) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id, action } } });
await act({ type: 'filter_add', name: 'Zz step15 filter', query: 'today' }, 'tmp-f');
const made = await act({ type: 'project_add', name: 'Zz step15 a project with a rather long name' }, 'tmp-p');
const project_id = made.id_mapping['tmp-p'];
for (let i = 1; i <= 24; i++) await act({ type: 'task_add', content: `Zz15 task ${i} ${i % 2 ? 'odd' : 'even'}`, project_id });
await act({
  type: 'view_arrange',
  place: { kind: 'project', id: project_id },
  arrangement: { filter: 'odd', groups: [], order: [{ field: 'due_date', reversed: true }] },
});
const filters = await window.__TAURI__.core.invoke('list_filters', { args: {} });
const arr = await window.__TAURI__.core.invoke('list_arrangements', { args: {} });
await check(`seeded filter ${filters.some((f) => f.name === 'Zz step15 filter') ? 'PASS' : 'FAIL'}; project ${project_id}; arrangements ${arr.length}`);
