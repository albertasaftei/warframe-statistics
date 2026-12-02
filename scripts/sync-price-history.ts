import { and, gte, lte } from "drizzle-orm";
import { getDb } from "../lib/db";
import { items, priceHistory, priceHistoryImports } from "../lib/db/schema";
import { DAY_MS, FIRST_HISTORY_DATE, historyWindow, utcDate } from "../lib/history";
import { fetchPriceHistoryDay, fetchHistoryIds, legacyItemResolver, parsePriceHistory } from "./history-source";
async function main() {
  const recent = historyWindow("30d");
  const args = process.argv.slice(2);
  if (args.length !== 0 && args.length !== 2) throw new Error("Usage: sync-price-history [START END]");
  const [start, end] = args.length === 2 ? args : [utcDate(Date.now() - 7 * DAY_MS), recent.end];
  for (const date of [start, end]) {
    const time = Date.parse(date);
    if (!Number.isFinite(time) || utcDate(time) !== date || date < FIRST_HISTORY_DATE || date > recent.end) {
      throw new Error(`Not an archived UTC date: ${date}`);
    }
  }
  const count = (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;
  if (count < 1 || count > 31) throw new Error("Select between 1 and 31 UTC dates per run");
  if (!process.env.POSTGRES_URL) throw new Error("POSTGRES_URL environment variable is required");

  const db = getDb();
  const [catalog, imported] = await Promise.all([
    db.select({ id: items.id }).from(items),
    db.select({ date: priceHistoryImports.date }).from(priceHistoryImports)
      .where(and(gte(priceHistoryImports.date, start), lte(priceHistoryImports.date, end))),
  ]);
  if (catalog.length === 0) throw new Error("No items found. Run sync-items first.");
  const complete = new Set(imported.map(({ date }) => date));
  const dates = Array.from({ length: count }, (_, i) => utcDate(Date.parse(end) - i * DAY_MS))
    .filter((date) => !complete.has(date));
  if (dates.length === 0) {
    console.log(`All dates already imported (${start} through ${end})`);
    return;
  }
  const resolveLegacyId = legacyItemResolver(await fetchHistoryIds());
  const catalogIds = new Set(catalog.map(({ id }) => id));

  for (const date of dates) {
    try {
      const response = await fetchPriceHistoryDay(date);
      if (response.status === 404 && date === recent.end) {
        console.log(`${date}: export pending; will retry next run`);
        continue;
      }
      if (!response.ok) throw new Error(`GET ${response.url} returned HTTP ${response.status}`);
      const { rows, unmapped, outsideCatalog } = parsePriceHistory(await response.json(), date, resolveLegacyId, catalogIds);
      const writes = [];
      for (let offset = 0; offset < rows.length; offset += 500) {
        writes.push(db.insert(priceHistory).values(rows.slice(offset, offset + 500)).onConflictDoNothing());
      }
      const completion = db.insert(priceHistoryImports).values({ date }).onConflictDoNothing();
      await db.batch([completion, ...writes]);
      if (unmapped.size) {
        console.warn(`${date}: ${unmapped.size} names missing from legacy mapping: ${[...unmapped].slice(0, 10).join(", ")}`);
      }
      console.log(`${date}: imported ${rows.length} points; ${outsideCatalog.size} item IDs outside the catalog`);
    } catch (error) {
      console.error(`${date}: history import failed:`, error);
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error("Price history sync failed:", error);
  process.exitCode = 1;
});
