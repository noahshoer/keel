// Reads app.css into flat declarations, and resolves the size values Keel uses
// to px, for the style tests (Dynamic Type: every size in rem, caps with min()).
// Dev and test only: a small scanner, so the tests need no CSS parser package.

export type Decl = { media: string[]; selector: string; prop: string; value: string };

const SKIPPED_AT_RULES = /^@(keyframes|-webkit-keyframes|font-face|page|counter-style|property)\b/;

/** Every declaration in `css`, with the `@media` / `@supports` preludes around it, outer to inner. */
export function readDecls(css: string): Decl[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Decl[] = [];
  const stack: Array<
    { kind: "group"; prelude: string } | { kind: "rule"; selector: string } | { kind: "skip" }
  > = [];
  let start = 0;
  const media = () => stack.flatMap((s) => (s.kind === "group" ? [s.prelude] : []));
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === '"' || c === "'") {
      i = skipBalanced(text, i);
      continue;
    }
    if (c === "{") {
      const head = text.slice(start, i).trim();
      const inSkip = stack.some((s) => s.kind === "skip");
      if (inSkip || SKIPPED_AT_RULES.test(head)) stack.push({ kind: "skip" });
      else if (head.startsWith("@")) stack.push({ kind: "group", prelude: head.replace(/^@\S+\s*/, "") });
      else stack.push({ kind: "rule", selector: head.replace(/\s+/g, " ") });
      start = i + 1;
    } else if (c === "}") {
      const top = stack.pop();
      if (top?.kind === "rule") pushDecls(out, media(), top.selector, text.slice(start, i));
      start = i + 1;
    }
  }
  return out;
}

function skipBalanced(text: string, at: number): number {
  const open = text[at];
  if (open === '"' || open === "'") {
    const end = text.indexOf(open, at + 1);
    return end < 0 ? text.length : end;
  }
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") i = skipBalanced(text, i);
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return i;
  }
  return text.length;
}

function pushDecls(out: Decl[], media: string[], selector: string, body: string): void {
  let from = 0;
  const parts: string[] = [];
  for (let i = 0; i <= body.length; i++) {
    const c = body[i];
    if (c === "(" || c === '"' || c === "'") i = skipBalanced(body, i);
    else if (c === ";" || i === body.length) {
      parts.push(body.slice(from, i));
      from = i + 1;
    }
  }
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).trim();
    if (prop && value) out.push({ media, selector, prop, value });
  }
}

// --- Resolving sizes -------------------------------------------------------

type Num = { px: number } | { n: number };

/**
 * `value` in px at a root of `rootPx`: px, rem, min/max/clamp and calc over
 * them. A bare number (a unitless line height) is times `fontPx`. Anything else
 * (keywords, var(), em, %) gives null.
 */
export function resolvePx(value: string, rootPx: number, fontPx?: number): number | null {
  try {
    const p = new Parser(value.trim(), rootPx);
    const v = p.expr();
    if (!p.done()) return null;
    if ("px" in v) return v.px;
    return fontPx === undefined ? null : v.n * fontPx;
  } catch {
    return null;
  }
}

class Parser {
  private i = 0;
  private readonly s: string;
  private readonly root: number;
  constructor(s: string, root: number) {
    this.s = s;
    this.root = root;
  }

  done(): boolean {
    this.ws();
    return this.i >= this.s.length;
  }

  private ws(): void {
    while (this.s[this.i] === " ") this.i++;
  }

  private eat(t: string): boolean {
    this.ws();
    if (this.s.startsWith(t, this.i)) {
      this.i += t.length;
      return true;
    }
    return false;
  }

  expr(): Num {
    let a = this.term();
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      // In calc, + and - need spaces around them; a sign glued to a number belongs to the number.
      if ((c === "+" || c === "-") && this.s[this.i + 1] === " ") {
        this.i++;
        const b = this.term();
        a = add(a, b, c === "+" ? 1 : -1);
      } else return a;
    }
  }

  private term(): Num {
    let a = this.factor();
    for (;;) {
      if (this.eat("*")) a = mul(a, this.factor());
      else if (this.eat("/")) {
        const b = this.factor();
        if (!("n" in b)) throw new Error("divide by a length");
        a = "px" in a ? { px: a.px / b.n } : { n: a.n / b.n };
      } else return a;
    }
  }

  private factor(): Num {
    this.ws();
    for (const fn of ["calc", "min", "max", "clamp"]) {
      if (this.eat(`${fn}(`)) {
        const args = [this.expr()];
        while (this.eat(",")) args.push(this.expr());
        if (!this.eat(")")) throw new Error("unclosed");
        return apply(fn, args);
      }
    }
    if (this.eat("(")) {
      const v = this.expr();
      if (!this.eat(")")) throw new Error("unclosed");
      return v;
    }
    const m = /^[-+]?(\d+\.?\d*|\.\d+)(px|rem)?/.exec(this.s.slice(this.i));
    if (!m) throw new Error(`unexpected at ${this.i}`);
    this.i += m[0].length;
    const n = Number.parseFloat(m[0]);
    if (m[2] === "px") return { px: n };
    if (m[2] === "rem") return { px: n * this.root };
    return { n };
  }
}

function add(a: Num, b: Num, sign: number): Num {
  if ("px" in a && "px" in b) return { px: a.px + sign * b.px };
  if ("n" in a && "n" in b) return { n: a.n + sign * b.n };
  throw new Error("mixed units");
}

function mul(a: Num, b: Num): Num {
  if ("n" in a && "n" in b) return { n: a.n * b.n };
  if ("px" in a && "n" in b) return { px: a.px * b.n };
  if ("n" in a && "px" in b) return { px: a.n * b.px };
  throw new Error("length times length");
}

function apply(fn: string, args: Num[]): Num {
  if (fn === "calc") {
    if (args.length !== 1) throw new Error("calc takes one");
    return args[0] as Num;
  }
  const px = args.map((a) => {
    if (!("px" in a)) throw new Error(`${fn} of numbers`);
    return a.px;
  });
  if (fn === "min") return { px: Math.min(...px) };
  if (fn === "max") return { px: Math.max(...px) };
  const [lo, mid, hi] = px as [number, number, number];
  if (px.length !== 3) throw new Error("clamp takes three");
  return { px: Math.min(Math.max(mid, lo), hi) };
}
