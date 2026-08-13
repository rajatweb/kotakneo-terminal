"use client";

import { AlertCircle, ChevronDown, ChevronUp, Clock, RefreshCw, X } from "lucide-react";
import { useState, useCallback } from "react";
import { cancelOrder, fetchOrderHistory, fetchTradeBook } from "@/lib/kotakApi";
import { formatPrice, formatSigned } from "@/lib/format";
import type { NormalizedOrder, NormalizedTrade, OrderStatus } from "@/lib/kotakNeo/normalize";
import { normalizeTrades } from "@/lib/kotakNeo/normalize";
import { useTradingStore } from "@/lib/store/useTradingStore";
import { EmptyState } from "./PositionsTable";

type Tab = "orders" | "trades";

const STATUS_STYLES: Record<OrderStatus, { pill: string; dot: string }> = {
  COMPLETE:           { pill: "bg-kite-green/10 text-kite-green border-kite-green/20",         dot: "bg-kite-green" },
  OPEN:               { pill: "bg-kite-blue/10 text-kite-blue border-kite-blue/20",            dot: "bg-kite-blue animate-pulse" },
  "TRIGGER PENDING":  { pill: "bg-amber-50 text-amber-700 border-amber-200",                   dot: "bg-amber-500" },
  CANCELLED:          { pill: "bg-kite-surface-muted text-kite-text-faint border-kite-border", dot: "bg-kite-text-faint" },
  REJECTED:           { pill: "bg-kite-red/10 text-kite-red border-kite-red/20",               dot: "bg-kite-red" },
  PENDING:            { pill: "bg-kite-surface-muted text-kite-text-faint border-kite-border", dot: "bg-kite-text-faint" },
};

const CANCELLABLE: OrderStatus[] = ["OPEN", "TRIGGER PENDING", "PENDING"];

/* ─── Order History Drawer ─── */
type HistoryEntry = { time: string; status: string; reason?: string };

