import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { HistoryItemSearch } from "@/components/history-item-search";
import { MarketNav } from "@/components/market-nav";
import { PriceHistoryChart } from "@/components/price-history-chart";
import { historyHref, isHistoryRange, type HistoryRange } from "@/lib/history";
import { getItemHistory } from "@/lib/history-queries";

export const metadata: Metadata = { title: "Price History" };

const rangeOptions = { "30d": "30D", "90d": "90D", "1y": "1Y", all: "All" } as const;
const controlClass = "rounded-md border px-3 py-1.5 text-sm hover:bg-muted aria-[current=true]:border-[var(--wf-amber)] aria-[current=true]:text-[var(--wf-amber)]";

async function ItemHistory({ slug, rank, range }: { slug: string; rank?: number; range: HistoryRange }) {
  const history = await getItemHistory(slug, rank, range);
  if (!history) return <p role="status">Item not found. Search for another item above.</p>;

  return (
    <section aria-labelledby="history-item-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="history-item-heading" className="text-2xl font-semibold tracking-tight">{history.name}</h2>
          {history.rank >= 0 ? <p className="mt-1 text-sm text-muted-foreground">Rank {history.rank}</p> : null}
        </div>
        <nav className="flex flex-wrap gap-2" aria-label="Price history date range">
          {Object.entries(rangeOptions).map(([key, label]) => {
            if (!isHistoryRange(key)) return null;
            return (
              <Link key={key} href={historyHref(slug, history.rank, key)} scroll={false}
                prefetch={false} aria-current={range === key ? "true" : undefined} className={controlClass}>
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
      {history.ranks.length > 1 || (history.ranks.length > 0 && !history.ranks.includes(history.rank)) ? (
        <nav className="mb-5 flex flex-wrap items-center gap-2" aria-label="Item rank">
          {history.ranks.map((value) => (
            <Link key={value} href={historyHref(slug, value, range)} scroll={false}
              prefetch={false} aria-current={history.rank === value ? "true" : undefined} className={controlClass}>
              {value < 0 ? "Unranked data" : `Rank ${value}`}
            </Link>
          ))}
        </nav>
      ) : null}
      {history.missingDays > 0 ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Archive coverage is incomplete: {history.missingDays} {history.missingDays === 1 ? "day has" : "days have"} no imported export in this range.
        </p>
      ) : null}
      {history.points.length > 0 ? (
        <PriceHistoryChart key={`${slug}:${history.rank}:${range}`} points={history.points} />
      ) : (
        <p className="rounded-lg border bg-card p-6 text-muted-foreground">
          No recorded trades for this selection. Try another date range, rank, or item.
        </p>
      )}
    </section>
  );
}

export default async function PriceHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { item, rank, range } = await searchParams;
  const validItem = typeof item === "string" && item.length <= 150 && /^[a-z0-9_-]+$/.test(item);
  const validRank = typeof rank === "string" && /^(?:-1|0|[1-9]\d?)$/.test(rank);
  const validRange = typeof range === "string" && isHistoryRange(range);
  const invalid = (item !== undefined && !validItem) ||
    (rank !== undefined && !validRank) || (range !== undefined && !validRange);

  return (
    <>
      <MarketNav current="/price-history" />
      <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <header className="mb-8">
          <h1 className="text-4xl font-semibold tracking-tight">Price History</h1>
          <p className="mt-3 text-muted-foreground">See how an item’s trade price has changed over time.</p>
        </header>
        <HistoryItemSearch />
        <div className="mt-9">
          {invalid ? (
            <p role="status">This history link is invalid. Search for an item to start again.</p>
          ) : validItem ? (
            <Suspense key={`${item}:${rank}:${range}`} fallback={<p role="status">Loading price history…</p>}>
              <ItemHistory slug={item} rank={validRank ? Number(rank) : undefined} range={validRange ? range : "90d"} />
            </Suspense>
          ) : (
            <p className="rounded-lg border bg-card p-6 text-muted-foreground">
              Select an item to see its past trades.
            </p>
          )}
        </div>
        <footer className="mt-6 text-sm text-muted-foreground">
          Data: <a href="https://relics.run/history/" className="underline underline-offset-4">Relics.run price history</a>
        </footer>
      </main>
    </>
  );
}
