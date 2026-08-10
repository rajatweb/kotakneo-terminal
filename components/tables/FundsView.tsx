"use client";

import { formatPrice } from "@/lib/format";
import type { NormalizedFunds } from "@/lib/kotakNeo/normalize";

export default function FundsView({ funds }: { funds: NormalizedFunds }) {
  const rows: { label: string; value: number }[] = [
    { label: "Margin used", value: -funds.marginUsed },
    { label: "Collateral (liquid funds)", value: funds.collateral },
    { label: "Payin", value: funds.payIn },
    { label: "Payout", value: funds.payOut > 0 ? -funds.payOut : 0 },
  ];

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <h1 className="mb-4 text-[16px] font-semibold tracking-tight text-kite-text">Funds</h1>

      <div className="max-w-md overflow-hidden rounded-xl border border-kite-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="border-b border-kite-border bg-gradient-to-br from-kite-blue to-kite-blue-dark px-5 py-5">
          <p className="text-[11px] font-medium uppercase tracking-wide text-white/70">
            Available margin
          </p>
          <p className="tabular-nums text-[28px] font-semibold text-white">
            {formatPrice(funds.availableMargin)}
          </p>
        </div>

        <div className="divide-y divide-kite-border">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between px-5 py-3 text-[13px]">
              <span className="text-kite-text-muted">{row.label}</span>
              <span
                className={`tabular-nums font-medium ${row.value < 0 ? "text-kite-red" : "text-kite-text"}`}
              >
                {formatPrice(row.value)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
