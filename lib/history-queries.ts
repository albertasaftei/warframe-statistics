import { and, asc, count, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "./db";
import { items, priceHistory, priceHistoryImports } from "./db/schema";
import { DAY_MS, historyWindow, type HistoryRange } from "./history";

export function searchHistoryItems(term: string) {
  const escaped = term.replace(/[\\%_]/g, "\\$&");
  return db.select({ slug: items.slug, name: items.name }).from(items)
    .where(sql`${items.name} ILIKE ${`%${escaped}%`}`)
    .orderBy(sql`(${items.name} ILIKE ${`${escaped}%`}) DESC`, items.name, items.slug)
    .limit(10);
}

export async function getItemHistory(slug: string, requestedRank: number | undefined, range: HistoryRange) {
  const [item] = await db.select({ id: items.id, name: items.name }).from(items)
    .where(eq(items.slug, slug)).limit(1);
  if (!item) return null;

  const { start, end } = historyWindow(range);
  const [ranks, [coverage]] = await Promise.all([
    db.selectDistinct({ rank: priceHistory.modRank }).from(priceHistory)
      .where(eq(priceHistory.itemId, item.id)).orderBy(asc(priceHistory.modRank)),
    db.select({ days: count() }).from(priceHistoryImports)
      .where(and(gte(priceHistoryImports.date, start), lte(priceHistoryImports.date, end))),
  ]);
  const ranked = ranks.filter(({ rank }) => rank >= 0);
  const rank = requestedRank ?? ranked[0]?.rank ?? -1;
  const points = ranks.some((entry) => entry.rank === rank)
    ? await db.select({ date: priceHistory.date, price: priceHistory.price, volume: priceHistory.volume })
      .from(priceHistory)
      .where(and(eq(priceHistory.itemId, item.id), eq(priceHistory.modRank, rank),
        gte(priceHistory.date, start), lte(priceHistory.date, end)))
      .orderBy(asc(priceHistory.date))
    : [];
  return {
    name: item.name, rank, ranks: ranks.map((entry) => entry.rank), points,
    missingDays: (Date.parse(end) - Date.parse(start)) / DAY_MS + 1 - coverage.days,
  };
}
