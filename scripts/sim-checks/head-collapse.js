// The collapsing header's edge cases: names beside the icons (the first two
// projects there are, opened from Browse), the date line at rest, Search, and
// switching views while scrolled.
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
const content = () => document.querySelector('.content');
const report = (at) => {
  const t = document.querySelector('main.main .view-title').getBoundingClientRect();
  // The first icon after the title (Back is before it).
  const icon = [...document.querySelectorAll('main.main .view-head > button:not(.back-btn)')]
    .map((b) => b.getBoundingClientRect())
    .reduce((a, b) => (b.left < a.left ? b : a), { left: Infinity });
  const l = document.querySelector('.list-scroll');
  check(`${at}: "${document.querySelector('.view-title').textContent}" right ${Math.round(t.right)}, icons at ${Math.round(icon.left)}, clear ${t.right <= icon.left}, scrollTop ${l.scrollTop}, collapse ${document.querySelector('.view-head').style.getPropertyValue('--head-collapse')}, head ${document.querySelector('.view-head').offsetHeight}`);
};
await sleep(1000);
report('today at rest');
await sleep(2000);
await open(0);
document.querySelector('.view-head').style.setProperty('--title-move', '1');
await sleep(300);
report('first project, collapsed');
await sleep(1700);
document.querySelector('.view-head').style.removeProperty('--title-move');
await open(1);
document.querySelector('.view-head').style.setProperty('--title-move', '1');
await sleep(300);
report('second project, collapsed');
await sleep(1500);
document.querySelector('.tab-search').click();
await sleep(1500);
const h = document.querySelector('.view-head').getBoundingClientRect();
const sub = document.querySelector('.list-body').firstElementChild?.getBoundingClientRect();
check(`search: head ${Math.round(h.height)} tall, first item at ${sub && Math.round(sub.top)}, title row ${getComputedStyle(content()).getPropertyValue('--title-row')}`);
await sleep(1500);
await open('Today');
await open(0);
document.querySelector('.list-scroll').scrollTop = 400;
await sleep(300);
report('scrolled');
await open('Today');
report('switched to Today');
await open('Inbox');
report('then Inbox');
