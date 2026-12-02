import assert from "node:assert/strict";
import test from "node:test";
import { historyHref, historyWindow } from "../lib/history";
import { fetchPriceHistoryDay, legacyItemResolver, parsePriceHistory } from "./history-source";

const date = "2021-09-12";
const catalog = new Set(["primed", "unranked"]);
const resolveLegacyId = legacyItemResolver(new Map([["Primed Continuity", "primed"], ["Another Item", "unranked"]]));
const trade = { datetime: `${date}T00:00:00Z`, volume: 49, wa_price: 37.673 };

test("price history download retries timeouts and succeeds on a later attempt", async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts++;
    if (attempts < 3) throw new DOMException("Timed out", "TimeoutError");
    return new Response("{}", { status: 200 });
  };

  try {
    const response = await fetchPriceHistoryDay(date);
    assert.equal(response.status, 200);
    assert.equal(attempts, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("price history download does not retry missing archive dates", async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;
  globalThis.fetch = async () => {
    attempts++;
    return new Response(null, { status: 404 });
  };

  try {
    const response = await fetchPriceHistoryDay(date);
    assert.equal(response.status, 404);
    assert.equal(attempts, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("legacy exports use mapped names and do not mix open orders or ranks", () => {
  const { rows, unmapped, outsideCatalog } = parsePriceHistory({
    "Primed Continuity": [
      { ...trade, mod_rank: 0 },
      { ...trade, mod_rank: 10, wa_price: 126, volume: 36 },
      { ...trade, wa_price: 999 },
      { ...trade, order_type: "sell", wa_price: 999 },
    ],
    "Another Item": [{ ...trade, volume: 0 }],
    "Unknown Item": [trade],
  }, date, resolveLegacyId, catalog);

  assert.deepEqual(rows, [
    { itemId: "primed", modRank: 0, date, price: 37.673, volume: 49 },
    { itemId: "primed", modRank: 10, date, price: 126, volume: 36 },
  ]);
  assert.deepEqual([...unmapped], ["Unknown Item"]);
  assert.equal(outsideCatalog.size, 0);
});

test("modern exports prefer item IDs and weight prices by volume", () => {
  const { rows, outsideCatalog } = parsePriceHistory({
    "Primed Continuity": [
      { ...trade, order_type: "closed", item_id: "unranked", volume: 3, wa_price: 10 },
      { ...trade, order_type: "closed", item_id: "unranked", volume: 1, wa_price: 20 },
      { ...trade, order_type: "buy", item_id: "unranked", volume: 50, wa_price: 1 },
    ],
    "Not in catalog": [{ ...trade, order_type: "closed", item_id: "excluded" }],
  }, date, resolveLegacyId, catalog);

  assert.deepEqual(rows, [{ itemId: "unranked", modRank: -1, date, price: 12.5, volume: 4 }]);
  assert.deepEqual([...outsideCatalog], ["excluded"]);
});

test("a broken modern row cannot silently pass as legacy or a completed day", () => {
  for (const row of [
    { ...trade, order_type: "closed" },
    { ...trade, datetime: "2021-09-12T00:00:00+02:00" },
    { ...trade, wa_price: "37.673" },
    { ...trade, order_type: "other" },
  ]) {
    assert.throws(() => parsePriceHistory({ "Primed Continuity": [row] }, date, resolveLegacyId, catalog),
      /Invalid closed history row|Unknown order type/);
  }
});

test("legacy item resolution recovers known variants without guessing ambiguous names", () => {
  const resolve = legacyItemResolver(new Map([
    ["Zephyr Prime Chassis Blueprint", "zephyr"],
    ["Volt Prime Systems", "volt-systems"],
    ["Volt Prime Systems Blueprint", "volt-blueprint"],
    ["Spring-Loaded Blade", "spring"],
    ["Two-Words", "first"],
    ["Two Words", "second"],
  ]));
  assert.equal(resolve("Zephyr Prime Chassis"), "zephyr");
  assert.equal(resolve("Spring-loaded Blade"), "spring");
  assert.equal(resolve("Volt Prime Systems"), "volt-systems");
  assert.equal(resolve("Two-Words"), "first");
  assert.equal(resolve("two words"), undefined);
  assert.equal(resolve("Unknown Prime Chassis"), undefined);
});

test("ranges use completed UTC dates and dashboard links preserve rank zero", () => {
  const now = Date.parse("2026-11-30T00:01:00Z");
  assert.deepEqual(historyWindow("90d", now), { start: "2026-09-01", end: "2026-11-29" });
  assert.deepEqual(historyWindow("all", now), { start: "2021-09-12", end: "2026-11-29" });
  assert.equal(historyHref("primed_continuity", 0, "all"), "/price-history?item=primed_continuity&rank=0&range=all");
});
