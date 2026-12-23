// Types into a rich text field (`RichText`) the way a browser leaves it: jsdom
// has no editing of its own.
import { fireEvent } from "@testing-library/react";

/** Leaves the field with this text, a `<div>` per line, as if it had been typed. */
export function typeRich(field: HTMLElement, text: string): void {
  field.replaceChildren(
    ...text.split("\n").map((line) => {
      const div = document.createElement("div");
      div.append(line === "" ? document.createElement("br") : line);
      return div;
    }),
  );
  fireEvent.input(field);
}
