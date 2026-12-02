const HISTORY_BASE = "https://relics.run/history";
const DOWNLOAD_TIMEOUT_MS = 30_000;
const HISTORY_DOWNLOAD_ATTEMPTS = 3;

export function fetchHistoryDay(date: string) {
  return fetch(`${HISTORY_BASE}/price_history_${date}.json`, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
}

export async function fetchPriceHistoryDay(date: string) {
  const url = `${HISTORY_BASE}/price_history_${date}.json`;
  for (let attempt = 1; attempt <= HISTORY_DOWNLOAD_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      });
      const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
      if (!retryable || attempt === HISTORY_DOWNLOAD_ATTEMPTS) return response;
      console.warn(`${date}: HTTP ${response.status} on download attempt ${attempt}; retrying`);
    } catch (error) {
      const retryable = error instanceof TypeError ||
        (error instanceof DOMException && error.name === "TimeoutError");
      if (!retryable || attempt === HISTORY_DOWNLOAD_ATTEMPTS) {
        throw new Error(`GET ${url} failed after ${attempt} attempt${attempt === 1 ? "" : "s"}`, {
          cause: error,
        });
      }
      console.warn(
        `${date}: download attempt ${attempt} failed; retrying: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
  }

  throw new Error(`${date}: exhausted history download retries`);
}

export async function fetchHistoryIds(): Promise<ReadonlyMap<string, string>> {
  const response = await fetch(`${HISTORY_BASE}/item_data/item_ids.json`, {
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`History ID mapping returned HTTP ${response.status}`);
  const values: unknown = await response.json();
  if (!isObject(values)) throw new Error("Invalid history ID mapping");
  const ids = new Map<string, string>();
  for (const [name, id] of Object.entries(values)) {
    if (typeof id !== "string" || !id) throw new Error(`Invalid history ID for ${name}`);
    ids.set(name, id);
  }
  if (ids.size === 0) throw new Error("Empty history ID mapping");
  return ids;
}

function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/[-\s]+/g, " ");
}

export function legacyItemResolver(ids: ReadonlyMap<string, string>) {
  const normalized = new Map<string, string | null>();
  for (const [name, id] of ids) {
    const key = normalizeName(name);
    normalized.set(key, !normalized.has(key) || normalized.get(key) === id ? id : null);
  }
  return (name: string) => {
    const exact = ids.get(name);
    if (exact) return exact;
    const key = normalizeName(name);
    if (normalized.has(key)) return normalized.get(key) ?? undefined;
    // Older exports omit "Blueprint" from some Prime component names.
    if (/ prime (chassis|neuroptics|systems|harness|wings)$/.test(key)) {
      return normalized.get(`${key} blueprint`) ?? undefined;
    }
    return undefined;
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type Point = { itemId: string; modRank: number; date: string; price: number; volume: number };

export function parsePriceHistory(
  data: unknown,
  date: string,
  resolveLegacyId: (name: string) => string | undefined,
  catalog: ReadonlySet<string>,
) {
  if (!isObject(data) || Object.keys(data).length === 0) throw new Error("Empty or invalid history export");
  const groups = new Map<string, Point>();
  const rankedItems = new Set<string>();
  const unmapped = new Set<string>();
  const outsideCatalog = new Set<string>();

  for (const [name, records] of Object.entries(data)) {
    if (!Array.isArray(records)) throw new Error(`Invalid history for ${name}`);
    for (const row of records) {
      if (!isObject(row)) throw new Error(`Invalid history row for ${name}`);
      if (row.order_type === "buy" || row.order_type === "sell") continue;
      const explicit = row.order_type === "closed";
      if (!explicit && Object.hasOwn(row, "order_type")) throw new Error(`Unknown order type for ${name}`);

      const timestamp = typeof row.datetime === "string" ? Date.parse(row.datetime) : NaN;
      const { volume, wa_price: price, mod_rank: rank, item_id: id } = row;
      if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date ||
          typeof volume !== "number" || !Number.isSafeInteger(volume) || volume < 0 ||
          typeof price !== "number" || !Number.isFinite(price) || price < 0 ||
          (rank != null && (typeof rank !== "number" || !Number.isSafeInteger(rank) || rank < 0)) ||
          ((explicit || id != null) && (typeof id !== "string" || !id))) {
        throw new Error(`Invalid closed history row for ${name} on ${date}`);
      }

      const itemId = typeof id === "string" ? id : resolveLegacyId(name);
      if (!itemId) {
        unmapped.add(name);
        continue;
      }
      if (!catalog.has(itemId)) {
        outsideCatalog.add(itemId);
        continue;
      }
      if (rank != null) rankedItems.add(itemId);
      if (volume === 0) continue;

      const modRank = rank ?? -1;
      const key = `${itemId}:${modRank}`;
      const point = groups.get(key) ?? { itemId, modRank, date, price: 0, volume: 0 };
      point.volume += volume;
      point.price += price * volume;
      groups.set(key, point);
    }
  }

  const rows = [...groups.values()]
    .filter(({ itemId, modRank }) => modRank >= 0 || !rankedItems.has(itemId))
    .map((point) => ({ ...point, price: Math.round(point.price / point.volume * 1000) / 1000 }));
  return { rows, unmapped, outsideCatalog };
}
