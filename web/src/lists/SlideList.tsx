// What a list draws, with what comes and goes opening and closing in place
// instead of jumping (the rules are presence.ts).
import { type ReactNode, useRef } from "react";
import { type Slide, type SlideItem, useSlide, useSlides } from "./presence";

/** Draws `items`, each arrival and departure told so through its `Slide`; with `fresh`, the first ones arrive too. */
export function SlideList({
  items,
  fresh = false,
}: {
  items: readonly SlideItem[];
  fresh?: boolean | undefined;
}) {
  return useSlides(items, fresh).map((item) => <Drawn key={item.key} item={item} />);
}

/** Keeps each item's element its own, whatever `node` returns. */
function Drawn({ item }: { item: Slide & Pick<SlideItem, "node"> }) {
  return item.node({ fresh: item.fresh, leaving: item.leaving });
}

/** A box that opens when it arrives and closes when it leaves. */
export function SlideBox({
  slide,
  className,
  children,
}: {
  slide: Slide;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useSlide(ref, slide);
  return (
    <div ref={ref} className={className} inert={slide.leaving}>
      {children}
    </div>
  );
}

/** One thing that may or may not be there (a group's heading): it opens when it appears and closes when it goes. */
export function SlideOne({
  show,
  fresh,
  node,
}: {
  show: boolean;
  fresh?: boolean | undefined;
  node: SlideItem["node"];
}) {
  return <SlideList fresh={fresh} items={show ? [{ key: "one", node }] : []} />;
}
