// The filter and sort chips under Today's header: sets a filter and a sort on
// Today through view_arrange, reopens the page, reports each chip's box and the
// space around its text, and holds 6 s for a screenshot; then puts Today back
// as it was (it stops first if Today already carries an arrangement).
//   scripts/sim-check.sh <udid> scripts/sim-checks/arrange-chips.js chips@14 end@20
const q = (s) => document.querySelector(s);
const place = { kind: 'today' };
const send = (arrangement) =>
  window.__TAURI__.core.invoke('dispatch', {
    args: { cmd: { uuid: crypto.randomUUID(), temp_id: null, action: { type: 'view_arrange', place, arrangement } } },
  });
const navRow = (name) =>
  [...document.querySelectorAll('.tab-btn, .sidebar .nav-card > div')].find((el) => el.textContent.includes(name));
const goto = async (name) => { navRow(name)?.click(); await sleep(1500); };
const reopen = async () => { await goto('Inbox'); await goto('Today'); };

await goto('Today');
if (q('.arrange-bar')) { check('SKIPPED Today already arranged; nothing changed'); return; }
try {
  await send({ filter: 'p1 | p2', groups: [], order: [{ field: 'priority', reversed: false }] });
  await reopen();
  const chips = [...document.querySelectorAll('.arrange-chip')];
  check(`chips: ${chips.length} ${chips.length === 2 ? 'PASS' : 'FAIL'}`);
  for (const chip of chips) {
    const box = chip.getBoundingClientRect();
    const icon = chip.querySelector('.arrange-chip-main svg').getBoundingClientRect();
    const text = chip.querySelector('.arrange-chip-text').getBoundingClientRect();
    const x = chip.querySelector('.arrange-chip-x svg').getBoundingClientRect();
    check(`"${chip.textContent}" h ${box.height.toFixed(1)}, left→icon ${(icon.left - box.left).toFixed(1)}, `
      + `icon→text ${(text.left - icon.right).toFixed(1)}, text→✕ ${(x.left - text.right).toFixed(1)}, `
      + `✕→right ${(box.right - x.right).toFixed(1)}, text top/bottom ${(text.top - box.top).toFixed(1)}/${(box.bottom - text.bottom).toFixed(1)}`);
  }
  check('hold chips');
  await sleep(6000);
} finally {
  await send({ filter: '', groups: [], order: [] });
}
await reopen();
check(`reset: ${q('.arrange-bar') ? 'FAIL' : 'PASS'}`);
