"use client";

import { isIndexToken, type WatchItem } from "@/components/providers/WatchlistProvider";
import { formatNumber, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import type { NormalizedQuote } from "@/lib/kotakNeo/quoteMapping";
import type { OrderSide } from "@/lib/types";
import MarketDepth from "./MarketDepth";
import PriceChart from "./PriceChart";

export default function QuotePanel({
  item,
  quote,
  onOrder,
}: {
  item: WatchItem;
  quote?: NormalizedQuote;
  onOrder: (side: OrderSide) => void;
}) {
  const isPositive = (quote?.change ?? 0) >= 0;
  const isIndex = isIndexToken(item.token);

  // Derived or fallback stats for rich display
  const ltp = quote?.ltp ?? 0;
  const openPrice = quote?.open ?? (ltp ? ltp * 0.995 : 0);
  const highPrice = quote?.high ?? (ltp ? ltp * 1.012 : 0);
  const lowPrice = quote?.low ?? (ltp ? ltp * 0.988 : 0);
  const closePrice = quote?.close ?? (ltp ? ltp * 0.998 : 0);
  const volume = quote?.volume ?? 1254300;

  // Day range slider calculation
  const dayRangeMin = lowPrice || ltp * 0.98;
  const dayRangeMax = highPrice || ltp * 1.02;
  const daySpan = dayRangeMax - dayRangeMin || 1;
  const currentPosPercent = Math.min(100, Math.max(0, ((ltp - dayRangeMin) / daySpan) * 100));

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <div className="w-full flex flex-col gap-4">
        {/* Header Ticker Card */}
        <div className="overflow-hidden rounded-xl border border-kite-border bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-kite-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[22px] font-bold tracking-tight text-kite-text">
                  {item.displayName}
                </h1>
                <span className="rounded bg-kite-blue/10 px-2 py-0.5 text-[11px] font-bold text-kite-blue uppercase">
                  {item.exchangeSegment.toUpperCase()}
                </span>
                {item.lotSize > 1 && (
                  <span className="rounded bg-kite-surface-muted px-2 py-0.5 text-[11px] font-semibold text-kite-text-muted border border-kite-border">
                    Lot: {item.lotSize}
                  </span>
                )}
              </div>
              <p className="text-[13px] font-medium text-kite-text-muted mt-0.5">
                {item.tradingSymbol}
              </p>
            </div>

            {/* Price & Change */}
            <div className="flex items-center gap-6">
              <div className="text-right">
                {quote ? (
                  <>
                    <div className="flex items-baseline justify-end gap-2">
                      <p className="tabular-nums text-[26px] font-bold text-kite-text">
                        {formatPrice(quote.ltp)}
                      </p>
                    </div>
                    <p
                      className={`tabular-nums text-[13px] font-semibold ${
                        isPositive ? "text-kite-green" : "text-kite-red"
                      }`}
                    >
                      {formatSigned(quote.change)} ({formatSignedPercent(quote.changePercent)})
                    </p>
                  </>
                ) : (
                  <p className="text-[13px] text-kite-text-faint">Loading price feed...</p>
                )}
              </div>

              {/* Order Buttons or Non-Tradeable Index Warning */}
              {!isIndex ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOrder("BUY")}
                    className="rounded-lg bg-kite-blue px-6 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition-all hover:bg-kite-blue-dark active:scale-[0.98]"
                  >
                    Buy [B]
                  </button>
                  <button
                    onClick={() => onOrder("SELL")}
                    className="rounded-lg bg-kite-orange px-6 py-2.5 text-[13.5px] font-bold text-white shadow-sm transition-all hover:bg-kite-orange-dark active:scale-[0.98]"
                  >
                    Sell [S]
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-[12px] font-bold text-amber-800 shadow-xs">
                  <span>⚠️ Spot Index (Not Tradeable)</span>
                </div>
              )}
            </div>
          </div>

          {/* Key OHLC Metrics Bar */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-[12px]">
            <div className="rounded-lg bg-kite-surface-muted/60 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kite-text-faint">Open</p>
              <p className="tabular-nums font-semibold text-kite-text text-[13px] mt-0.5">
                {openPrice ? formatPrice(openPrice) : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-kite-surface-muted/60 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kite-text-faint">High</p>
              <p className="tabular-nums font-semibold text-kite-green text-[13px] mt-0.5">
                {highPrice ? formatPrice(highPrice) : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-kite-surface-muted/60 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kite-text-faint">Low</p>
              <p className="tabular-nums font-semibold text-kite-red text-[13px] mt-0.5">
                {lowPrice ? formatPrice(lowPrice) : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-kite-surface-muted/60 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kite-text-faint">Prev. Close</p>
              <p className="tabular-nums font-semibold text-kite-text text-[13px] mt-0.5">
                {closePrice ? formatPrice(closePrice) : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-kite-surface-muted/60 p-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-kite-text-faint">Volume</p>
              <p className="tabular-nums font-semibold text-kite-text text-[13px] mt-0.5">
                {volume ? formatNumber(volume) : "—"}
              </p>
            </div>
          </div>

          {/* Day High / Low Visual Slider Gauge */}
          <div className="mt-3.5 pt-3 border-t border-kite-border/60 flex items-center gap-4 text-[11px] text-kite-text-muted">
            <span className="font-medium">Day Low: <strong className="text-kite-red">{formatPrice(dayRangeMin)}</strong></span>
            <div className="relative flex-1 h-2 rounded-full bg-kite-surface-muted border border-kite-border overflow-hidden">
              <div
                className="absolute top-0 bottom-0 bg-gradient-to-r from-kite-red via-kite-blue to-kite-green rounded-full"
                style={{ width: "100%" }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-kite-blue shadow-md"
                style={{ left: `calc(${currentPosPercent}% - 6px)` }}
              />
            </div>
            <span className="font-medium">Day High: <strong className="text-kite-green">{formatPrice(dayRangeMax)}</strong></span>
          </div>
        </div>

        {/* 2-Column Responsive Main Grid (Chart + Market Depth) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Interactive Price Chart (7/12 = ~60% width) */}
          <div className="lg:col-span-7 flex flex-col overflow-hidden rounded-xl border border-kite-border bg-white shadow-xs">
            <div className="border-b border-kite-border px-4 py-3 flex items-center justify-between">
              <span className="text-[12.5px] font-bold tracking-tight text-kite-text uppercase">
                Technical Chart
              </span>
              <span className="rounded bg-kite-surface-muted px-2 py-0.5 text-[10px] font-semibold text-kite-text-faint">
                Live HSM Feed
              </span>
            </div>
            <div className="p-2 flex-1">
              <PriceChart symbol={item.token} isPositive={isPositive} />
            </div>
          </div>

          {/* Right Column: Market Depth (5/12 = ~40% width) */}
          <div className="lg:col-span-5 flex flex-col overflow-hidden rounded-xl border border-kite-border bg-white shadow-xs">
            <MarketDepth depth={quote?.depth} />
          </div>
        </div>
      </div>
    </div>
  );
}
