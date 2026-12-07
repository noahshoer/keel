// The places a task can be moved to: projects and sections (the Move to… list)
// and the other tasks (Make sub-task of…). Given by the page, since a row only
// knows its own task.
import { createContext } from "react";
import type { Project, Section, Task } from "../bindings";

export type Locations = {
  projects: Project[];
  sections: Section[];
  /** Every task, checked ones included. */
  all: Task[];
};

export const LocationsContext = createContext<Locations>({ projects: [], sections: [], all: [] });
