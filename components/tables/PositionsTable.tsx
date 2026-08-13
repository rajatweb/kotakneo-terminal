"use client";

import { useState } from "react";
import { formatPrice, formatSigned } from "@/lib/format";
import type { NormalizedPosition } from "@/lib/kotakNeo/normalize";
import { useTradingStore } from "@/lib/store/useTradingStore";
import OrderPanel from "@/components/dashboard/OrderPanel";
import type { WatchItem } from "@/components/providers/WatchlistProvider";
import type { ExchangeSegment } from "@/lib/kotakNeo/config";

interface ActionTarget {
  position: NormalizedPosition;
  side: "BUY" | "SELL";
  kind: "MARKET" | "LIMIT" | "SL" | "SL-M";
}

export default function PositionsTable({ positions }: { positions: NormalizedPosition[] }) {
  const { tradingMode, realizedPnL } = useTradingStore();
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);

  const unrealizedPnL = positions.reduce((sum, p) => sum + (p.pnl ?? 0), 0);
  const totalPnL = tradingMode === "PAPER" ? realizedPnL + unrealizedPnL : unrealizedPnL;

  function handleOpenAction(position: NormalizedPosition, kind: "MARKET" | "SL") {
    const exitSide = position.netQty > 0 ? "SELL" : "BUY";
    setActionTarget({
      position,
      side: exitSide,
      kind,
    });
  }

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-kite-text flex items-center gap-2">
            Positions <span className="text-kite-text-faint">({positions.length})</span>
            {tradingMode === "PAPER" ? (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 border border-purple-200 uppercase tracking-wide">
                🟣 Paper Mode
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 uppercase tracking-wide">
                🟢 Real Mode
              </span>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Total P&L Card */}
          <div className="rounded-lg border border-kite-border bg-white px-4 py-2 text-right shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-end gap-2">
              <span className="text-[10.5px] uppercase tracking-wide text-kite-text-faint">Total P&amp;L</span>
              {tradingMode === "PAPER" && (
                <span className="text-[10px] text-kite-text-faint font-normal">
                  (Realized: {formatSigned(realizedPnL)} | Unrealized: {formatSigned(unrealizedPnL)})
                </span>
              )}
            </div>
            <p
              className={`tabular-nums text-[15px] font-semibold ${totalPnL >= 0 ? "text-kite-green" : "text-kite-red"}`}
            >
              {formatSigned(totalPnL)}
            </p>
          </div>
        </div>
      </div>

      {/* Table */}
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
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => {
                const isProfitable = (position.pnl ?? 0) >= 0;
                const isLong = position.netQty > 0;
                return (
                  <tr
                    key={`${position.exchangeSegment}:${position.token}:${position.product}`}
                    className="border-b border-kite-border last:border-b-0 transition-colors hover:bg-kite-surface-muted/60 group"
                  >
                    <td className="px-4 py-3 text-kite-text-muted">{position.product}</td>
                    <td className="px-4 py-3 font-semibold text-kite-text">
                      {position.tradingSymbol}
                      <span className="ml-1.5 text-[10px] font-normal text-kite-text-faint uppercase">
                        {position.exchangeSegment.split("_")[0]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-kite-text">
                      <span className={isLong ? "text-kite-blue" : "text-kite-orange"}>
                        {position.netQty > 0 ? `+${position.netQty}` : position.netQty}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-kite-text">
                      {formatPrice(position.avgPrice)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-kite-text">
                      {position.ltp !== null ? formatPrice(position.ltp) : "—"}
                    </td>
                    <td
                      className={`px-4 py-3 text-right tabular-nums font-bold ${
                        position.pnl === null
                          ? "text-kite-text-faint"
                          : isProfitable
                          ? "text-kite-green"
                          : "text-kite-red"
                      }`}
                    >
                      {position.pnl !== null ? formatSigned(position.pnl) : "—"}
                    </td>

                    {/* Exit & SL Action Buttons */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenAction(position, "MARKET")}
                          className={`rounded px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition-all ${
                            isLong
                              ? "bg-kite-orange hover:bg-kite-orange-dark"
                              : "bg-kite-blue hover:bg-kite-blue-dark"
                          }`}
                        >
                          Exit
                        </button>
                        <button
                          onClick={() => handleOpenAction(position, "SL")}
                          className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-100 transition-colors"
                        >
                          + SL
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Order Panel Modal when Exit or SL clicked */}
      {actionTarget && (
        <OrderPanel
          item={{
            exchangeSegment: actionTarget.position.exchangeSegment as ExchangeSegment,
            token: actionTarget.position.token,
            tradingSymbol: actionTarget.position.tradingSymbol,
            displayName: actionTarget.position.symbol || actionTarget.position.tradingSymbol,
            lotSize: 1,
          }}
          ltp={actionTarget.position.ltp ?? actionTarget.position.avgPrice}
          side={actionTarget.side}
          initialKind={actionTarget.kind}
          initialQty={Math.abs(actionTarget.position.netQty)}
          initialProduct={actionTarget.position.product as any}
          onClose={() => setActionTarget(null)}
        />
      )}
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
