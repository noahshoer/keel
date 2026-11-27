// The drawer's settings button slides in (the theme moved to Settings in HIG step 9) and out with the drawer
// (slowed to 4 s so screenshots catch it mid-slide).
const sb = document.querySelector('.sidebar');
sb.style.transitionDuration = '4s';
sb.style.transitionTimingFunction = 'linear';
const where = () => {
  const dx = new DOMMatrix(getComputedStyle(sb).transform).m41;
  const t = document.querySelector('.brand .settings-btn').getBoundingClientRect();
  return `drawer shift ${Math.round(dx)}, settings button x ${Math.round(t.x)}`;
};
await sleep(1000);
document.querySelector('.menu-btn').click();
check('opening');
for (let i = 0; i < 4; i++) { await sleep(1000); check(where()); }
await sleep(1000);
document.querySelector('.drawer-scrim').click();
check('closing');
for (let i = 0; i < 4; i++) { await sleep(1000); check(where()); }
