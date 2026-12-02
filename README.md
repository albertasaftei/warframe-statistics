
# Warframe Market Dashboard

A dashboard for tracking the most traded items on [Warframe Market](https://warframe.market) over the last 7 days. Shows volume, average price, and median price per item with daily data synced automatically via GitHub Actions.

## Setup

1. Create a Postgres database (e.g. [Neon](https://neon.tech))
2. Copy `.env.example` to `.env.local` and set `POSTGRES_URL`
3. Run `npm run db:push` to create the tables
4. Run `npm run sync-items` to populate the item catalog
5. Run `npm run sync-stats` to import the last 7 completed UTC days of trading stats from [Relics.run](https://relics.run/history/)
6. Run `npm run dev` to start the dashboard

## Keeping data fresh

Add `POSTGRES_URL` as a secret in your GitHub repository. The `sync-stats` workflow runs every three hours (UTC) and can also be triggered manually from the Actions tab. It imports closed trades from the daily Relics.run exports. If yesterday’s export is pending publication, the workflow imports the older dates and checks for the missing file again on its next run. To sync items when new ones are added to the game, trigger the `sync-items` workflow manually from the Actions tab.

## Price history

The navigation switches between **Top Traded** (the landing page) and **Price History**. The chart icon on a dashboard row opens that item's history directly. Price History searches the dashboard's item catalog and charts the daily weighted-average platinum price of closed trades. Each item rank has its own series; days without reported observations are never filled with zeroes. The default range is 90 days. All shows the selected item's full imported history from [Relics.run](https://relics.run/history/), whose archive starts on September 12, 2021.

1. Apply the schema with `npm run db:push` before deploying, and populate the catalog. In staging, measure `pg_total_relation_size('price_history')` for representative batches and budget for the full archive, indexes, existing database data, and growth before importing into production. The full import is independent of the dashboard's seven-day sync and retention.
2. With the target `POSTGRES_URL` set, run `npm run sync-price-history -- 2021-09-12 2021-09-30` for an inclusive date interval, at most 31 days per run. Start with the latest intervals, then work backward. Transient timeouts and HTTP 429/5xx responses are retried up to three times. Repeat failed batches safely: completed dates are skipped and a date is marked complete only when its rows commit. Without dates the command checks the last seven completed UTC days.
3. Check `price_history_imports` against the published archive dates. Review logs for unknown legacy names, catalog exclusions, and download failures. A pending export is retried by the next run; rerun older failed batches manually. Check a long-traded item against the source before opening the feature.
4. To run history imports from GitHub Actions, set the repository variable `PRICE_HISTORY_SYNC_ENABLED=true`. This controls the import job only, not whether visitors can open Price History.
