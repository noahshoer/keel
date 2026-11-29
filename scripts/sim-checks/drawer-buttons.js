// Browse's Settings row (HIG step 14; the drawer's gear until then): it opens
// Settings, which covers the tab bar, and Back closes it. Settings' slide is
// slowed to 4 s so screenshots catch it mid-way. Screenshots: browse@6 mid@9 end@16.
const box = (el) => { const r = el?.getBoundingClientRect(); return r ? `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` : 'none'; };
[...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes('Browse')).click();
await sleep(1500);
const row = document.querySelector('.sidebar.browse .browse-settings');
check(`Browse: Settings row ${box(row)}, tag ${row?.tagName}, name "${row?.textContent.trim()}"`);
await sleep(2000);
row.click();
await sleep(50);
const modal = () => document.querySelector('.modal');
const m = modal();
if (m) { m.style.animationDuration = '4s'; m.style.animationTimingFunction = 'linear'; }
check('opening');
for (let i = 0; i < 4; i++) { await sleep(1000); check(`settings x ${Math.round(modal()?.getBoundingClientRect().x ?? NaN)}, bar covered ${document.elementFromPoint(200, innerHeight - 50)?.closest('.tab-bar') === null}`); }
document.querySelector('.modal-head .back-btn')?.click();
await sleep(1500);
check(`closed: settings ${modal() ? 'STILL OPEN' : 'gone'}, page "${document.querySelector('.view-title')?.textContent}"`);
