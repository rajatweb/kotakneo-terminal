"use client";

import { AlertCircle, CheckCircle2, Minus, Plus, ShieldCheck, Zap, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { isIndexToken, useWatchlist, watchKey, type WatchItem } from "@/components/providers/WatchlistProvider";
import { formatPrice } from "@/lib/format";
import { fetchInstrument, fetchMargin, placeOrder } from "@/lib/kotakApi";
import type { CheckMarginParams } from "@/lib/kotakNeo/types";
import { normalizeMargin, type NormalizedMargin } from "@/lib/kotakNeo/normalize";
import type { OrderSide } from "@/lib/types";
import { useTradingStore } from "@/lib/store/useTradingStore";

const MARGIN_DEBOUNCE_MS = 300;

type ProductType = "MIS" | "CNC" | "NRML";
type OrderKind = "MARKET" | "LIMIT" | "SL" | "SL-M";

const PRODUCTS: { id: ProductType; label: string; desc: string }[] = [
  { id: "MIS", label: "Intraday (MIS)", desc: "Square-off before 3:15 PM" },
  { id: "CNC", label: "Longterm (CNC)", desc: "100% Cash Delivery" },
  { id: "NRML", label: "Overnight (NRML)", desc: "F&O Overnight Position" },
];

const ORDER_KINDS: { id: OrderKind; label: string }[] = [
  { id: "MARKET", label: "Market" },
  { id: "LIMIT", label: "Limit" },
  { id: "SL", label: "SL" },
  { id: "SL-M", label: "SL-M" },
];

const ORDER_KIND_CODE: Record<OrderKind, string> = { MARKET: "MKT", LIMIT: "L", SL: "SL", "SL-M": "SL-M" };

export default function OrderPanel({
  item,
  ltp,
  side: initialSide,
  initialKind,
  initialQty,
  initialProduct,
  onClose,
}: {
  item: WatchItem;
  ltp?: number;
  side: OrderSide;
  initialKind?: OrderKind;
  initialQty?: number;
  initialProduct?: ProductType;
  onClose: () => void;
}) {
  const { updateInstrument } = useWatchlist();

  const [currentSide, setCurrentSide] = useState<OrderSide>(initialSide);
  const isBuy = currentSide === "BUY";

  const [resolvedLotSize, setResolvedLotSize] = useState<number | null>(null);
  const cachedLotSize = item.lotSize > 0 ? item.lotSize : 1;
  const lotSize = resolvedLotSize ?? cachedLotSize;
  const [qty, setQty] = useState(initialQty ?? lotSize);

  useEffect(() => {
    if (isIndexToken(item.token)) return;
    let cancelled = false;
    fetchInstrument(item.exchangeSegment, item.token)
      .then((instrument) => {
        if (cancelled) return;
        const realLotSize = instrument.lotSize > 0 ? instrument.lotSize : 1;
        setResolvedLotSize(realLotSize);
        if (!initialQty) setQty(realLotSize);
        if (realLotSize !== item.lotSize) updateInstrument(watchKey(item), { lotSize: realLotSize });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item.exchangeSegment, item.token, item.lotSize, updateInstrument, item, initialQty]);

  const [product, setProduct] = useState<ProductType>(initialProduct ?? "MIS");
  const [kind, setKind] = useState<OrderKind>(initialKind ?? "MARKET");
  const [price, setPrice] = useState(ltp ?? 0);
  const [triggerPrice, setTriggerPrice] = useState(ltp ?? 0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [margin, setMargin] = useState<NormalizedMargin | null>(null);
  const [marginLoading, setMarginLoading] = useState(false);
  const [marginError, setMarginError] = useState<string | null>(null);

  const { tradingMode, paperPositions, paperBalance, placePaperOrder, getPaperMargin } = useTradingStore();

  const needsPrice = kind === "LIMIT" || kind === "SL";
  const needsTrigger = kind === "SL" || kind === "SL-M";

  // Check if this order is exiting / placing SL for an existing open position
  const existingPosition = paperPositions.find(
    (p) =>
      p.exchangeSegment === item.exchangeSegment &&
      (p.token === item.token || p.tradingSymbol === item.tradingSymbol) &&
      p.product === product
  );

  const isExitOrSL =
    Boolean(initialKind && initialKind.startsWith("SL")) ||
    Boolean(
      existingPosition &&
        ((existingPosition.netQty > 0 && !isBuy && qty <= existingPosition.netQty) ||
          (existingPosition.netQty < 0 && isBuy && qty <= Math.abs(existingPosition.netQty)))
    );

  // Handle Keyboard Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Live margin calculation
  useEffect(() => {
    if (placedOrderId) return;
    let cancelled = false;

    // If order is an Exit or Stop-Loss for an open position, zero additional margin is required!
    if (isExitOrSL) {
      setMarginLoading(false);
      setMarginError(null);
      setMargin({
        orderMargin: 0,
        requiredMargin: 0,
        marginUsed: 0,
        totalMarginUsed: 0,
        availableMargin: paperBalance,
        afterOrderMargin: paperBalance,
        availableCash: paperBalance,
        insufficientFunds: 0,
        isValid: true,
      });
      return;
    }

    const timeout = setTimeout(async () => {
      setMarginLoading(true);
      setMarginError(null);
      try {
        const checkPrice = needsPrice && price > 0 ? String(price) : String(ltp || price || 0);
        const params: CheckMarginParams = {
          exchangeSegment: item.exchangeSegment,
          price: checkPrice,
          orderType: ORDER_KIND_CODE[kind] as CheckMarginParams["orderType"],
          product,
          quantity: String(qty),
          instrumentToken: item.token,
          transactionType: isBuy ? "B" : "S",
        };
        const raw = await fetchMargin(params);
        if (cancelled) return;
        setMargin(normalizeMargin(raw));
      } catch (err) {
        if (cancelled) return;
        if (tradingMode === "PAPER") {
          setMargin(
            getPaperMargin(
              needsPrice ? price : (ltp ?? 0),
              qty,
              ltp,
              isBuy,
              item.exchangeSegment,
              lotSize,
              product,
              item.token,
              item.tradingSymbol
            )
          );
          setMarginError(null);
        } else {
          setMargin(null);
          setMarginError(err instanceof Error ? err.message : "Failed to check margin");
        }
      } finally {
        if (!cancelled) setMarginLoading(false);
      }
    }, MARGIN_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    item.exchangeSegment,
    item.token,
    item.tradingSymbol,
    needsPrice,
    price,
    kind,
    product,
    qty,
    isBuy,
    placedOrderId,
    tradingMode,
    ltp,
    getPaperMargin,
    lotSize,
    isExitOrSL,
    paperBalance,
  ]);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      if (tradingMode === "PAPER") {
        const result = placePaperOrder({
          exchangeSegment: item.exchangeSegment,
          product,
          price: needsPrice ? String(price) : "0",
          orderType: ORDER_KIND_CODE[kind],
          quantity: String(qty),
          validity: "DAY",
          tradingSymbol: item.tradingSymbol,
          transactionType: isBuy ? "B" : "S",
          triggerPrice: needsTrigger ? String(triggerPrice) : "0",
          token: item.token,
          currentLtp: ltp,
        });
        setPlacedOrderId(result.nOrdNo);
        return;
      }

      const result = (await placeOrder({
        exchangeSegment: item.exchangeSegment,
        product,
        price: needsPrice ? String(price) : "0",
        orderType: ORDER_KIND_CODE[kind],
        quantity: String(qty),
        validity: "DAY",
        tradingSymbol: item.tradingSymbol,
        transactionType: isBuy ? "B" : "S",
        triggerPrice: needsTrigger ? String(triggerPrice) : "0",
      })) as { nOrdNo?: string; stat?: string };

      if (result.stat && result.stat !== "Ok") {
        throw new Error("Order was not accepted by the exchange");
      }
      setPlacedOrderId(result.nOrdNo ?? "placed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place order");
    } finally {
      setSubmitting(false);
    }
  }

  function adjustQty(multiplier: number) {
    setQty(Math.max(lotSize, multiplier * lotSize));
  }

  function stepPrice(amount: number) {
    setPrice((prev) => Math.max(0.05, Math.round((prev + amount) * 100) / 100));
  }

  function stepTriggerPrice(amount: number) {
    setTriggerPrice((prev) => Math.max(0.05, Math.round((prev + amount) * 100) / 100));
  }

  const activeColor = isBuy ? "bg-kite-blue" : "bg-kite-orange";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl transition-all border border-kite-border/80">
        
        {/* Header with BUY/SELL Switcher */}
        <div className={`flex items-center justify-between px-5 py-4 ${activeColor} transition-colors shadow-sm`}>
          <div className="flex items-center gap-3">
            {/* BUY / SELL Switcher */}
            <div className="flex rounded-lg bg-black/25 p-0.5 backdrop-blur-md border border-white/10">
              <button
                onClick={() => setCurrentSide("BUY")}
                className={`rounded-md px-3 py-1 text-[12px] font-extrabold transition-all ${
                  isBuy ? "bg-white text-kite-blue shadow-md" : "text-white/80 hover:text-white"
                }`}
              >
                BUY
              </button>
              <button
                onClick={() => setCurrentSide("SELL")}
                className={`rounded-md px-3 py-1 text-[12px] font-extrabold transition-all ${
                  !isBuy ? "bg-white text-kite-orange shadow-md" : "text-white/80 hover:text-white"
                }`}
              >
                SELL
              </button>
            </div>

            <div className="text-white">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-extrabold tracking-tight">{item.displayName}</span>
                <span className="rounded bg-white/20 px-1.5 py-0.2 text-[9.5px] font-bold uppercase tracking-wider">
                  {item.exchangeSegment.split("_")[0].toUpperCase()}
                </span>
                {tradingMode === "PAPER" ? (
                  <span className="rounded bg-purple-900/70 text-purple-100 border border-purple-300/40 px-1.5 py-0.2 text-[9.5px] font-bold tracking-wide uppercase">
                    Paper
                  </span>
                ) : (
                  <span className="rounded bg-emerald-900/70 text-emerald-100 border border-emerald-300/40 px-1.5 py-0.2 text-[9.5px] font-bold tracking-wide uppercase">
                    Real
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-85 font-medium">{item.tradingSymbol}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/20 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Success Confirmation View */}
        {placedOrderId ? (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-kite-green/10 text-kite-green ring-4 ring-kite-green/5">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h3 className="text-[16px] font-bold text-kite-text">
                {tradingMode === "PAPER" ? "Paper Order Submitted!" : "Order Submitted!"}
              </h3>
              <p className="text-[12px] text-kite-text-muted mt-1">
                Order ID: <span className="font-mono font-bold text-kite-text">{placedOrderId}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button
                onClick={onClose}
                className="rounded-lg bg-kite-blue px-6 py-2 text-[13px] font-bold text-white shadow-md hover:bg-kite-blue-dark transition-all"
              >
                Close
              </button>
              <Link
                href="/orders"
                onClick={onClose}
                className="rounded-lg border border-kite-border bg-white px-5 py-2 text-[13px] font-bold text-kite-text hover:bg-kite-surface-muted transition-all"
              >
                View Orders
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            
            {/* Product Selector Cards */}
            <div className="space-y-1.5">
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-kite-text-faint">Product</label>
              <div className="grid grid-cols-3 gap-2">
                {PRODUCTS.map((p) => {
                  const active = product === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setProduct(p.id)}
                      className={`flex flex-col items-start p-2.5 rounded-xl border text-left transition-all ${
                        active
                          ? "border-kite-blue bg-kite-blue/5 ring-2 ring-kite-blue/15 shadow-xs"
                          : "border-kite-border bg-white hover:bg-kite-surface-muted/60"
                      }`}
                    >
                      <span className={`text-[12px] font-bold ${active ? "text-kite-blue" : "text-kite-text"}`}>
                        {p.label}
                      </span>
                      <span className="text-[9.5px] text-kite-text-faint mt-0.5 line-clamp-1">{p.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Order Kind Tabs */}
            <div className="space-y-1.5">
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-kite-text-faint">Order Type</label>
              <div className="flex gap-1 rounded-xl bg-kite-surface-muted/70 p-1 border border-kite-border/60">
                {ORDER_KINDS.map((k) => {
                  const active = kind === k.id;
                  return (
                    <button
                      key={k.id}
                      onClick={() => setKind(k.id)}
                      className={`flex-1 rounded-lg py-1.5 text-[12px] font-extrabold transition-all ${
                        active
                          ? `${activeColor} text-white shadow-xs`
                          : "text-kite-text-muted hover:text-kite-text hover:bg-white/60"
                      }`}
                    >
                      {k.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper & Lot Shortcuts */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-kite-text-faint">
                  Quantity {lotSize > 1 && <span className="text-kite-text-muted font-normal">(Lot Size: {lotSize})</span>}
                </label>
                {lotSize > 1 && (
                  <div className="flex gap-1">
                    {[1, 2, 5, 10].map((multiplier) => (
                      <button
                        key={multiplier}
                        onClick={() => adjustQty(multiplier)}
                        className="rounded border border-kite-border bg-white px-1.5 py-0.5 text-[10px] font-bold text-kite-text-muted hover:border-kite-blue hover:text-kite-blue transition-colors"
                      >
                        {multiplier}x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex h-10 w-full items-center overflow-hidden rounded-xl border border-kite-border bg-white focus-within:border-kite-blue focus-within:ring-2 focus-within:ring-kite-blue/15">
                <button
                  onClick={() => setQty((q) => Math.max(lotSize, q - lotSize))}
                  className="flex h-10 w-10 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted active:bg-kite-border/40"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  min={lotSize}
                  step={lotSize}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-transparent text-center text-[14px] font-bold text-kite-text outline-none tabular-nums"
                />
                <button
                  onClick={() => setQty((q) => q + lotSize)}
                  className="flex h-10 w-10 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted active:bg-kite-border/40"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Price Inputs Grid */}
            {(needsPrice || needsTrigger) && (
              <div className="grid grid-cols-2 gap-3">
                {needsPrice && (
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-kite-text-faint">
                      Limit Price (₹)
                    </label>
                    <div className="flex h-9 w-full items-center overflow-hidden rounded-lg border border-kite-border bg-white focus-within:border-kite-blue">
                      <button
                        onClick={() => stepPrice(-0.05)}
                        className="flex h-9 w-8 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                      >
                        <Minus size={12} />
                      </button>
                      <input
                        type="number"
                        step="0.05"
                        value={price}
                        onChange={(e) => setPrice(Number(e.target.value))}
                        className="w-full bg-transparent text-center text-[13px] font-bold text-kite-text outline-none tabular-nums"
                      />
                      <button
                        onClick={() => stepPrice(0.05)}
                        className="flex h-9 w-8 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                )}

                {needsTrigger && (
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-kite-text-faint">
                      Trigger Price (₹)
                    </label>
                    <div className="flex h-9 w-full items-center overflow-hidden rounded-lg border border-kite-border bg-white focus-within:border-kite-blue">
                      <button
                        onClick={() => stepTriggerPrice(-0.05)}
                        className="flex h-9 w-8 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                      >
                        <Minus size={12} />
                      </button>
                      <input
                        type="number"
                        step="0.05"
                        value={triggerPrice}
                        onChange={(e) => setTriggerPrice(Number(e.target.value))}
                        className="w-full bg-transparent text-center text-[13px] font-bold text-kite-text outline-none tabular-nums"
                      />
                      <button
                        onClick={() => stepTriggerPrice(0.05)}
                        className="flex h-9 w-8 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!needsPrice && !needsTrigger && (
              <div className="flex h-9 w-full items-center justify-center rounded-xl border border-kite-border/80 bg-kite-surface-muted/50 text-[12px] font-bold text-kite-text-faint">
                ⚡ Order executes at Market Price ({ltp ? formatPrice(ltp) : "LTP"})
              </div>
            )}

            {/* Margin & Charges Summary Card */}
            <div className="rounded-xl border border-kite-border/80 bg-kite-surface-muted/40 overflow-hidden text-[12px] shadow-2xs">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-kite-border/60 bg-white/70">
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-kite-text-faint flex items-center gap-1.5">
                  <ShieldCheck size={12} className="text-kite-blue" /> Margin &amp; Requirements
                </span>
                {marginLoading && (
                  <span className="text-[10px] font-bold text-kite-blue animate-pulse">Calculating…</span>
                )}
              </div>
              
              <div className="px-3.5 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-kite-text-muted font-medium">Order Value</span>
                  <span className="tabular-nums font-bold text-kite-text">
                    {formatPrice((needsPrice ? price : ltp ?? 0) * qty)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-kite-text-muted font-medium">Required Margin</span>
                    {!isBuy && item.exchangeSegment.includes("fo") && !isExitOrSL && (
                      <span className="block text-[9.5px] font-bold text-amber-700">
                        (SPAN &amp; Exposure Margin)
                      </span>
                    )}
                  </div>
                  <span className="tabular-nums font-extrabold text-kite-text">
                    {marginLoading ? "—" : margin ? formatPrice(margin.requiredMargin) : "—"}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-kite-border/60">
                  <span className="text-kite-text-muted font-medium">Available Funds</span>
                  <span className="tabular-nums font-bold text-kite-text">
                    {marginLoading ? "—" : margin ? formatPrice(margin.availableMargin) : "—"}
                  </span>
                </div>

                {/* Status Alert Banner */}
                {isExitOrSL ? (
                  <div className="mt-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5">
                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                    <span>Position Exit / Stop-Loss Order — No Additional Margin Required</span>
                  </div>
                ) : margin && !isIndexToken(item.token) ? (
                  <div className="pt-1">
                    {margin.isValid ? (
                      <div className="flex items-center gap-1.5 text-kite-green font-bold text-[11.5px]">
                        <CheckCircle2 size={13} /> Sufficient Margin Available
                      </div>
                    ) : margin.insufficientFunds > 0 ? (
                      <div className="flex items-center justify-between text-kite-red font-bold text-[11.5px] bg-red-50 p-2 rounded-lg border border-red-200">
                        <span className="flex items-center gap-1">
                          <AlertCircle size={13} /> Insufficient Funds
                        </span>
                        <span className="tabular-nums">Shortfall: {formatPrice(margin.insufficientFunds)}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {marginError && !isExitOrSL && (
                  <p className="text-kite-red text-[11px] font-semibold mt-1">Margin check: {marginError}</p>
                )}
              </div>
            </div>

            {error && <p className="text-[12.5px] font-bold text-kite-red bg-red-50 p-2 rounded-lg border border-red-200">{error}</p>}

            {/* Modal Actions */}
            <div className="pt-1">
              <button
                onClick={handleSubmit}
                disabled={submitting || isIndexToken(item.token) || (!isExitOrSL && margin !== null && !margin.isValid)}
                className={`w-full rounded-xl py-3 text-[14px] font-extrabold text-white shadow-lg transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed ${
                  isBuy
                    ? "bg-kite-blue hover:bg-kite-blue-dark shadow-kite-blue/25"
                    : "bg-kite-orange hover:bg-kite-orange-dark shadow-kite-orange/25"
                }`}
              >
                {submitting
                  ? "Submitting Order…"
                  : isExitOrSL
                  ? `SQUARE OFF / PLACE SL (${qty} QTY)`
                  : `${isBuy ? "BUY" : "SELL"} ${qty} QTY ${kind === "MARKET" ? "@ MARKET" : `@ ₹${price}`}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
