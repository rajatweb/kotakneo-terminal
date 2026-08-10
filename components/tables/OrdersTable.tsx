"use client";

import { formatPrice } from "@/lib/format";
import type { NormalizedOrder, OrderStatus } from "@/lib/kotakNeo/normalize";
import { EmptyState } from "./PositionsTable";

const STATUS_STYLES: Record<OrderStatus, string> = {
  COMPLETE: "bg-kite-green/10 text-kite-green",
  OPEN: "bg-kite-blue/10 text-kite-blue",
  "TRIGGER PENDING": "bg-amber-100 text-amber-700",
  CANCELLED: "bg-kite-surface-muted text-kite-text-faint",
  REJECTED: "bg-kite-red/10 text-kite-red",
  PENDING: "bg-kite-surface-muted text-kite-text-faint",
};

export default function OrdersTable({ orders }: { orders: NormalizedOrder[] }) {
  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <div className="mb-4">
        <h1 className="text-[16px] font-semibold tracking-tight text-kite-text">
          Orders <span className="text-kite-text-faint">({orders.length})</span>
        </h1>
      </div>

      <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {orders.length === 0 ? (
          <EmptyState message="You haven't placed any orders today." />
        ) : (
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-kite-border bg-kite-surface-muted/60 text-left text-kite-text-faint">
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Time</th>
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Instrument</th>
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Type</th>
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Product</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Qty</th>
                <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Price</th>
                <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-kite-border last:border-b-0 hover:bg-kite-surface-muted/60">
                  <td className="px-4 py-2.5 tabular-nums text-kite-text-muted">{order.time}</td>
                  <td className="px-4 py-2.5 font-medium text-kite-text">
                    {order.tradingSymbol}
                    <span className="ml-1.5 text-[10px] font-normal text-kite-text-faint">
                      {order.exchangeSegment.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={order.side === "BUY" ? "text-kite-blue" : "text-kite-orange"}>
                      {order.side}
                    </span>
                    <span className="ml-1 text-kite-text-faint">{order.kind}</span>
                  </td>
                  <td className="px-4 py-2.5 text-kite-text-muted">{order.product}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                    {order.filledQty}/{order.qty}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-kite-text">
                    {formatPrice(order.price)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      title={order.rejectionReason}
                      className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium ${STATUS_STYLES[order.status]}`}
                    >
                      {order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
