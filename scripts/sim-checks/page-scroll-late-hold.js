// The page scrolled before the add card's hold reached Swift (a keyboard that
// comes up with no animation makes WebKit scroll that early): the hold puts it
// back, and it's still in place once the card closes. The simulator can't time
// its keyboard that way, so the page scrolls itself first; it's made taller than
// the screen so it can. Without the fix the page is out of place while the card
// is open, but WebKit puts it back on closing, which on the phone it didn't do
// for 11 s. The diag log's `SV offset` lines show the same.
document.documentElement.style.height = "3000px";
document.body.style.height = "3000px";
window.scrollTo(0, 200);
await sleep(500);
check(`before the card: page at ${window.scrollY} (200 expected)`);
document.querySelector(".add-task-row.view-add").click();
await sleep(1500);
check(`card open ${document.querySelector("form.editor") !== null}: page at ${window.scrollY}, in place ${window.scrollY === 0}`);
document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
await sleep(1500);
check(`card closed ${document.querySelector("form.editor") === null}: page at ${window.scrollY}, in place ${window.scrollY === 0}`);
document.documentElement.style.height = "";
document.body.style.height = "";
check("done");
