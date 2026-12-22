// An arranged page with headings: keel-core's groups (`pageCards`), each with its
// title line when it starts one, its sub-heading, and its cards. A task in two
// label groups is drawn in both, each copy in its own group's element.

import type { CSSProperties } from "react";
import type { Id, Label, PageGroup, Reminder } from "../bindings";
import { labelColorVar } from "../editor/labelColors";
import { CardList } from "../lists/CardList";
import type { Slide } from "../lists/presence";
import type { RowLocation, RowPage } from "../lists/rowLayout";
import { SlideBox, SlideList, SlideOne } from "../lists/SlideList";
import { TagSmallIcon } from "../shell/icons";

export function ArrangedList({
  groups,
  today,
  locations,
  page,
  labels,
  reminders,
  onChanged,
}: {
  /** keel-core's groups for the page (`pageCards`), each with its cards and its title line's count. */
  groups: PageGroup[];
  today: string;
  locations: Map<Id, RowLocation>;
  page: RowPage;
  labels: Label[];
  reminders: Reminder[];
  onChanged: () => void;
}) {
  const draw = (group: PageGroup, { fresh, leaving }: Slide) => {
    const heading = group.heading.kind === "arranged" ? group.heading : null;
    const sub = heading?.sub ?? null;
    return (
      <div>
        <SlideOne
          fresh={fresh}
          show={!leaving && heading !== null && heading.starts_title && heading.title !== null}
          node={(slide) => (
            <SlideBox slide={slide} className="section-title">
              {heading?.title}
              <span className="muted">{group.count}</span>
            </SlideBox>
          )}
        />
        <SlideOne
          fresh={fresh}
          show={!leaving && sub !== null}
          node={(slide) => (
            <SlideBox slide={slide}>
              <div
                className="arrange-sub"
                style={
                  sub?.label_color != null
                    ? ({ "--tint": labelColorVar(sub.label_color) } as CSSProperties)
                    : undefined
                }
              >
                {sub?.label_color != null ? <TagSmallIcon /> : null}
                {sub?.text}
              </div>
            </SlideBox>
          )}
        />
        <CardList
          fresh={fresh}
          cards={leaving ? [] : group.cards}
          today={today}
          locations={locations}
          page={page}
          labels={labels}
          reminders={reminders}
          onChanged={onChanged}
        />
      </div>
    );
  };
  // A group that empties goes piece by piece: its cards and headings each close.
  return (
    <SlideList items={groups.map((group) => ({ key: group.key, node: (slide) => draw(group, slide) }))} />
  );
}
