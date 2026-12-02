export const FIRST_HISTORY_DATE = "2021-09-12";
export const DAY_MS = 86_400_000;
export const HISTORY_RANGES = { "30d": 30, "90d": 90, "1y": 365, all: null } as const;
export type HistoryRange = keyof typeof HISTORY_RANGES;
export type HistoryPoint = { date: string; price: number; volume: number };

export function utcDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function historyWindow(range: HistoryRange, now = Date.now()) {
  const end = utcDate(now - DAY_MS);
  const days = HISTORY_RANGES[range];
  const start = days === null ? FIRST_HISTORY_DATE : utcDate(now - days * DAY_MS);
  return { start, end };
}

export function isHistoryRange(value: string): value is HistoryRange {
  return Object.hasOwn(HISTORY_RANGES, value);
}

export function historyHref(item: string, rank?: number, range?: HistoryRange) {
  const params = new URLSearchParams({ item });
  if (rank !== undefined) params.set("rank", String(rank));
  if (range !== undefined) params.set("range", range);
  return `/price-history?${params}`;
}
