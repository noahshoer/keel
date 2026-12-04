// For leftovers.js (HIG step 17): two projects, a parent in the first with a
// sub-task moved on its own to the second, and a filter and a sort level on the second's page,
// so that page groups by top-level ancestor (CardMode::Heads) and shows the
// parent from the other project as a grey context head. leftovers.js deletes
// all of it.
//   scripts/sim-check.sh <udid> scripts/sim-checks/leftovers-seed.js end@10
const act = (action, temp_id = null) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id, action } } });
const home = (await act({ type: 'project_add', name: 'Zz17 Home' }, 'tmp-h')).id_mapping['tmp-h'];
const errands = (await act({ type: 'project_add', name: 'Zz17 Errands' }, 'tmp-e')).id_mapping['tmp-e'];
const parent = (await act({ type: 'task_add', content: 'Zz17 Plan the party', project_id: home }, 'tmp-p')).id_mapping['tmp-p'];
const sub = (await act({ type: 'task_add', content: 'Zz17 Buy balloons', project_id: home, parent_id: parent }, 'tmp-s')).id_mapping['tmp-s'];
// Priority 2, so its Priority picker opens from a field row (leftovers.js picks Priority 3 there).
await act({ type: 'task_add', content: 'Zz17 Return library books', project_id: errands, priority: 'P2' });
await act({ type: 'task_move', id: sub, project_id: errands });
await act({
  type: 'view_arrange',
  place: { kind: 'project', id: errands },
  arrangement: { filter: 'Zz17', groups: [], order: [{ field: 'priority', reversed: false }] },
});
const tasks = await window.__TAURI__.core.invoke('all_tasks', { args: {} });
const moved = Array.isArray(tasks) ? tasks.find((t) => t.id === sub) : null;
await check(`seeded home ${home} errands ${errands}; sub-task in errands ${moved ? (moved.project_id === errands && moved.parent_id === parent ? 'PASS' : 'FAIL') : '(not listed)'}`);
