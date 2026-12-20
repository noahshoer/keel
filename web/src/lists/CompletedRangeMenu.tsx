// The menu on a page's Completed heading (issue #53): how far back the list
// reaches. It lists only the ranges keel-core offers for the page
// (`views::completed_ranges`), so a page with nothing older shows no menu.
import { useRef, useState } from "react";
import type { CompletedRange } from "../bindings";
import { AnchoredMenu } from "../shell/AnchoredPopup";
import { ChevronDownSmallIcon } from "../shell/icons";
import { RANGE_LABEL } from "./completedRange";

export function CompletedRangeMenu({
  range,
  ranges,
  onPick,
}: {
  range: CompletedRange;
  ranges: CompletedRange[];
  onPick: (range: CompletedRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(() => setOpen(false)).current;
  if (ranges.length < 2) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="completed-range"
        aria-label={`Completed in, ${RANGE_LABEL[range]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {RANGE_LABEL[range]}
        <ChevronDownSmallIcon />
      </button>
      {open ? (
        <AnchoredMenu
          anchor={button}
          toggle={button}
          close={close}
          className="popover menu action-menu completed-range-menu"
          label="Completed in"
          items={ranges.map((r) => ({
            kind: "toggle" as const,
            label: RANGE_LABEL[r],
            icon: null,
            checked: r === range,
            run: () => {
              setOpen(false);
              if (r !== range) onPick(r);
            },
          }))}
        />
      ) : null}
    </>
  );
}
