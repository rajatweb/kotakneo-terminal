"use client";

import { useMemo, useState } from "react";

const RANGES = ["1D", "5D", "1M", "3M", "1Y", "5Y"];

function seededSeries(seed: string, points: number) {
  let value = 100;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;

  const series: number[] = [];
  for (let i = 0; i < points; i++) {
    hash = (hash * 1103515245 + 12345) >>> 0;
    const drift = ((hash % 1000) / 1000 - 0.5) * 6;
    value = Math.max(20, value + drift);
    series.push(value);
  }
  return series;
}

export default function PriceChart({ symbol, isPositive }: { symbol: string; isPositive: boolean }) {
  const [range, setRange] = useState("1D");

  const points = useMemo(() => seededSeries(symbol + range, 60), [symbol, range]);

  const path = useMemo(() => {
    const width = 100;
    const height = 100;
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;

    return points
      .map((value, index) => {
        const x = (index / (points.length - 1)) * width;
        const y = height - ((value - min) / span) * height;
        return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ");
  }, [points]);

  const areaPath = `${path} L100,100 L0,100 Z`;
  const strokeColor = isPositive ? "var(--kite-green)" : "var(--kite-red)";

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between px-4 pt-3.5">
        <div className="flex items-center gap-1">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => setRange(r)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              range === r
                ? "bg-kite-blue text-white shadow-sm"
                : "text-kite-text-muted hover:bg-kite-surface-muted"
            }`}
          >
            {r}
          </button>
        ))}
        </div>
        <span
          title="No historical-candle endpoint is documented in the Kotak Neo API — this chart is illustrative only."
          className="rounded bg-kite-surface-muted px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-kite-text-faint"
        >
          Demo chart
        </span>
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-64 w-full px-2 py-3">
        <defs>
          <linearGradient id={`fill-${symbol}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.25" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#fill-${symbol})`} stroke="none" />
        <path d={path} fill="none" stroke={strokeColor} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
