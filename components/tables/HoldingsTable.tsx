"use client";

import { formatNumber, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import type { NormalizedHolding } from "@/lib/kotakNeo/normalize";
import { EmptyState } from "./PositionsTable";

export default function HoldingsTable({ holdings }: { holdings: NormalizedHolding[] }) {
  const totalInvestment = holdings.reduce((sum, h) => sum + h.avgCost * h.qty, 0);
  const totalCurValue = holdings.reduce((sum, h) => sum + h.curValue, 0);
  const totalPnl = totalCurValue - totalInvestment;

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-[16px] font-semibold tracking-tight text-kite-text">
          Holdings <span className="text-kite-text-faint">({holdings.length})</span>
        </h1>
        <div className="flex gap-2">
          <StatCard label="Investment" value={formatPrice(totalInvestment)} />
          <StatCard label="Current value" value={formatPrice(totalCurValue)} />
          <StatCard
            label="P&L"
            value={formatSigned(totalPnl)}
            tone={totalPnl >= 0 ? "positive" : "negative"}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {holdings.length === 0 ? (
          <EmptyState message="You don't have any holdings." />
        ) : (
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-kite-border bg-kite-surface-muted/60 text-left text-kite-text-faint">
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Instrument</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Qty</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Avg. cost</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">LTP</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Cur. val</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">P&amp;L</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Net chg.</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Day chg.</th>
              </tr>
            </thead>
            <tbody>
              {holdings.map((holding) => {
                const isProfitable = holding.pnl >= 0;
                const isDayPositive = (holding.dayChangePercent ?? 0) >= 0;
                return (
                  <tr
                    key={`${holding.exchangeSegment}:${holding.token}`}
                    className="border-b border-kite-border last:border-b-0 transition-colors hover:bg-kite-surface-muted/60"
                  >
                    <td className="px-4 py-2.5 font-medium text-kite-text">
                      {holding.symbol}
                      <span className="ml-1.5 text-[10px] font-normal text-kite-text-faint">
                        {holding.exchangeSegment.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">{holding.qty}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                      {formatPrice(holding.avgCost)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                      {formatPrice(holding.ltp)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                      {formatNumber(holding.curValue)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums font-medium ${isProfitable ? "text-kite-green" : "text-kite-red"}`}
                    >
                      {formatSigned(holding.pnl)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums ${isProfitable ? "text-kite-green" : "text-kite-red"}`}
                    >
                      {formatSignedPercent(holding.pnlPercent)}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right tabular-nums ${holding.dayChangePercent === null ? "text-kite-text-faint" : isDayPositive ? "text-kite-green" : "text-kite-red"}`}
                    >
                      {holding.dayChangePercent !== null ? formatSignedPercent(holding.dayChangePercent) : "—"}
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

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "positive" | "negative";
}) {
  const color =
    tone === "positive" ? "text-kite-green" : tone === "negative" ? "text-kite-red" : "text-kite-text";
  return (
    <div className="rounded-lg border border-kite-border bg-white px-4 py-2 text-right shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="text-[10.5px] uppercase tracking-wide text-kite-text-faint">{label}</p>
      <p className={`tabular-nums text-[14px] font-semibold ${color}`}>{value}</p>
    </div>
  );
}
