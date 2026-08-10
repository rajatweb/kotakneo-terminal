"use client";

import { formatPrice, formatSigned } from "@/lib/format";
import type { NormalizedPosition } from "@/lib/kotakNeo/normalize";

export default function PositionsTable({ positions }: { positions: NormalizedPosition[] }) {
  const totalPnl = positions.reduce((sum, p) => sum + (p.pnl ?? 0), 0);

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-[16px] font-semibold tracking-tight text-kite-text">
          Positions <span className="text-kite-text-faint">({positions.length})</span>
        </h1>
        <div className="rounded-lg border border-kite-border bg-white px-4 py-2 text-right shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[10.5px] uppercase tracking-wide text-kite-text-faint">Total P&amp;L</p>
          <p
            className={`tabular-nums text-[15px] font-semibold ${totalPnl >= 0 ? "text-kite-green" : "text-kite-red"}`}
          >
            {formatSigned(totalPnl)}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {positions.length === 0 ? (
          <EmptyState message="You don't have any positions today." />
        ) : (
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-kite-border bg-kite-surface-muted/60 text-left text-kite-text-faint">
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Product</th>
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Instrument</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Qty</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Avg.</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">LTP</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => {
                const isProfitable = (position.pnl ?? 0) >= 0;
                return (
                  <tr
                    key={`${position.exchangeSegment}:${position.token}:${position.product}`}
                    className="border-b border-kite-border last:border-b-0 transition-colors hover:bg-kite-surface-muted/60"
                  >
                    <td className="px-4 py-2.5 text-kite-text-muted">{position.product}</td>
                    <td className="px-4 py-2.5 font-medium text-kite-text">
                      {position.tradingSymbol}
                      <span className="ml-1.5 text-[10px] font-normal text-kite-text-faint">
                        {position.exchangeSegment.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">{position.netQty}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                      {formatPrice(position.avgPrice)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                      {position.ltp !== null ? formatPrice(position.ltp) : "—"}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums font-medium ${position.pnl === null ? "text-kite-text-faint" : isProfitable ? "text-kite-green" : "text-kite-red"}`}
                    >
                      {position.pnl !== null ? formatSigned(position.pnl) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 py-16 text-center">
      <p className="text-[13px] text-kite-text-muted">{message}</p>
    </div>
  );
}
