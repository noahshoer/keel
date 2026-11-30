// A filter's query field: the terms keel-core recognizes are highlighted as on
// the task card, an unknown name is underlined red, and the line under it says
// what's wrong, with the fix as a button (or how to combine terms while there's
// nothing to say). Under the field, keel-core's example terms, each painted as
// the field will paint it; a tap puts it in at the caret (HIG step 12).
import { type RefObject, useId, useLayoutEffect, useRef } from "react";
import type { Label } from "../bindings";
import { HighlightedTitle } from "../editor/HighlightedTitle";
import { markClass, markStyle } from "../editor/titleMarks";
import type { QueryCheck } from "./filterQuery";

export function FilterField({
  check,
  labels,
  label,
  onSubmit,
  onEscape,
  inputRef,
}: {
  check: QueryCheck;
  labels: Label[];
  /** The field's accessible name. */
  label?: string;
  onSubmit: () => void;
  onEscape?: (() => void) | undefined;
  /** To focus it inside the tap that opened it. */
  inputRef?: RefObject<HTMLTextAreaElement | null> | undefined;
}) {
  const { query, setQuery, segments, problem, fix, unhighlight, help, insert } = check;
  const problemId = useId();
  const own = useRef<HTMLTextAreaElement>(null);
  const field = inputRef ?? own;
  // Where the caret goes once an inserted term is in the field.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const at = caret.current;
    if (at === null || !field.current) return;
    caret.current = null;
    field.current.setSelectionRange(at, at);
  });
  const put = (term: string) => {
    const ta = field.current;
    // At the caret while the field has it, else after what's typed.
    const at = ta && document.activeElement === ta ? ta.selectionEnd : query.length;
    caret.current = insert(at, term);
    ta?.focus();
  };
  return (
    <>
      <HighlightedTitle
        className={problem !== null ? "filter-field invalid" : "filter-field"}
        segments={segments}
        labels={labels}
        value={query}
        placeholder="Query, e.g. today & p1"
        label={label}
        invalid={problem !== null}
        describedBy={problem !== null ? problemId : undefined}
        inputRef={field}
        autoFocus={false}
        onInput={setQuery}
        onEnter={onSubmit}
        onEscape={onEscape}
        onUnhighlight={unhighlight}
      />
      <fieldset className="filter-examples" aria-label="Example terms">
        {help.examples.map((s) => (
          <button
            key={s.text}
            type="button"
            className="filter-example"
            // The field keeps the focus (and the phone its keyboard).
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => put(s.text)}
          >
            <span className={markClass(s)} style={markStyle(s, labels)}>
              {s.text}
            </span>
          </button>
        ))}
      </fieldset>
      {/* Always mounted, so the first problem is announced (a live region
          inserted with its content often isn't read). Only the problem goes
          in it; the hint stays outside, so it isn't read on every fix. */}
      <div className="filter-live" aria-live="polite" aria-atomic="true">
        {problem !== null ? (
          <div className="filter-problem" id={problemId}>
            {problem}
            {fix !== null ? (
              <>
                {" "}
                <button type="button" className="filter-fix" onClick={() => setQuery(fix.query)}>
                  {fix.label}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      {problem === null ? <div className="filter-hint">{help.combine}</div> : null}
    </>
  );
}
