// What a task row shows where. Which rows appear is about the screen; the
// facts behind them (groups, counts) are keel-core's.
import type { Id, Progress, Project, Section, SortField, Task } from "../bindings";
import { allDone } from "../core";

export type RowLocation = { project: string; section: string | null };

/** A row's place line: the name, and what follows it after a slash. */
export type RowPlace = { name: string; sub: string | null };

/** The fallback when a task's project can't be found. */
export const INBOX_LOCATION: RowLocation = { project: "Inbox", section: null };

export function subtaskState(p: Progress): "none" | "some" | "all" {
  if (p.done === 0) return "none";
  return allDone(p) ? "all" : "some";
}

/** The ring's circumference on Phosphor's 256 grid, radius 96. */
const RING = 2 * Math.PI * 96;

/** `stroke-dasharray` for a ring whose edge fills by the share done. */
export function ringDash(p: Progress): string {
  return `${Math.round((RING * p.done) / p.total)} ${Math.round(RING)}`;
}

/** How much of a label has to show before it counts as showing. */
const READABLE = 20;

/** How many labels have too little showing to read. The first always shows. */
export function hiddenCount(lefts: number[], limit: number): number {
  return lefts.slice(1).filter((left) => left >= limit - READABLE).length;
}

/** What the page itself already says: `names` when it mixes projects (Today, labels…), `sectionHeads` when its headings name sections. */
export type RowPage = { names: boolean; sectionHeads: boolean };

/** Whether a project page arranged into `groups` (none: as it comes) heads its rows with their sections. */
export function showsSectionHeads(groups: readonly SortField[]): boolean {
  return groups.length === 0 || groups.includes("section");
}

/**
 * The project part a row shows on `page`, or null for none. A page that mixes
 * projects names both; a project's own page names neither, since its title and
 * section headings already do, unless its headings are by something else, where
 * a row keeps its section (shown alone, in the name's place).
 */
export function rowLocation(l: RowLocation, page: RowPage): RowPlace | null {
  if (page.names) return placeOf(l);
  if (!page.sectionHeads && l.section !== null) return { name: l.section, sub: null };
  return null;
}

/** A task's project and section as a place line. */
export function placeOf(l: RowLocation): RowPlace {
  return { name: l.project, sub: l.section };
}

/** Task `id`'s project part on `page`, looked up in `locations` (the Inbox when it isn't there). */
export function rowLocationOf(locations: Map<Id, RowLocation>, id: Id, page: RowPage): RowPlace | null {
  return rowLocation(locations.get(id) ?? INBOX_LOCATION, page);
}

export function locationText(l: RowPlace): string {
  return l.sub === null ? l.name : `${l.name} / ${l.sub}`;
}

/** Each task's project and section. Falls back to the Inbox's name. */
export function locationsOf(tasks: Task[], projects: Project[], sections: Section[]): Map<Id, RowLocation> {
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const sectionNames = new Map(sections.map((s) => [s.id, s.name]));
  const inbox = projects.find((p) => p.is_inbox)?.name ?? INBOX_LOCATION.project;
  return new Map(
    tasks.map((t) => [
      t.id,
      {
        project: names.get(t.project_id) ?? inbox,
        section: t.section_id === null ? null : (sectionNames.get(t.section_id) ?? null),
      },
    ]),
  );
}
