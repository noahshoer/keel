// Settings opens from Browse's Settings row on the phone (the sidebar's gear
// at 900 px and up) and shows this device's values; a menu opens over it and
// Escape closes the menu, then the dialog. Changes nothing.
//   scripts/sim-check.sh <udid> scripts/sim-checks/settings.js end@30
const q = (s) => document.querySelector(s);
const text = (el) => (el ? el.textContent.trim() : '?');
// Phone: the Browse tab, then its Settings row (HIG step 14 replaced the drawer and its gear).
const browse = [...document.querySelectorAll('.tab-btn')].find((b) => b.textContent.includes('Browse'));
if (browse) {
  browse.click();
  await sleep(1000);
  q('.view-head .settings-btn')?.click();
} else q('.settings-btn')?.click();
await sleep(1500);
const pass = (ok) => (ok ? 'PASS' : 'FAIL');
check(`opened from ${browse ? 'Browse' : 'the sidebar'} ${pass(!!q('.modal'))}`);
check(`modal: ${!!q('.modal')} sections ${[...document.querySelectorAll('.modal-section')].map(text).join(' / ')}`);
const sw = [...document.querySelectorAll('.modal .switch')].map((b) => `${b.title}=${b.getAttribute('aria-checked')}`);
check(`switches: ${sw.join(', ')}`);
check(`menus: ${[...document.querySelectorAll('.modal .chip-btn')].map(text).join(' / ')}`);
check(`upcoming: ${document.querySelectorAll('.upcoming-list li').length} rows; first ${text(q('.upcoming-list li'))}`);
check(`marks: ${[...document.querySelectorAll('.mark-choice')].map((b) => text(b) + (b.classList.contains('chosen') ? '*' : '')).join(', ')}`);
// HIG step 7: explanations sit in footers under the cards, rows hold a name and a control.
check(`feet: ${[...document.querySelectorAll('.setting-foot')].map(text).join(' | ')}`);
check(`hints in rows: ${document.querySelectorAll('.setting-row .setting-hint').length}`);
check(`rows: ${[...document.querySelectorAll('.setting-row')].map((r) => Math.round(r.getBoundingClientRect().height)).join(',')}`);
const info = q('.info-btn');
const ib = info?.getBoundingClientRect();
check(`info: ${info?.getAttribute('aria-label')} ${ib ? `${Math.round(ib.width)}x${Math.round(ib.height)}` : '?'}`);
info?.click();
await sleep(800);
check(`info open: ${text(q('.popover.info-tip'))} expanded ${info?.getAttribute('aria-expanded')}`);
await sleep(1500);
q('.modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await sleep(500);
check(`info after Escape: closed ${pass(!q('.popover.info-tip'))}, Settings stays ${pass(!!q('.modal'))}`);
q('.modal .chip-btn').click();
await sleep(800);
check(`menu open: ${!!q('.modal .popover.menu')} items ${document.querySelectorAll('.modal .popover .menu-item').length}`);
await sleep(1500);
q('.modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
await sleep(500);
check(`after Escape: menu closed ${pass(!q('.modal .popover.menu'))}, Settings stays ${pass(!!q('.modal'))}`);
q('.modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
// Settings' close slides on the phone; give it time to go.
await sleep(900);
check(`after second Escape: Settings closed ${pass(!q('.modal'))}`);
