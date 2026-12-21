// The phone header as iOS draws large titles (docs/superpowers/plans/2026-12-21-apple-title-scroll.md):
// the large title at the top of the list, and once it's under the top bar, the small title centered
// in it, clear of the buttons. Pages: Today, the first two projects on Browse (names beside icons),
// Search, and switching views while scrolled.
// Screenshots: today@6, long@10, word@14, search@18, switched@23.
const tab = (name) => [...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes(name));
// A tab by name, or the nth project on Browse.
const open = async (which) => {
  if (typeof which === 'string') { tab(which).click(); await sleep(1200); return; }
  tab('Browse').click();
  await sleep(1200);
  document.querySelectorAll('.sidebar.browse [data-menu-id^="project:"]')[which]?.click();
  await sleep(1200);
};
const head = () => document.querySelector('main.main .view-head');
const list = () => document.querySelector('main.main .list-scroll');
const report = (at) => {
  const small = head().querySelector('.view-title');
  const t = small.getBoundingClientRect();
  const large = list().querySelector('.large-title')?.getBoundingClientRect();
  const sides = [...head().querySelectorAll(':scope > button')].filter((b) => b.offsetParent !== null).map((b) => b.getBoundingClientRect());
  const clear = sides.every((b) => b.right <= t.left || b.left >= t.right);
  check(`${at}: "${small.textContent}" small ${Math.round(t.left)}..${Math.round(t.right)} opacity ${getComputedStyle(small).opacity}, clear of buttons ${clear}, large top ${large && Math.round(large.top)} (bar ends ${Math.round(head().getBoundingClientRect().bottom)}), scrollTop ${list().scrollTop}, title under ${head().dataset.titleUnder}, list under ${head().dataset.listUnder}`);
};
await sleep(1000);
report('today at rest');
await sleep(2000);
await open(0);
list().scrollTop = 120;
await sleep(500);
report('first project, scrolled');
await sleep(1500);
await open(1);
list().scrollTop = 120;
await sleep(500);
report('second project, scrolled');
await sleep(1500);
document.querySelector('.tab-search').click();
await sleep(1500);
report('search');
await sleep(1500);
await open('Today');
await open(0);
list().scrollTop = 400;
await sleep(300);
report('scrolled');
await open('Today');
report('switched to Today');
await open('Inbox');
report('then Inbox');
