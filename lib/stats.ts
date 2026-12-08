import { getClosedWorkItems, getWorkItemsByIds, workItemUrl, type ClosedWorkItem } from "./azure-devops";
import { isRecurringOrReleasePbi, isUploadTask } from "./filters";
import { buForTag, busForTags } from "./bu-config";

export type Measure = "wijzigingen" | "topdesk" | "uploads" | "meldingen" | "bugs";

export interface StatRecord {
  measure: Measure;
  key: string;
  title: string;
  url: string;
  date: string;
  month: number;
  bus: string[];
  sprint: string;
}

/** Een kwartaal of een heel jaar; `from` inclusief, `to` exclusief. */
export interface Period {
  id: string;
  label: string;
  from: string;
  to: string;
}

export interface PeriodStats {
  period: Period;
  isYear: boolean;
  /** Vergelijkingsperiode; een jaaroverzicht heeft die niet */
  previous: Period | null;
  running: boolean;
  records: StatRecord[];
  previousRecords: StatRecord[];
  tags: Array<{ tag: string; count: number; bu: string | null }>;
  generatedAt: string;
}

const MELDING = /\bM\s?\d+-\d+/i;
const TOPDESK_WIJZIGING = /\bW\s?\d{4,}\b/i;
const DAY = 86_400_000;

export function todayInAmsterdam(): string {
  return localDate(new Date().toISOString());
}

function localDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date(iso));
}

function quarterOf(year: number, q: number): Period {
  const start = (y: number, month: number) => new Date(Date.UTC(y, month, 1)).toISOString().slice(0, 10);
  return {
    id: `${year}-Q${q}`,
    label: `Q${q} ${year}`,
    from: start(year, (q - 1) * 3),
    to: start(year, q * 3),
  };
}

/** Huidig kwartaal eerst, daarna terug in de tijd. */
export function recentQuarters(today: string, count: number): Period[] {
  const year = Number(today.slice(0, 4));
  const index = year * 4 + Math.floor((Number(today.slice(5, 7)) - 1) / 3);
  return Array.from({ length: count }, (_, i) => quarterOf(Math.floor((index - i) / 4), ((index - i) % 4) + 1));
}

/** De jaren waarvan kwartalen in de keuzelijst staan, oudste eerst. */
export function yearsOf(quarters: Period[]): Period[] {
  return [...new Set(quarters.map((q) => q.id.slice(0, 4)))].sort().map((year) => ({
    id: year,
    label: year,
    from: `${year}-01-01`,
    to: `${Number(year) + 1}-01-01`,
  }));
}

function previousQuarter(quarter: Period): Period {
  return recentQuarters(quarter.from, 2)[1];
}

// Een item zonder BU-tag erft de BU van zijn bovenliggende item (maximaal 3 niveaus)
async function resolveBusinessUnits(items: ClosedWorkItem[]): Promise<Map<number, string[]>> {
  const known = new Map<number, ClosedWorkItem>(items.map((i) => [i.id, i]));
  let frontier = items;
  for (let level = 0; level < 3; level++) {
    const missing = [
      ...new Set(
        frontier
          .filter((i) => busForTags(i.tags).length === 0 && i.parentId && !known.has(i.parentId))
          .map((i) => i.parentId!)
      ),
    ];
    if (missing.length === 0) break;
    frontier = await getWorkItemsByIds(missing);
    for (const parent of frontier) known.set(parent.id, parent);
  }

  const resolve = (item: ClosedWorkItem | undefined, depth: number): string[] => {
    if (!item) return [];
    const own = busForTags(item.tags);
    if (own.length > 0 || depth >= 3 || !item.parentId) return own;
    return resolve(known.get(item.parentId), depth + 1);
  };
  return new Map(items.map((i) => [i.id, resolve(i, 0)]));
}

function buildRecords(items: ClosedWorkItem[], bus: Map<number, string[]>, period: Period): StatRecord[] {
  const records: StatRecord[] = [];
  const meldingen = new Map<string, StatRecord>();

  const sorted = [...items].sort((a, b) => a.closedDate!.localeCompare(b.closedDate!));
  for (const item of sorted) {
    const date = localDate(item.closedDate!);
    const base = {
      title: item.title,
      url: workItemUrl(item.id),
      date,
      month: Number(date.slice(5, 7)) - Number(period.from.slice(5, 7)),
      bus: bus.get(item.id) ?? [],
      sprint: item.iterationPath,
    };
    const add = (measure: Measure) => records.push({ ...base, measure, key: `${measure}-${item.id}` });

    if (item.type === "Product Backlog Item" && !isRecurringOrReleasePbi(item)) {
      add(TOPDESK_WIJZIGING.test(item.title) ? "topdesk" : "wijzigingen");
    }
    if (item.type === "Bug") add("bugs");
    if (isUploadTask(item)) add("uploads");

    // Een melding telt één keer, ook als er meerdere items met hetzelfde nummer zijn
    const melding = item.title.match(MELDING)?.[0].toUpperCase().replace(/\s/g, "");
    if (melding) {
      const earlier = meldingen.get(melding);
      meldingen.set(melding, {
        ...base,
        measure: "meldingen",
        key: `meldingen-${melding}`,
        bus: [...new Set([...(earlier?.bus ?? []), ...base.bus])],
      });
    }
  }

  return [...records, ...meldingen.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function within(items: ClosedWorkItem[], from: string, to: string): ClosedWorkItem[] {
  return items.filter((i) => {
    if (!i.closedDate) return false;
    const date = localDate(i.closedDate);
    return date >= from && date < to;
  });
}

export async function getPeriodStats(periodId: string, today: string): Promise<PeriodStats> {
  const quarters = recentQuarters(today, 4);
  const isYear = /^\d{4}$/.test(periodId);
  const period = (isYear ? yearsOf(quarters) : quarters).find((p) => p.id === periodId);
  if (!period) throw new Error(`Onbekende periode: ${periodId}`);
  const previous = isYear ? null : previousQuarter(period);
  const running = today < period.to;

  // Een lopend kwartaal vergelijken we met evenveel dagen van het vorige kwartaal
  let previousEnd = previous?.to ?? period.from;
  if (previous && running) {
    const elapsed = Date.parse(today) - Date.parse(period.from) + DAY;
    const cut = new Date(Date.parse(previous.from) + elapsed).toISOString().slice(0, 10);
    if (cut < previousEnd) previousEnd = cut;
  }

  const all = await getClosedWorkItems(previous?.from ?? period.from, period.to);
  const current = within(all, period.from, period.to);
  const earlier = previous ? within(all, previous.from, previousEnd) : [];
  const bus = await resolveBusinessUnits([...current, ...earlier]);

  const tagCounts = new Map<string, number>();
  for (const item of current) {
    for (const tag of item.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }

  return {
    period,
    isYear,
    previous,
    running,
    records: buildRecords(current, bus, period),
    previousRecords: previous ? buildRecords(earlier, bus, previous) : [],
    tags: [...tagCounts]
      .map(([tag, count]) => ({ tag, count, bu: buForTag(tag) }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
    generatedAt: new Date().toISOString(),
  };
}
