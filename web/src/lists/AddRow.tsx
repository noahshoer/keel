// The row that adds something at the end of a list: "Add task", "Add section",
// "Add sub-task". One look everywhere (HIG step 6: a blank next row, a dotted
// circle lined up with the circles above it), one real button. Closing its form
// from the keyboard focuses it again; a click or tap leaves it at rest
// (`closeAndReturn` in shell/focus.ts).
import type { ComponentProps } from "react";
import { cx } from "../editor/pop";
import { PlusIcon } from "../shell/icons";

export function AddRow({
  label,
  className,
  ...button
}: { label: string; className: string } & Omit<ComponentProps<"button">, "children" | "type">) {
  return (
    <button type="button" className={cx("add-row", className)} {...button}>
      <span className="plus">
        <PlusIcon size={14} />
      </span>
      {label}
    </button>
  );
}
