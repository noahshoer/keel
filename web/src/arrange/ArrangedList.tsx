// An arranged page with headings: keel-core's groups (`pageCards`), each with its
// title line when it starts one, its sub-heading, and its cards. A task in two
// label groups is drawn in both, each copy in its own group's element.

import type { CSSProperties } from "react";
import type { Id, Label, PageGroup, Reminder } from "../bindings";
import { labelColorVar } from "../editor/labelColors";
import { CardList } from "../lists/CardList";
import type { RowLocation, RowPage } from "../lists/rowLayout";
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
  return groups.map((group) => {
    const heading = group.heading.kind === "arranged" ? group.heading : null;
    return (
      <div key={group.key}>
        {heading?.starts_title && heading.title !== null ? (
          <div className="section-title">
            {heading.title}
            <span className="muted">{group.count}</span>
          </div>
        ) : null}
        {heading?.sub != null ? (
          <div
            className="arrange-sub"
            style={
              heading.sub.label_color != null
                ? ({ "--tint": labelColorVar(heading.sub.label_color) } as CSSProperties)
                : undefined
            }
          >
            {heading.sub.label_color != null ? <TagSmallIcon /> : null}
            {heading.sub.text}
          </div>
        ) : null}
        <CardList
          cards={group.cards}
          today={today}
          locations={locations}
          page={page}
          labels={labels}
          reminders={reminders}
          onChanged={onChanged}
        />
      </div>
    );
  });
}