function OrderHistoryDrawer({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useState(() => {
    fetchOrderHistory(orderId)
      .then((raw) => {
        const rows = (raw as { data?: Record<string, unknown>[] })?.data ?? [];
        setEntries(rows.map((r) => ({
          time: String(r.flDtTm ?? r.ordDtTm ?? ""),
          status: String(r.ordSt ?? ""),
          reason: r.rejRsn && r.rejRsn !== "--" ? String(r.rejRsn) : undefined,
        })));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load history"))
      .finally(() => setLoading(false));
  });

  return (
    <div className="border-t border-kite-border bg-kite-surface-muted/40 px-5 py-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-kite-text-faint flex items-center gap-1.5">
          <Clock size={11} /> Order History &middot; <span className="font-mono normal-case">{orderId}</span>
        </span>
        <button onClick={onClose} className="text-kite-text-faint hover:text-kite-text transition-colors">
          <X size={14} />
        </button>
      </div>
      {loading && <p className="text-[12px] text-kite-text-faint animate-pulse">Loading history…</p>}
      {error && <p className="text-[12px] text-kite-red">{error}</p>}
      {entries && entries.length === 0 && <p className="text-[12px] text-kite-text-faint">No history found.</p>}
      {entries && entries.length > 0 && (
        <ol className="relative border-l border-kite-border ml-2 space-y-3">
          {entries.map((e, i) => (
            <li key={i} className="pl-4 relative">
              <span className="absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-kite-blue shadow-sm" />
              <p className="text-[11.5px] font-semibold text-kite-text capitalize">{e.status}</p>
              <p className="text-[10.5px] text-kite-text-faint">{e.time}</p>
              {e.reason && (
                <p className="text-[10.5px] text-kite-red mt-0.5 flex items-center gap-1">
                  <AlertCircle size={10} /> {e.reason}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ─── Order Row ─── */
function OrderRow({ order, onCancelled }: { order: NormalizedOrder; onCancelled: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);

  const { tradingMode, cancelPaperOrder } = useTradingStore();

  const effectiveStatus: OrderStatus = cancelled ? "CANCELLED" : order.status;
  const style = STATUS_STYLES[effectiveStatus];
  const canCancel = CANCELLABLE.includes(effectiveStatus) && !cancelled;

  async function handleCancel(e: React.MouseEvent) {
    e.stopPropagation();
    setCancelling(true);
    setCancelError(null);
    try {
      if (tradingMode === "PAPER") {
        cancelPaperOrder(order.id);
      } else {
        await cancelOrder(order.id);
      }
      setCancelled(true);
      onCancelled();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setCancelling(false);
    }
  }

  const isComplete = effectiveStatus === "COMPLETE";
  const priceDisplay =
    isComplete && order.avgPrice > 0
      ? formatPrice(order.avgPrice)
      : order.price > 0
      ? formatPrice(order.price)
      : "MKT";
  const isAvg = isComplete && order.avgPrice > 0 && order.avgPrice !== order.price;

  return (
    <>
      <tr
        onClick={() => setExpanded((v) => !v)}
        className="border-b border-kite-border last:border-b-0 hover:bg-kite-surface-muted/50 cursor-pointer transition-colors group"
      >
        <td className="px-4 py-3 tabular-nums text-[11.5px] text-kite-text-muted whitespace-nowrap">{order.time}</td>

        <td className="px-4 py-3">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-kite-text">{order.tradingSymbol}</span>
            <span className="text-[10px] text-kite-text-faint">{order.exchangeSegment.split("_")[0].toUpperCase()}</span>
            {order.isAMO && (
              <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-700 border border-amber-200">AMO</span>
            )}
          </div>
        </td>

        <td className="px-4 py-3">
          <span className={`font-semibold ${order.side === "BUY" ? "text-kite-blue" : "text-kite-orange"}`}>{order.side}</span>
          <span className="ml-1 text-[11px] text-kite-text-faint">{order.kind}</span>
        </td>

        <td className="px-4 py-3 text-kite-text-muted text-[11.5px]">{order.product}</td>

        <td className="px-4 py-3 text-right tabular-nums">
          <span className={order.filledQty > 0 ? "text-kite-text font-semibold" : "text-kite-text-muted"}>{order.filledQty}</span>
          <span className="text-kite-text-faint">/{order.qty}</span>
        </td>

        <td className="px-4 py-3 text-right tabular-nums">
          <span className="text-kite-text font-semibold">{priceDisplay}</span>
          {isAvg && <span className="ml-1 text-[9.5px] text-kite-text-faint">avg</span>}
          {order.triggerPrice && (
            <div className="text-[10px] text-kite-text-faint">trig {formatPrice(order.triggerPrice)}</div>
          )}
        </td>

        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              title={order.rejectionReason}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${style.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              {effectiveStatus}
            </span>
            {canCancel && (
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="invisible group-hover:visible rounded px-1.5 py-0.5 text-[10px] font-semibold text-kite-red border border-kite-red/30 hover:bg-kite-red/10 transition-all disabled:opacity-50"
              >
                {cancelling ? "…" : "Cancel"}
              </button>
            )}
            <span className="ml-auto text-kite-text-faint opacity-0 group-hover:opacity-100 transition-opacity">
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </span>
          </div>
          {cancelError && <p className="text-[10px] text-kite-red mt-0.5">{cancelError}</p>}
          {order.rejectionReason && effectiveStatus === "REJECTED" && (
            <p className="text-[10px] text-kite-red mt-0.5 flex items-center gap-1 max-w-[200px]">
              <AlertCircle size={9} className="shrink-0" />
              <span className="truncate">{order.rejectionReason}</span>
            </p>
          )}
        </td>
      </tr>

      {expanded && (
        <tr className="border-b border-kite-border">
          <td colSpan={7} className="p-0">
            <OrderHistoryDrawer orderId={order.id} onClose={() => setExpanded(false)} />
          </td>
        </tr>
      )}
    </>
  );
}

/* ─── Trade Book Table ─── */
function TradesTable({ trades }: { trades: NormalizedTrade[] }) {
  if (trades.length === 0) return <EmptyState message="No trades executed today." />;
  return (
    <table className="w-full text-[12.5px]">
      <thead>
        <tr className="border-b border-kite-border bg-kite-surface-muted/60 text-left text-kite-text-faint">
          <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Time</th>
          <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Instrument</th>
          <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Side</th>
          <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Product</th>
          <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Qty</th>
          <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Avg Price</th>
          <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Value</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((t, i) => (
          <tr key={`${t.id}-${i}`} className="border-b border-kite-border last:border-b-0 hover:bg-kite-surface-muted/40">
            <td className="px-4 py-3 tabular-nums text-[11.5px] text-kite-text-muted whitespace-nowrap">{t.time}</td>
            <td className="px-4 py-3 font-semibold text-kite-text">
              {t.tradingSymbol}
              <span className="ml-1.5 text-[10px] font-normal text-kite-text-faint">{t.exchangeSegment.split("_")[0].toUpperCase()}</span>
            </td>
            <td className="px-4 py-3">
              <span className={`font-semibold ${t.side === "BUY" ? "text-kite-blue" : "text-kite-orange"}`}>{t.side}</span>
              <span className="ml-1 text-[11px] text-kite-text-faint">{t.kind}</span>
            </td>
            <td className="px-4 py-3 text-kite-text-muted text-[11.5px]">{t.product}</td>
            <td className="px-4 py-3 text-right tabular-nums font-semibold text-kite-text">{t.filledQty}</td>
            <td className="px-4 py-3 text-right tabular-nums font-semibold text-kite-text">{formatPrice(t.avgPrice)}</td>
            <td className="px-4 py-3 text-right tabular-nums text-kite-text-muted">{formatPrice(t.avgPrice * t.filledQty)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ─── Main Export ─── */
export default function OrdersTable({ orders, onReload }: { orders: NormalizedOrder[]; onReload: () => void }) {
  const [tab, setTab] = useState<Tab>("orders");
  const [realTrades, setRealTrades] = useState<NormalizedTrade[] | null>(null);
  const [tradesLoading, setTradesLoading] = useState(false);
  const [tradesError, setTradesError] = useState<string | null>(null);

  const { tradingMode, paperOrders, paperTrades, paperPositions, realizedPnL, resetPaperAccount } = useTradingStore();

  const loadTrades = useCallback(() => {
    setTradesLoading(true);
    setTradesError(null);
    fetchTradeBook()
      .then((raw) => setRealTrades(normalizeTrades(raw)))
      .catch((e) => setTradesError(e instanceof Error ? e.message : "Failed to load trades"))
      .finally(() => setTradesLoading(false));
  }, []);

  function handleTabChange(t: Tab) {
    setTab(t);
    if (t === "trades" && tradingMode === "REAL" && realTrades === null) loadTrades();
  }

  const activeOrders = tradingMode === "PAPER" ? paperOrders : orders;
  const activeTrades = tradingMode === "PAPER" ? paperTrades : realTrades;

  const openCount = activeOrders.filter((o) => o.status === "OPEN" || o.status === "TRIGGER PENDING").length;

  const paperUnrealized = paperPositions.reduce((sum, p) => sum + (p.pnl ?? 0), 0);
  const paperTotalPnL = realizedPnL + paperUnrealized;

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-kite-text flex items-center gap-2">
            Orders
            {tradingMode === "PAPER" ? (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 border border-purple-200 uppercase tracking-wide">
                🟣 Paper Mode
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 uppercase tracking-wide">
                🟢 Real Mode
              </span>
            )}
            {openCount > 0 && (
              <span className="rounded-full bg-kite-blue/10 px-2 py-0.5 text-[11px] font-semibold text-kite-blue border border-kite-blue/20">
                {openCount} open
              </span>
            )}
          </h1>
          <p className="text-[12px] text-kite-text-faint mt-0.5">
            {activeOrders.length} total {tradingMode === "PAPER" ? "paper orders" : "orders today"}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {tradingMode === "PAPER" && (
            <>
              {/* Day Total P&L Badge */}
              <div className="rounded-lg border border-kite-border bg-white px-3.5 py-1.5 text-right shadow-2xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-kite-text-faint">Day Total P&amp;L</p>
                <p className={`tabular-nums text-[14px] font-bold ${paperTotalPnL >= 0 ? "text-kite-green" : "text-kite-red"}`}>
                  {formatSigned(paperTotalPnL)}
                </p>
              </div>

              <button
                onClick={() => {
                  if (confirm("Reset paper account (clear all paper orders, trades, and reset balance to initial capital)?")) {
                    resetPaperAccount();
                  }
                }}
                className="rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-[12px] font-semibold text-purple-700 hover:bg-purple-100 transition-colors"
              >
                Reset Account
              </button>
            </>
          )}

          {tradingMode === "REAL" && (
            <button
              onClick={onReload}
              className="flex items-center gap-1.5 rounded-lg border border-kite-border bg-white px-3 py-1.5 text-[12px] font-medium text-kite-text-muted hover:bg-kite-surface-muted transition-colors"
            >
              <RefreshCw size={12} /> Refresh
            </button>
          )}
        </div>
      </div>

      <div className="mb-3 flex gap-1 rounded-lg bg-white border border-kite-border p-1 w-fit">
        {(["orders", "trades"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => handleTabChange(t)}
            className={`rounded-md px-4 py-1.5 text-[12px] font-semibold transition-all ${
              tab === t
                ? "bg-kite-blue text-white shadow-sm"
                : "text-kite-text-muted hover:text-kite-text hover:bg-kite-surface-muted"
            }`}
          >
            {t === "orders" ? "Order Book" : "Trade Book"}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {tab === "orders" && (
          activeOrders.length === 0 ? (
            <EmptyState message={tradingMode === "PAPER" ? "No paper orders placed yet." : "You haven't placed any orders today."} />
          ) : (
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-kite-border bg-kite-surface-muted/60 text-left text-kite-text-faint">
                  <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Time</th>
                  <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Instrument</th>
                  <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Side</th>
                  <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Product</th>
                  <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Qty (F/T)</th>
                  <th className="px-4 py-2.5 text-right text-[10.5px] font-semibold uppercase tracking-wide">Price</th>
                  <th className="px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-wide">Status</th>
                </tr>
              </thead>
              <tbody>
                {activeOrders.map((order) => (
                  <OrderRow key={order.id} order={order} onCancelled={onReload} />
                ))}
              </tbody>
            </table>
          )
        )}

        {tab === "trades" && (
          tradingMode === "PAPER" ? (
            <TradesTable trades={activeTrades || []} />
          ) : tradesLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-kite-text-faint text-[13px]">
              <RefreshCw size={14} className="animate-spin" /> Loading trades…
            </div>
          ) : tradesError ? (
            <div className="flex flex-col items-center gap-3 py-12">
              <AlertCircle size={20} className="text-kite-red" />
              <p className="text-[13px] text-kite-red">{tradesError}</p>
              <button onClick={loadTrades} className="text-[12px] font-medium text-kite-blue hover:underline">Retry</button>
            </div>
          ) : activeTrades !== null ? (
            <TradesTable trades={activeTrades} />
          ) : null
        )}
      </div>
    </div>
  );
}
