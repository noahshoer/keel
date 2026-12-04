import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubSlides, unstubSlides } from "../test/slides";
import { fillHint, fillOrder, holdOrder, rowOrder, usePillSlide } from "./pillOrder";

const ROW = ["Date", "Deadline", "Priority", "Project", "Labels", "Reminders", "Repeat", "Streak"];

describe("fillOrder", () => {
  it("adds a pill at the end when it fills", () => {
    expect(fillOrder([], ["Date"], [])).toEqual(["Date"]);
    expect(fillOrder(["Date"], ["Date", "Project"], [])).toEqual(["Date", "Project"]);
  });

  it("keeps a pill filled before the date ahead of it", () => {
    // `filled` comes in the row's order: Date first.
    expect(fillOrder(["Priority"], ["Date", "Priority"], [])).toEqual(["Priority", "Date"]);
  });

  it("keeps a pill in its place while it stays filled, whatever it says", () => {
    expect(fillOrder(["Date", "Priority"], ["Date", "Priority"], ["Priority", "Date"])).toEqual([
      "Date",
      "Priority",
    ]);
  });

  it("keeps an emptied pill's place while it's retyped, so it doesn't bounce", () => {
    const emptied = fillOrder(["Date", "Priority"], ["Priority"], []);
    expect(emptied).toEqual(["Date", "Priority"]);
    expect(fillOrder(emptied, ["Date", "Priority"], [])).toEqual(["Date", "Priority"]);
  });

  it("drops emptied pills once another pill fills; one filled again then goes to the end", () => {
    const dropped = fillOrder(["Date", "Priority"], ["Priority", "Project"], []);
    expect(dropped).toEqual(["Priority", "Project"]);
    expect(fillOrder(dropped, ["Date", "Priority", "Project"], [])).toEqual(["Priority", "Project", "Date"]);
  });

  it("puts several filled at once in the title's order, then the row's", () => {
    expect(fillOrder([], ["Date", "Priority", "Project"], ["Project", "Date"])).toEqual([
      "Project",
      "Date",
      "Priority",
    ]);
  });

  it("ignores a name in the title's order that isn't filled", () => {
    expect(fillOrder([], ["Priority"], ["Date", "Priority"])).toEqual(["Priority"]);
  });
});

describe("fillHint", () => {
  it("is the typed pills, in the title's order", () => {
    expect(fillHint(["Priority", "Date"])).toEqual(["Priority", "Date"]);
  });

  it("puts a date the repeat set just before the repeat", () => {
    expect(fillHint(["Priority", "Repeat", "Streak"])).toEqual(["Priority", "Date", "Repeat", "Streak"]);
  });

  it("leaves a typed date where it was typed", () => {
    expect(fillHint(["Repeat", "Date"])).toEqual(["Repeat", "Date"]);
  });

  it("so a repeat that sets the date fills it first", () => {
    expect(fillOrder(["Priority"], ["Date", "Priority", "Repeat"], fillHint(["Priority", "Repeat"]))).toEqual(
      ["Priority", "Date", "Repeat"],
    );
  });
});

describe("holdOrder", () => {
  it("is the live order when nothing holds it", () => {
    expect(holdOrder(["A", "B"], ["B", "A"], false)).toEqual(["B", "A"]);
  });

  it("keeps the order it had while held; a pill that appears joins the end", () => {
    expect(holdOrder(["A", "B", "C"], ["S", "C", "A", "B"], true)).toEqual(["A", "B", "C", "S"]);
  });

  it("drops a pill that went, while held", () => {
    expect(holdOrder(["A", "S", "B"], ["B", "A"], true)).toEqual(["A", "B"]);
  });
});

describe("rowOrder", () => {
  it("is the row's own order with nothing filled", () => {
    expect(rowOrder(ROW, [], null)).toEqual(ROW);
  });

  it("puts the filled pills first, in fill order, then the rest in the row's", () => {
    expect(rowOrder(ROW, ["Priority", "Date"], null)).toEqual([
      "Priority",
      "Date",
      "Deadline",
      "Project",
      "Labels",
      "Reminders",
      "Repeat",
      "Streak",
    ]);
  });

  it("leads the empty pills with the offer, after every filled one", () => {
    expect(rowOrder(ROW, ["Date", "Repeat", "Project"], "Streak")).toEqual([
      "Date",
      "Repeat",
      "Project",
      "Streak",
      "Deadline",
      "Priority",
      "Labels",
      "Reminders",
    ]);
  });

  it("leaves a filled offer in fill order", () => {
    expect(rowOrder(ROW, ["Streak", "Repeat"], "Streak").slice(0, 2)).toEqual(["Streak", "Repeat"]);
  });

  it("leaves out names the row doesn't have", () => {
    expect(rowOrder(["Date", "Priority"], ["Streak", "Priority"], "Labels")).toEqual(["Priority", "Date"]);
  });
});

// biome-ignore lint/style/useComponentExportOnlyModules: a test probe, never hot-reloaded.
function Row({ order, reduced = false }: { order: string[]; reduced?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  usePillSlide(ref, order.join(), () => reduced);
  return (
    <div ref={ref}>
      {order.map((p) => (
        <span key={p} title={p} />
      ))}
    </div>
  );
}

describe("usePillSlide", () => {
  const at = new Map<string, number>();
  let animate = vi.fn();
  beforeEach(() => {
    at.clear();
    animate = stubSlides((el) => at.get(el.title) ?? 0);
  });
  afterEach(unstubSlides);

  const lay = (order: string[]) => {
    order.forEach((p, i) => {
      at.set(p, i * 100);
    });
  };

  it("slides a pill that moved from where it was", () => {
    lay(["A", "B", "C"]);
    const { rerender } = render(<Row order={["A", "B", "C"]} />);
    expect(animate).not.toHaveBeenCalled();
    lay(["C", "A", "B"]);
    rerender(<Row order={["C", "A", "B"]} />);
    const moved = animate.mock.contexts.map((el) => (el as HTMLElement).title);
    expect(moved).toEqual(["C", "A", "B"]);
    expect(animate.mock.calls[0]?.[0]).toEqual([{ transform: "translateX(200px)" }, { transform: "none" }]);
  });

  it("leaves a pill alone that didn't move", () => {
    lay(["A", "B", "C"]);
    const { rerender } = render(<Row order={["A", "B", "C"]} />);
    lay(["A", "C", "B"]);
    rerender(<Row order={["A", "C", "B"]} />);
    expect(animate.mock.contexts.map((el) => (el as HTMLElement).title)).toEqual(["C", "B"]);
  });

  it("fades instead with Reduce Motion", () => {
    lay(["A", "B"]);
    const { rerender } = render(<Row order={["A", "B"]} reduced />);
    lay(["B", "A"]);
    rerender(<Row order={["B", "A"]} reduced />);
    expect(animate.mock.calls[0]?.[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it("with Reduce Motion fades only the pills whose place in the order changed", () => {
    lay(["A", "B", "C"]);
    const { rerender } = render(<Row order={["A", "B", "C"]} reduced />);
    lay(["B", "A", "C"]);
    at.set("C", 250);
    rerender(<Row order={["B", "A", "C"]} reduced />);
    expect(animate.mock.contexts.map((el) => (el as HTMLElement).title)).toEqual(["B", "A"]);
  });

  it("doesn't slide when only the widths changed", () => {
    lay(["A", "B"]);
    const { rerender } = render(<Row order={["A", "B"]} />);
    at.set("B", 150);
    rerender(<Row order={["A", "B"]} />);
    expect(animate).not.toHaveBeenCalled();
  });
});
