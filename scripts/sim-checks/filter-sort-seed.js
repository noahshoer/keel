// For filter-sort.js: a saved filter that no longer reads. It names a project
// made for it, which is then deleted. filter-sort.js deletes the filter.
//   scripts/sim-check.sh <udid> scripts/sim-checks/filter-sort-seed.js end@8
const act = (action, temp_id = null) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id, action } } });
const name = `Zzstep12x${Date.now()}`;
const made = await act({ type: 'project_add', name }, 'tmp-p');
const projectId = Object.values(made.id_mapping ?? {})[0];
await act({ type: 'filter_add', name: 'Zz step12 broken', query: `#${name} & today` }, 'tmp-f');
await act({ type: 'project_delete', id: projectId });
const filters = await window.__TAURI__.core.invoke('list_filters', { args: {} });
check(`seeded: ${filters.some((f) => f.name === 'Zz step12 broken') ? 'PASS' : 'FAIL'} (project ${projectId} deleted)`);
