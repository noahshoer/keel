// One sheet for the phone, shared by the filter and sort panels and the task
// view's pickers (HIG step 10, option A): a scrim, then the sheet with a
// grabber, a title row (an optional action leading, the title, Done
// trailing) and its content. Done, the scrim, Escape and a swipe down close
// it, all through `onClose` (sheetClose.ts). It sits on the keyboard through
// `--kb` / `--vv-h`, which gestures/sheet.ts keeps on the root (app.css).
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useCoverUndo } from "../lists/undoDelete";
import { useDialogFocus } from "../shell/focus";
import { useLayer } from "../shell/layers";
import { installSheetClose, type SheetClose } from "./sheetClose";
import { nextTabStop, tabStops } from "./tabTrap";

/** Filled with a sheet's own close (the slide, then `onClose`) while it's open; `null` otherwise. */
export type SheetCloser = { current: (() => void) | null };

/** The title row's leading button: Clear, Reset. */
export type SheetAction = {
  label: string;
  /** Its accessible name, when the label is a short form of it. */
  name?: string | undefined;
  run: () => void;
  /** Whether it also closes the sheet (Clear does; Reset doesn't). */
  closes?: boolean | undefined;
};

export function SheetHead({
  title,
  titleId,
  leading,
  onDone,
}: {
  title: string;
  titleId: string;
  leading?: SheetAction | undefined;
  onDone: () => void;
}) {
  return (
    <div className="sheet-head">
      {leading ? (
        <button
          type="button"
          className="sheet-action"
          aria-label={leading.name}
          onClick={() => {
            leading.run();
            if (leading.closes) onDone();
          }}
        >
          {leading.label}
        </button>
      ) : (
        <span />
      )}
      <h2 id={titleId} className="sheet-title">
        {title}
      </h2>
      <button type="button" className="sheet-done" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

export function Sheet({
  title,
  leading,
  onClose,
  className,
  bodyClassName,
  closer,
  children,
}: {
  title: string;
  leading?: SheetAction | undefined;
  /** Called once, after the sheet has gone. */
  onClose: () => void;
  /** Added to the sheet. */
  className?: string;
  /** Added to the content under the title row. */
  bodyClassName?: string;
  /** Filled with the sheet's own close (the slide, then `onClose`), for content that closes it (Return in a field). */
  closer?: SheetCloser | undefined;
  children: ReactNode;
}) {
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const ctl = useRef<SheetClose | null>(null);
  const latest = useRef(onClose);
  latest.current = onClose;
  const close = () => ctl.current?.close();
  if (closer) closer.current = close;

  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const c = installSheetClose(
      document,
      el,
      () => scrim.current,
      () => latest.current(),
    );
    ctl.current = c;
    return () => {
      c.uninstall();
      ctl.current = null;
    };
  }, []);
  useDialogFocus(sheet);
  useLayer(true, close);
  useCoverUndo();

  return createPortal(
    <>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes it (above); the scrim is a pointer target only. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: same. */}
      <div ref={scrim} className="sheet-scrim" onClick={close} />
      <div
        ref={sheet}
        className={className ? `sheet ${className}` : "sheet"}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          // A menu portaled out of the sheet (its React child) moves its own focus.
          if (e.key !== "Tab" || !sheet.current?.contains(e.target as Node)) return;
          const to = nextTabStop(tabStops(sheet.current), document.activeElement, e.shiftKey);
          if (!to) return;
          e.preventDefault();
          to.focus();
        }}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <SheetHead title={title} titleId={titleId} leading={leading} onDone={close} />
        <div className={bodyClassName ? `sheet-body ${bodyClassName}` : "sheet-body"}>{children}</div>
      </div>
    </>,
    document.body,
  );
}
