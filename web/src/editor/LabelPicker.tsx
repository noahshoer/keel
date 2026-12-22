// The Labels chip and its menu: tick labels, or type a new one and press
// Enter (it's created and ticked). crates/ui/src/editor.rs `LabelPicker`.
import { useState } from "react";
import type { Label } from "../bindings";
import { existingLabel, labelChoices, labelChosen, labelGroups, labelNameProblem } from "../core";
import { addLabel, setLabelColor } from "../ipc/actions";
import { CheckCircleIcon, TagSmallIcon } from "../shell/icons";
import { LabelColorPicker } from "./LabelColorPicker";
import { labelColorVar, labelTagColor } from "./labelColors";
import { PickerFrame } from "./PickerFrame";
import { cx, type Face, type PopProps } from "./pop";

function LabelMenu({
  labels,
  selected,
  onToggle,
  onChanged,
  onClose,
}: {
  labels: Label[];
  selected: string[];
  onToggle: (name: string) => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [coloring, setColoring] = useState<Label | null>(null);
  if (coloring !== null) {
    return (
      <PickerFrame title="Labels" className="menu label-pop" onClose={onClose}>
        <LabelColorPicker
          label={coloring}
          onBack={() => setColoring(null)}
          onPick={(color) => {
            setColoring(null);
            setLabelColor(coloring.id, color).then(onChanged, onChanged);
          }}
        />
      </PickerFrame>
    );
  }
  const shown = labelChoices(labels, selected, draft);
  // A label stored with spaces can still be ticked; a new one can't be made.
  const problem = existingLabel(labels, draft, null) === null ? labelNameProblem(draft) : null;
  return (
    <PickerFrame title="Labels" className="menu label-pop" onClose={onClose}>
      <input
        className="label-new"
        placeholder="Find or add a label"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const name = draft.trim();
          if (!name || problem !== null) return;
          if (!labelChosen(selected, name)) onToggle(name);
          setDraft("");
          addLabel(name).then(onChanged, onChanged);
        }}
      />
      {problem !== null ? (
        <p className="name-note" aria-live="polite">
          {problem}
        </p>
      ) : null}
      {labels.length === 0 ? <div className="label-empty">No labels yet</div> : null}
      {shown.map(({ label: l, on }) => {
        return (
          <div
            key={l.id}
            className={on ? "label-row on" : "label-row"}
            style={on ? { color: labelTagColor(l.color) } : undefined}
          >
            <label className="label-opt">
              <input type="checkbox" checked={on} onChange={() => onToggle(l.name)} />
              <span className="label-tag-icon" style={{ color: labelColorVar(l.color) }}>
                <TagSmallIcon />
              </span>
              <span className="menu-label">{l.name}</span>
            </label>
            <button
              type="button"
              className="label-color-btn"
              aria-label={`Color for ${l.name}`}
              onClick={() => setColoring(l)}
            >
              Color
            </button>
            {on ? (
              <span className="menu-check">
                <CheckCircleIcon />
              </span>
            ) : null}
          </div>
        );
      })}
    </PickerFrame>
  );
}

export function LabelPicker({
  labels,
  selected,
  text,
  hasNew = false,
  open,
  setOpen,
  onToggle,
  onChanged,
  face,
}: PopProps & {
  labels: Label[];
  /** The ticked names. */
  selected: string[];
  /** The chip's text. */
  text: string;
  /** A typed label doesn't exist yet: the chip is yellow on the card. */
  hasNew?: boolean;
  onToggle: (name: string) => void;
  /** After a label was created (reload the lists). */
  onChanged: () => void;
  /** The task view's look for the button. */
  face?: Face;
}) {
  const isOpen = open === "labels";
  // The chip reads in the color of the label chosen last.
  const lastChosen = selected[selected.length - 1];
  const isNew = hasNew && face === undefined;
  const tint = isNew || lastChosen === undefined ? undefined : labelGroups([lastChosen], labels)[0];
  return (
    <div className="chip-wrap">
      <button
        type="button"
        className={cx(
          face?.className ?? "chip chip-btn",
          face === undefined && tint !== undefined && "pill-tinted pill-set",
          isNew && "pill-new",
          isOpen && "chip-open",
        )}
        title="Labels"
        // On the card, a label with no color reads in the green of the other pills with none.
        style={
          tint !== undefined
            ? { color: face === undefined ? labelTagColor(tint.color) : labelColorVar(tint.color) }
            : undefined
        }
        onClick={() => setOpen(isOpen ? null : "labels")}
      >
        {face === undefined || face.icon ? (
          <span className="chip-icon pill-tag">
            <TagSmallIcon />
          </span>
        ) : null}
        {face?.text ?? text}
      </button>
      {isOpen ? (
        <LabelMenu
          labels={labels}
          selected={selected}
          onToggle={onToggle}
          onChanged={onChanged}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
