// Opening Search puts the focus in its box, and asking again while it's open
// takes it back there (issue #24, web/src/app/searchFocus.ts). Works at every
// width: the box is the sidebar's field on desktop widths (an iPad). A headless
// simulator shows no keyboard, so that part needs the phone.
const box = () => document.querySelector('.main .search-input, .sidebar-search-input');
const focused = () => box() !== null && document.activeElement === box();
const key = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }));
const button = () => document.querySelector('.tab-bar button[aria-label="Search"], .main .search-btn');
const until = async (f) => {
  const start = performance.now();
  while (!f() && performance.now() - start < 3000) await sleep(16);
  return `${f()} after ${Math.round(performance.now() - start)}ms`;
};
await check(`width ${innerWidth}; Search button ${button() !== null}`);
if (button()) button().click();
else key();
await check(`opened: focused ${await until(focused)}; box ${box()?.className}`);
await sleep(1000);
await check(`after the slide: focused ${focused()}; page scrolled ${scrollY}`);
box()?.blur();
key();
await check(`"/" again: focused ${await until(focused)}`);
if (document.querySelector('.tab-bar') && button()) {
  box()?.blur();
  button().click();
  await check(`Search tab again: focused ${await until(focused)}`);
}
await sleep(500);
await check(`end: focused ${focused()}`);
