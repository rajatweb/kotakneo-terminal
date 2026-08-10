"use client";

import { formatNumber, formatPrice } from "@/lib/format";
import type { DepthLevel } from "@/lib/kotakNeo/quoteMapping";

export default function MarketDepth({ depth }: { depth?: { buy: DepthLevel[]; sell: DepthLevel[] } }) {
  const bids = depth?.buy ?? [];
  const asks = depth?.sell ?? [];
  const totalBidQty = bids.reduce((sum, row) => sum + row.quantity, 0);
  const totalAskQty = asks.reduce((sum, row) => sum + row.quantity, 0);
  const totalQty = totalBidQty + totalAskQty || 1;
  const bidPercent = Math.round((totalBidQty / totalQty) * 100);
  const askPercent = 100 - bidPercent;
  const maxQty = Math.max(totalBidQty, totalAskQty, 1);

  return (
    <div className="px-5 py-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-kite-text-faint">
          Market Depth (5-Level)
        </p>
        {totalBidQty > 0 && (
          <span className="text-[10.5px] font-semibold text-kite-text-muted">
            Bid {bidPercent}% / Ask {askPercent}%
          </span>
        )}
      </div>

      {bids.length === 0 && asks.length === 0 ? (
        <p className="py-8 text-center text-[12px] text-kite-text-faint">Live depth feed updating…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-6">
            <DepthTable rows={bids} side="bid" maxQty={maxQty} />
            <DepthTable rows={asks} side="ask" maxQty={maxQty} />
          </div>

          {/* Bid / Ask Progress bar */}
          <div className="mt-3 overflow-hidden rounded-full h-1.5 flex bg-kite-surface-muted border border-kite-border">
            <div className="bg-kite-green transition-all duration-300" style={{ width: `${bidPercent}%` }} />
            <div className="bg-kite-red transition-all duration-300" style={{ width: `${askPercent}%` }} />
          </div>

          <div className="mt-2 flex justify-between text-[11px] text-kite-text-muted font-medium">
            <span className="text-kite-green font-semibold">Total Buy: {formatNumber(totalBidQty)}</span>
            <span className="text-kite-red font-semibold">Total Sell: {formatNumber(totalAskQty)}</span>
          </div>
        </>
      )}
    </div>
  );
}

function DepthTable({ rows, side, maxQty }: { rows: DepthLevel[]; side: "bid" | "ask"; maxQty: number }) {
  const barColor = side === "bid" ? "bg-kite-green/10" : "bg-kite-red/10";
  const padded = [...rows, ...Array(Math.max(0, 5 - rows.length)).fill(null)].slice(0, 5);

  return (
    <table className="w-full text-[11.5px]">
      <thead>
        <tr className="text-kite-text-faint">
          <th className="pb-1 text-left font-normal">Qty</th>
          <th className="pb-1 text-left font-normal">Price</th>
          <th className="pb-1 text-right font-normal">Orders</th>
        </tr>
      </thead>
      <tbody>
        {padded.map((row, idx) =>
          row ? (
            <tr key={idx} className="relative">
              <td className="relative py-0.5 tabular-nums text-kite-text">
                <span
                  className={`absolute inset-y-0 left-0 ${barColor}`}
                  style={{ width: `${Math.max(6, (row.quantity / maxQty) * 100)}%` }}
                />
                <span className="relative">{formatNumber(row.quantity)}</span>
              </td>
              <td className={`py-0.5 tabular-nums ${side === "bid" ? "text-kite-green" : "text-kite-red"}`}>
                {formatPrice(row.price)}
              </td>
              <td className="py-0.5 text-right tabular-nums text-kite-text-muted">{row.orders}</td>
            </tr>
          ) : (
            <tr key={idx}>
              <td className="py-0.5 text-kite-text-faint">—</td>
              <td className="py-0.5 text-kite-text-faint">—</td>
              <td className="py-0.5 text-right text-kite-text-faint">—</td>
            </tr>
          )
        )}
      </tbody>
    </table>
  );
}
