import type { WorkItem } from "./azure-devops";

const TOPDESK_REGEX = /M\d+-\d+|W\s\d+/i;

export function isUploadTask(item: WorkItem): boolean {
  return (
    item.type === "Task" &&
    item.tags.some((t) => t.toLowerCase() === "upload")
  );
}

export function isTopdeskTask(item: WorkItem): boolean {
  return item.type === "Task" && TOPDESK_REGEX.test(item.title);
}

// Verzamel-PBI's (meldingen, bugs, incidenten) en release-PBI's zijn zelf geen wijziging
export function isRecurringOrReleasePbi(item: WorkItem): boolean {
  return (
    item.tags.some((t) => t.toLowerCase() === "recurring pbi") ||
    /^\s*release\s*:?\s*\d/i.test(item.title)
  );
}

export interface ProcessedSprintData {
  pbis: WorkItem[];
  spikes: WorkItem[];
  bugs: WorkItem[];
  tasks: WorkItem[];
  uploadTasks: WorkItem[];
  topdeskTasks: WorkItem[];
  totalEffort: number;
  completedEffort: number;
  completedCount: number;
}

export function processItems(items: WorkItem[]): ProcessedSprintData {
  const pbis = items.filter((i) => i.type === "Product Backlog Item");
  const spikes = items.filter((i) => i.type === "Spike");
  const bugs = items.filter((i) => i.type === "Bug");
  const tasks = items.filter((i) => i.type === "Task");

  const uploadTasks = tasks.filter(isUploadTask);
  const topdeskTasks = tasks.filter(isTopdeskTask);

  const doneStates = new Set(["Done", "Closed", "Resolved"]);

  const backlogItems = [...pbis, ...spikes];
  const totalEffort = backlogItems.reduce((s, i) => s + (i.effort ?? 0), 0);
  const completedEffort = backlogItems
    .filter((i) => doneStates.has(i.state))
    .reduce((s, i) => s + (i.effort ?? 0), 0);

  const completedCount = backlogItems.filter((i) => doneStates.has(i.state)).length;

  return { pbis, spikes, bugs, tasks, uploadTasks, topdeskTasks, totalEffort, completedEffort, completedCount };
}
