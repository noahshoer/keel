// The page's filter panel: the query field (the same one the sidebar uses,
// with its example terms), how many tasks it matches (or that it isn't applied
// while it doesn't read), the saved filters to start from, a broken one
// flagged, and "Save as a filter". What's typed previews on the page behind at once (`onDraft`) and is
// kept when the panel closes, as long as it reads.
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { holdPage } from "../app/pageHold";
import type { Filter } from "../bindings";
import { addFilter } from "../ipc/actions";
import { FilterField } from "../shell/FilterField";
import { type FilterNames, filterProblems, useQueryCheck } from "../shell/filterQuery";
import { openAndFocus } from "../shell/focus";
import { WarningIcon } from "../shell/icons";
import { useLayer } from "../shell/layers";
import { ArrangePanel } from "./ArrangePanel";
import { filterLine } from "./filterLine";

export function FilterSheet({
  initial,
  names,
  filters,
  counts,
  anchor,
  fieldRef,
  onDraft,
  onSave,
  onFilterAdded,
  onClose,
}: {
  /** The saved filter. */
  initial: string;
  names: FilterNames;
  filters: Filter[];
  /** What the page shows of what it has, with the draft applied. */
  counts: { shown: number; total: number };
  /** The header button it opens from. */
  anchor: RefObject<HTMLElement | null>;
  /** For focusing the field inside the tap that opens the panel. */
  fieldRef?: RefObject<HTMLTextAreaElement | null>;
  /** A draft that reads (blank is no filter) to preview; null when it doesn't. */
  onDraft: (query: string | null) => void;
  /** A blank query clears the filter. */
  onSave: (query: string) => void;
  /** A filter was created from the draft. */
  onFilterAdded?: () => void;
  /** Must keep its identity. */
  onClose: () => void;
}) {
  const check = useQueryCheck(initial, names);
  const { query, problem } = check;
  const blank = query.trim() === "";
  const valid = blank || problem === null;
  const changed = query.trim() !== initial.trim();
  const draft = valid ? query.trim() : null;

  const latestDraft = useRef(onDraft);
  latestDraft.current = onDraft;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    latestDraft.current(draft);
  }, [draft]);
  useEffect(() => holdPage(), []);

  // However it closes, a draft that reads is kept, once (unless Clear went first).
  const done = useRef(false);
  const cleared = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    if (!cleared.current && valid && changed) onSave(query.trim());
    onClose();
  };
  const latestFinish = useRef(finish);
  latestFinish.current = finish;
  const close = useCallback(() => latestFinish.current(), []);
  // The panel's own close (the sheet slides down, then `close`).
  const closer = useRef<(() => void) | null>(null);
  const leave = () => (closer.current ?? close)();
  const submit = () => {
    if (!valid) return;
    if (blank) {
      leave();
      return;
    }
    void check.confirm().then((ok) => ok && leave());
  };
  // Clear saves no filter; the panel then closes (`closes` below), which keeps nothing typed.
  const clear = () => {
    if (done.current || cleared.current) return;
    cleared.current = true;
    onSave("");
  };

  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  // Why "Save as a filter" didn't go through, until the name changes or it's tried again.
  const [createProblem, setCreateProblem] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const problems = useMemo(() => filterProblems(filters, names), [filters, names]);
  const saveable = !blank && problem === null && !filters.some((f) => f.query.trim() === query.trim());
  // While naming, Escape goes back to the query (a layer above the panel's, which closes it).
  useLayer(saveable && naming, () => setNaming(false));
  const create = () => {
    const n = name.trim();
    if (n === "" || !saveable) return;
    setCreateProblem(null);
    addFilter(n, query.trim()).then(
      () => {
        setNaming(false);
        setName("");
        onFilterAdded?.();
      },
      (e: unknown) => setCreateProblem(`Couldn’t save the filter: ${String(e)}`),
    );
  };

  return (
    <ArrangePanel
      title="Filter"
      leading={{ label: "Clear", run: clear, closes: true }}
      anchor={anchor}
      onClose={close}
      closer={closer}
      layoutKey={`${problem !== null}|${filters.length}|${saveable}|${naming}|${createProblem !== null}`}
    >
      <div className="filter-panel">
        <FilterField
          check={check}
          labels={names.labels}
          label="Query"
          onSubmit={submit}
          inputRef={fieldRef}
        />
        <p className="filter-count">{filterLine(counts, blank ? null : problem)}</p>
        {saveable && naming ? (
          <>
            <input
              ref={nameRef}
              className="project-input"
              placeholder="Filter name"
              aria-label="Filter name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setCreateProblem(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  create();
                }
              }}
            />
            {createProblem !== null ? <p className="filter-problem">{createProblem}</p> : null}
          </>
        ) : saveable ? (
          <button
            type="button"
            className="filter-save-as"
            onClick={() => openAndFocus(() => setNaming(true), nameRef)}
          >
            Save as a filter
          </button>
        ) : null}
        {filters.length > 0 ? (
          <>
            <div className="sort-section">Your filters</div>
            <ul className="sort-list">
              {filters.map((f) => {
                const broken = problems.get(f.id);
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      className={broken === undefined ? "sort-choice" : "sort-choice filter-row-broken"}
                      title={f.query}
                      onClick={() => check.setQuery(f.query)}
                    >
                      {broken !== undefined ? (
                        <span className="filter-row-warn">
                          <WarningIcon />
                        </span>
                      ) : null}
                      <span className="filter-row-name">{f.name}</span>
                      <span className="filter-row-query">{f.query}</span>
                      {broken !== undefined ? <span className="filter-row-problem">{broken}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </div>
    </ArrangePanel>
  );
}
