// The add card's description is rich text: WebKit's own Bold and Italic work in
// it, typed marks and `- ` turn into formatting, and Enter and Backspace keep
// the list. (The edit menu itself needs a finger: try it on the phone.)
const field = () => document.querySelector(".editor .rich.desc");
const html = () => field().innerHTML.replace(/ (style|class|data-depth)="[^"]*"/g, "");
const expect = (name, want) => check(`${html() === want ? "ok" : "WRONG"} ${name}: ${html()}`);
const type = (text) => {
  for (const c of text) document.execCommand("insertText", false, c);
};

document.querySelector(".add-task-row.view-add")?.click();
await sleep(1500);
field().focus();
type("**caption** x");
expect("typed marks", "<div><b>caption</b> x</div>");
document.execCommand("insertParagraph");
type("- one");
document.execCommand("insertParagraph");
type("two");
expect("bullets", "<div><b>caption</b> x</div><ul><li>one</li><li>two</li></ul>");
document.getSelection().modify("extend", "backward", "word");
document.execCommand("bold");
expect("Bold on a word", "<div><b>caption</b> x</div><ul><li>one</li><li><b>two</b></li></ul>");
document.execCommand("bold");
document.execCommand("italic");
expect("Bold off, Italic on", "<div><b>caption</b> x</div><ul><li>one</li><li><i>two</i></li></ul>");
document.getSelection().collapseToEnd();
document.execCommand("insertParagraph");
document.execCommand("insertParagraph");
type("end");
check(`list ended ${field().lastElementChild.tagName === "DIV" && field().lastElementChild.textContent === "end"}`);
check(`text ${JSON.stringify(field().innerText)}`);
