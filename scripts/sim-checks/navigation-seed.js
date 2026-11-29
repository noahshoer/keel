// For navigation.js: one saved filter (the test data has none), so the
// scenario can count the taps to a filter. navigation.js deletes it.
//   scripts/sim-check.sh <udid> scripts/sim-checks/navigation-seed.js end@8
const act = (action, temp_id = null) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id, action } } });
await act({ type: 'filter_add', name: 'Zz step14 nav', query: 'today' }, 'tmp-f');
const filters = await window.__TAURI__.core.invoke('list_filters', { args: {} });
check(`seeded: ${filters.some((f) => f.name === 'Zz step14 nav') ? 'PASS' : 'FAIL'}`);
