"use client";

import { useState, type PointerEvent } from "react";
import { DAY_MS, utcDate, type HistoryPoint } from "@/lib/history";

const priceFormat = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
const volumeFormat = new Intl.NumberFormat("en");
const dateFormat = new Intl.DateTimeFormat("en", { timeZone: "UTC", dateStyle: "medium" });
const width = 720;
const height = 265;
const left = 2;
const right = width - 2;
const top = 10;
const bottom = height - 10;

export function PriceHistoryChart({ points }: { points: HistoryPoint[] }) {
  const [index, setIndex] = useState(points.length - 1);
  const start = Date.parse(points[0].date);
  const end = Date.parse(points.at(-1)!.date);
  let low = Infinity;
  let high = -Infinity;
  for (const point of points) {
    low = Math.min(low, point.price);
    high = Math.max(high, point.price);
  }
  const min = low === high ? Math.max(0, low - 1) : low;
  const max = low === high ? high + 1 : high;
  const coordinates = points.map((point) => {
    const time = Date.parse(point.date);
    const x = end === start ? width / 2 : left + (time - start) / (end - start) * (right - left);
    const y = bottom - (point.price - min) / (max - min) * (bottom - top);
    return { time, x, y };
  });
  let path = "";
  const isolated = [];
  for (const [i, point] of coordinates.entries()) {
    const connected = point.time - coordinates[i - 1]?.time === DAY_MS;
    if (!connected && coordinates[i + 1]?.time - point.time !== DAY_MS) isolated.push(point);
    path += `${connected ? "L" : "M"}${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  }
  const selected = points[index];
  const marker = coordinates[index];
  const dateLabels = start === end ? [start] : end - start < 3 * DAY_MS ? [start, end] :
    [start, start + Math.floor((end - start) / (2 * DAY_MS)) * DAY_MS, end];

  function inspect(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * width;
    let low = 0;
    let high = coordinates.length - 1;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (x > (coordinates[mid].x + coordinates[mid + 1].x) / 2) low = mid + 1;
      else high = mid;
    }
    setIndex(low);
  }

  return (
    <figure className="rounded-lg border bg-card p-4 sm:p-6">
      <figcaption className="mb-5">
        <h3 className="font-semibold">Weighted average price</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Closed trades in platinum. Gaps indicate dates without price observations.
        </p>
      </figcaption>
      <div className="flex items-center justify-between gap-3 border-y py-3 font-mono text-xs sm:text-sm">
        <time dateTime={selected.date}>{dateFormat.format(new Date(selected.date))} UTC</time>
        <span className="text-[var(--wf-amber)]">{priceFormat.format(selected.price)} platinum</span>
        <span className="text-muted-foreground">{volumeFormat.format(selected.volume)} volume</span>
      </div>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-2 sm:gap-x-4">
        <div aria-hidden="true" className="flex shrink-0 flex-col justify-between py-1 text-right font-mono text-xs text-muted-foreground">
          {[max, (max + min) / 2, min].map((value) => <span key={value}>{priceFormat.format(value)}</span>)}
        </div>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-52 w-full touch-pan-y overflow-visible text-[var(--wf-amber)] sm:h-72"
          onPointerMove={(event) => { if (event.pointerType === "mouse") inspect(event); }}
          onPointerDown={inspect}
        >
          {[top, height / 2, bottom].map((y) => (
            <line key={y} x1={left} x2={right} y1={y} y2={y} className="stroke-border" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          {isolated.map(({ time, x, y }) => (
            <line key={time} x1={x} x2={x} y1={y - 0.2} y2={y + 0.2} stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={marker.x} x2={marker.x} y1={top} y2={bottom} stroke="currentColor" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          <line x1={marker.x} x2={marker.x} y1={marker.y - 0.2} y2={marker.y + 0.2} stroke="currentColor" strokeWidth="6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div aria-hidden="true" className={`col-start-2 flex font-mono text-[11px] text-muted-foreground ${dateLabels.length === 1 ? "justify-center" : "justify-between"}`}>
          {dateLabels.map((date, index) => (
            <span key={date} className={dateLabels.length === 3 && index === 1 ? "hidden sm:inline" : undefined}>
              {utcDate(date)}
            </span>
          ))}
        </div>
      </div>
      {points.length > 1 ? (
        <label className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span>Inspect trade dates</span>
          <input
            type="range"
            min={0}
            max={points.length - 1}
            value={index}
            onChange={(event) => setIndex(event.currentTarget.valueAsNumber)}
            aria-valuetext={`${selected.date} UTC: ${priceFormat.format(selected.price)} platinum, volume ${selected.volume}`}
            className="w-full max-w-48 accent-[var(--wf-amber)]"
          />
        </label>
      ) : <p className="mt-4 text-sm text-muted-foreground">One recorded trade date.</p>}
      <span className="sr-only">
        {points.length} recorded dates from {points[0].date} to {points.at(-1)?.date}, with prices from {priceFormat.format(low)} to {priceFormat.format(high)} platinum.
      </span>
    </figure>
  );
}
