"use client";

import { AlertCircle, CheckCircle2, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { isIndexToken, useWatchlist, watchKey, type WatchItem } from "@/components/providers/WatchlistProvider";
import { formatPrice } from "@/lib/format";
import { fetchInstrument, fetchMargin, placeOrder } from "@/lib/kotakApi";
import type { CheckMarginParams } from "@/lib/kotakNeo/types";
import { normalizeMargin, type NormalizedMargin } from "@/lib/kotakNeo/normalize";
import type { OrderSide } from "@/lib/types";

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

function getDefaultSLPoints(displayName: string, tradingSymbol: string): number {
  const text = (displayName + " " + tradingSymbol).toUpperCase();
  if (text.includes("BANKNIFTY") || text.includes("BANK NIFTY") || text.includes("BANKEX")) {
    return 60; // 60 points for Bank Nifty F&O
  }
  if (text.includes("NIFTY") || text.includes("FINNIFTY") || text.includes("MIDCPNIFTY")) {
    return 30; // 30 points for Nifty F&O
  }
  if (text.includes("SENSEX")) {
    return 100; // 100 points for Sensex F&O
  }
  return 10; // Default points for stock equity
}

export default function OrderPanel({
  item,
  ltp,
  side: initialSide,
  onClose,
}: {
  item: WatchItem;
  ltp?: number;
  side: OrderSide;
  onClose: () => void;
}) {
  const { updateInstrument } = useWatchlist();

  const [currentSide, setCurrentSide] = useState<OrderSide>(initialSide);
  const isBuy = currentSide === "BUY";

  const [resolvedLotSize, setResolvedLotSize] = useState<number | null>(null);
  const cachedLotSize = item.lotSize > 0 ? item.lotSize : 1;
  const lotSize = resolvedLotSize ?? cachedLotSize;
  const [qty, setQty] = useState(lotSize);

  useEffect(() => {
    if (isIndexToken(item.token)) return;
    let cancelled = false;
    fetchInstrument(item.exchangeSegment, item.token)
      .then((instrument) => {
        if (cancelled) return;
        const realLotSize = instrument.lotSize > 0 ? instrument.lotSize : 1;
        setResolvedLotSize(realLotSize);
        setQty(realLotSize);
        if (realLotSize !== item.lotSize) updateInstrument(watchKey(item), { lotSize: realLotSize });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item.exchangeSegment, item.token, item.lotSize, updateInstrument, item]);

  const [product, setProduct] = useState<ProductType>("MIS");
  const [kind, setKind] = useState<OrderKind>("MARKET");
  const [price, setPrice] = useState(ltp ?? 0);
  const [triggerPrice, setTriggerPrice] = useState(ltp ?? 0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [margin, setMargin] = useState<NormalizedMargin | null>(null);
  const [marginLoading, setMarginLoading] = useState(false);
  const [marginError, setMarginError] = useState<string | null>(null);

  // Stop Loss (SL) Calculator State (default hidden; toggled via header button)
  const defaultSL = getDefaultSLPoints(item.displayName, item.tradingSymbol);
  const [slPoints, setSlPoints] = useState<number>(defaultSL);
  const [targetRR, setTargetRR] = useState<number>(2); // 1:2 Risk Reward default
  const [showSLCalc, setShowSLCalc] = useState<boolean>(false);

  // Update default SL points when instrument changes
  useEffect(() => {
    setSlPoints(getDefaultSLPoints(item.displayName, item.tradingSymbol));
  }, [item.displayName, item.tradingSymbol]);

  const needsPrice = kind === "LIMIT" || kind === "SL";
  const needsTrigger = kind === "SL" || kind === "SL-M";

  // SL Calculations
  const entryPrice = (needsPrice ? price : ltp) || 0;
  const calculatedTriggerPrice = isBuy
    ? Math.max(0.05, Math.round((entryPrice - slPoints) * 100) / 100)
    : Math.round((entryPrice + slPoints) * 100) / 100;

  const calculatedLimitPrice = isBuy
    ? Math.max(0.05, Math.round((calculatedTriggerPrice - 0.50) * 100) / 100)
    : Math.round((calculatedTriggerPrice + 0.50) * 100) / 100;

  const maxRiskAmount = Math.round(slPoints * qty * 100) / 100;
  const maxRewardAmount = Math.round(slPoints * targetRR * qty * 100) / 100;

  function applySLOrder(type: "SL" | "SL-M") {
    setKind(type);
    setTriggerPrice(calculatedTriggerPrice);
    if (type === "SL") {
      setPrice(calculatedLimitPrice);
    }
  }

  // Handle Keyboard Escape & Enter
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
    const timeout = setTimeout(async () => {
      setMarginLoading(true);
      setMarginError(null);
      try {
        const params: CheckMarginParams = {
          exchangeSegment: item.exchangeSegment,
          price: needsPrice ? String(price) : "0",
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
        setMargin(null);
        setMarginError(err instanceof Error ? err.message : "Failed to check margin");
      } finally {
        if (!cancelled) setMarginLoading(false);
      }
    }, MARGIN_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [item.exchangeSegment, item.token, needsPrice, price, kind, product, qty, isBuy, placedOrderId]);

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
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

  const activeColor = isBuy ? "bg-kite-blue" : "bg-kite-orange";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 backdrop-blur-xs">
      <div
        className={`w-full overflow-hidden rounded-xl bg-white shadow-2xl transition-all border border-kite-border ${
          showSLCalc ? "max-w-4xl" : "max-w-md"
        }`}
      >
        {/* Header with Side Switcher & SL Calc Toggle */}
        <div className={`flex items-center justify-between px-5 py-3.5 ${activeColor} transition-colors`}>
          <div className="flex items-center gap-3">
            {/* BUY / SELL Switcher */}
            <div className="flex rounded-md bg-black/20 p-0.5 backdrop-blur-xs">
              <button
                onClick={() => setCurrentSide("BUY")}
                className={`rounded px-3 py-1 text-[12px] font-bold transition-all ${
                  isBuy ? "bg-white text-kite-blue shadow-xs" : "text-white/80 hover:text-white"
                }`}
              >
                BUY
              </button>
              <button
                onClick={() => setCurrentSide("SELL")}
                className={`rounded px-3 py-1 text-[12px] font-bold transition-all ${
                  !isBuy ? "bg-white text-kite-orange shadow-xs" : "text-white/80 hover:text-white"
                }`}
              >
                SELL
              </button>
            </div>

            <div className="text-white">
              <div className="flex items-center gap-1.5">
                <span className="text-[15px] font-bold tracking-tight">{item.displayName}</span>
                <span className="rounded bg-white/20 px-1.5 py-0.2 text-[10px] font-semibold uppercase">
                  {item.exchangeSegment.split("_")[0].toUpperCase()}
                </span>
              </div>
              <p className="text-[11px] opacity-80">{item.tradingSymbol}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* SL Calculator Toggle Header Button */}
            <button
              onClick={() => setShowSLCalc((v) => !v)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-bold transition-colors ${
                showSLCalc
                  ? "bg-white text-kite-blue shadow-xs"
                  : "bg-black/20 text-white/90 hover:bg-black/30 hover:text-white"
              }`}
              title="Toggle SL Calculator"
            >
              <span>{showSLCalc ? "Hide SL Calc" : "SL Calculator"}</span>
            </button>

            <button
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-full text-white/80 hover:bg-white/20 hover:text-white transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Success Confirmation View */}
        {placedOrderId ? (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-kite-green/10 text-kite-green">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h3 className="text-[17px] font-bold text-kite-text">Order Placed Successfully</h3>
              <p className="text-[13px] text-kite-text-muted mt-1">
                {isBuy ? "BUY" : "SELL"} {qty} {item.displayName} @ {kind === "MARKET" ? "MARKET" : formatPrice(price)}
              </p>
              <p className="text-[11.5px] text-kite-text-faint mt-1">
                Order Reference No: <span className="font-mono font-medium text-kite-text">{placedOrderId}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <Link
                href="/orders"
                onClick={onClose}
                className="rounded-lg bg-kite-blue px-5 py-2 text-[13px] font-semibold text-white hover:bg-kite-blue-dark transition-colors"
              >
                View Orders
              </Link>
              <button
                onClick={onClose}
                className="rounded-lg border border-kite-border px-5 py-2 text-[13px] font-medium text-kite-text hover:bg-kite-surface-muted transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          /* Main Order View */
          <div
            className={`grid grid-cols-1 ${
              showSLCalc
                ? "md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-kite-border"
                : ""
            } max-h-[85vh] overflow-y-auto scrollbar-thin`}
          >
            {/* Left Column: Order Placement Form */}
            <div className={`${showSLCalc ? "md:col-span-7" : "w-full"} p-5 space-y-4`}>
              {/* LTP Bar */}
              <div className="flex items-center justify-between rounded-lg bg-kite-surface-muted/70 px-3.5 py-2 text-[12px]">
                <span className="font-medium text-kite-text-muted">Last Traded Price (LTP)</span>
                <span className="tabular-nums font-bold text-kite-text text-[13.5px]">
                  {ltp !== undefined ? formatPrice(ltp) : "—"}
                </span>
              </div>

              {/* Product Type Tabs */}
              <Field label="Product Type">
                <div className="grid grid-cols-3 gap-2">
                  {PRODUCTS.map((p) => {
                    const isSelected = product === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => setProduct(p.id)}
                        className={`flex flex-col items-center justify-center rounded-lg border p-2 text-center transition-all ${
                          isSelected
                            ? isBuy
                              ? "border-kite-blue bg-kite-blue/10 text-kite-blue font-semibold shadow-xs"
                              : "border-kite-orange bg-kite-orange/10 text-kite-orange font-semibold shadow-xs"
                            : "border-kite-border bg-white text-kite-text-muted hover:bg-kite-surface-muted"
                        }`}
                      >
                        <span className="text-[12px]">{p.label}</span>
                        <span className="text-[9.5px] opacity-75">{p.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>

              {/* Order Kind Tabs */}
              <Field label="Order Type">
                <div className="grid grid-cols-4 gap-2">
                  {ORDER_KINDS.map((k) => {
                    const isSelected = kind === k.id;
                    return (
                      <button
                        key={k.id}
                        onClick={() => setKind(k.id)}
                        className={`rounded-lg border py-1.5 text-[12px] font-semibold transition-all ${
                          isSelected
                            ? "border-kite-blue bg-kite-blue text-white shadow-xs"
                            : "border-kite-border bg-white text-kite-text-muted hover:bg-kite-surface-muted"
                        }`}
                      >
                        {k.label}
                      </button>
                    );
                  })}
                </div>
              </Field>

              {/* Quantity and Price Row */}
              <div className="grid grid-cols-2 gap-3">
                {/* Qty Input with Stepper */}
                <Field label={lotSize > 1 ? `Quantity (Lot Size: ${lotSize})` : "Quantity"}>
                  <div className="flex items-center overflow-hidden rounded-lg border border-kite-border bg-white focus-within:border-kite-blue focus-within:ring-2 focus-within:ring-kite-blue/15">
                    <button
                      onClick={() => adjustQty(Math.max(1, qty / lotSize - 1))}
                      className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      min={lotSize}
                      step={lotSize}
                      value={qty}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const lots = Math.max(1, Math.round(val / lotSize));
                        setQty(lots * lotSize);
                      }}
                      className="w-full text-center text-[13.5px] font-bold text-kite-text outline-none tabular-nums"
                    />
                    <button
                      onClick={() => adjustQty(qty / lotSize + 1)}
                      className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  {/* Lot Presets */}
                  <div className="mt-1.5 flex gap-1">
                    {[1, 2, 5, 10].map((m) => (
                      <button
                        key={m}
                        onClick={() => adjustQty(m)}
                        className={`flex-1 rounded bg-kite-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-kite-text-muted hover:bg-kite-blue/10 hover:text-kite-blue transition-colors ${
                          qty === m * lotSize ? "font-bold text-kite-blue bg-kite-blue/10 border border-kite-blue/30" : ""
                        }`}
                      >
                        {m} {m === 1 ? "Lot" : "Lots"}
                      </button>
                    ))}
                  </div>
                </Field>

                {/* Price Input */}
                {needsPrice ? (
                  <Field label="Limit Price">
                    <div className="flex items-center overflow-hidden rounded-lg border border-kite-border bg-white focus-within:border-kite-blue focus-within:ring-2 focus-within:ring-kite-blue/15">
                      <button
                        onClick={() => stepPrice(-0.05)}
                        className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        step="0.05"
                        value={price}
                        onChange={(e) => setPrice(Number(e.target.value))}
                        className="w-full text-center text-[13.5px] font-bold text-kite-text outline-none tabular-nums"
                      />
                      <button
                        onClick={() => stepPrice(0.05)}
                        className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </Field>
                ) : (
                  <Field label="Price">
                    <div className="flex h-9 w-full items-center justify-center rounded-lg border border-kite-border bg-kite-surface-muted/50 text-[12.5px] font-medium text-kite-text-faint">
                      Market Price
                    </div>
                  </Field>
                )}
              </div>

              {/* Trigger Price if needed */}
              {needsTrigger && (
                <Field label="Trigger Price">
                  <input
                    type="number"
                    step="0.05"
                    value={triggerPrice}
                    onChange={(e) => setTriggerPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-kite-border px-3 py-2 text-[13px] font-semibold outline-none focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
                  />
                </Field>
              )}

              {/* Live Margin Card */}
              <div className="rounded-xl border border-kite-border bg-kite-surface-muted/50 p-3.5 text-[12px] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-kite-text-muted">Order Value</span>
                  <span className="tabular-nums font-semibold text-kite-text">
                    {formatPrice((needsPrice ? price : ltp ?? 0) * qty)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-kite-text-muted">Required Margin</span>
                  <span className="tabular-nums font-bold text-kite-text">
                    {marginLoading ? "Checking…" : margin ? formatPrice(margin.requiredMargin) : "—"}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-kite-text-muted">Available Funds</span>
                  <span className="tabular-nums font-semibold text-kite-text">
                    {marginLoading ? "Checking…" : margin ? formatPrice(margin.availableMargin) : "—"}
                  </span>
                </div>

                {/* Status Alert Banner */}
                {margin && (
                  <div className="pt-2 border-t border-kite-border/60">
                    {margin.isValid ? (
                      <div className="flex items-center gap-1.5 text-kite-green font-semibold text-[11.5px]">
                        <CheckCircle2 size={13} /> Sufficient Margin Available
                      </div>
                    ) : margin.insufficientFunds > 0 ? (
                      <div className="flex items-center justify-between text-kite-red font-semibold text-[11.5px]">
                        <span className="flex items-center gap-1">
                          <AlertCircle size={13} /> Insufficient Funds
                        </span>
                        <span className="tabular-nums">Shortfall: {formatPrice(margin.insufficientFunds)}</span>
                      </div>
                    ) : null}
                  </div>
                )}
                {marginError && <p className="text-kite-red text-[11px]">Margin check error: {marginError}</p>}
              </div>

              {error && <p className="text-[12.5px] font-semibold text-kite-red">{error}</p>}

              {/* Modal Actions */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className={`flex-1 rounded-lg py-3 text-[14px] font-bold text-white shadow-md transition-all disabled:opacity-60 active:scale-[0.99] ${
                    isBuy
                      ? "bg-kite-blue hover:bg-kite-blue-dark shadow-kite-blue/20"
                      : "bg-kite-orange hover:bg-kite-orange-dark shadow-kite-orange/20"
                  }`}
                >
                  {submitting ? "Placing Order…" : `${isBuy ? "BUY" : "SELL"} ${qty} ${item.displayName}`}
                </button>
                <button
                  onClick={onClose}
                  className="rounded-lg border border-kite-border px-5 py-3 text-[13.5px] font-semibold text-kite-text-muted hover:bg-kite-surface-muted transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* Right Column: Stop Loss (SL) & Risk Calculator Panel (Only rendered when showSLCalc is true) */}
            {showSLCalc && (
              <div className="md:col-span-5 bg-kite-surface-muted/30 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-kite-border pb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-kite-blue text-white px-1.5 py-0.5 text-[10px] font-bold tracking-wider">
                      SL CALCULATOR
                    </span>
                    <h4 className="text-[13px] font-bold text-kite-text">Risk &amp; Reward</h4>
                  </div>
                  <span className="text-[10.5px] font-semibold text-kite-blue bg-kite-blue/10 px-2 py-0.5 rounded">
                    Default {defaultSL} pts
                  </span>
                </div>

                {/* SL Points Stepper & Presets */}
                <Field label="Stop Loss Points (pts)">
                  <div className="flex items-center overflow-hidden rounded-lg border border-kite-border bg-white focus-within:border-kite-blue focus-within:ring-2 focus-within:ring-kite-blue/15">
                    <button
                      onClick={() => setSlPoints((p) => Math.max(1, p - 5))}
                      className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={slPoints}
                      onChange={(e) => setSlPoints(Math.max(1, Number(e.target.value)))}
                      className="w-full text-center text-[14px] font-bold text-kite-text outline-none tabular-nums"
                    />
                    <button
                      onClick={() => setSlPoints((p) => p + 5)}
                      className="flex h-9 w-9 items-center justify-center text-kite-text-muted hover:bg-kite-surface-muted"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  {/* Points Presets */}
                  <div className="mt-1.5 flex gap-1">
                    {[15, 30, 45, 60].map((pts) => (
                      <button
                        key={pts}
                        onClick={() => setSlPoints(pts)}
                        className={`flex-1 rounded py-1 text-[10px] font-bold transition-all ${
                          slPoints === pts
                            ? "bg-kite-blue text-white shadow-xs"
                            : "bg-white text-kite-text-muted border border-kite-border hover:bg-kite-surface-muted"
                        }`}
                      >
                        {pts} pts
                      </button>
                    ))}
                  </div>
                </Field>

                {/* Target Risk:Reward Selector */}
                <Field label="Target Risk:Reward Ratio">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 1.5, 2, 3].map((rr) => (
                      <button
                        key={rr}
                        onClick={() => setTargetRR(rr)}
                        className={`rounded-lg border py-1.5 text-[11.5px] font-bold transition-all ${
                          targetRR === rr
                            ? "border-kite-blue bg-kite-blue text-white shadow-xs"
                            : "border-kite-border bg-white text-kite-text-muted hover:bg-kite-surface-muted"
                        }`}
                      >
                        1:{rr}
                      </button>
                    ))}
                  </div>
                </Field>

                {/* Risk & Reward Breakdown Card */}
                <div className="rounded-xl border border-kite-border bg-white p-3.5 space-y-3 text-[12px] shadow-xs">
                  <div className="flex justify-between items-baseline pb-2 border-b border-kite-border/60">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-kite-text-faint">
                        SL Trigger Price
                      </p>
                      <p className="tabular-nums font-bold text-kite-red text-[16px]">
                        {formatPrice(calculatedTriggerPrice)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-kite-text-faint">
                        Limit Cushion
                      </p>
                      <p className="tabular-nums font-semibold text-kite-text text-[12.5px]">
                        {formatPrice(calculatedLimitPrice)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11.5px]">
                    <div className="flex justify-between items-center">
                      <span className="text-kite-text-muted">Max Est. Loss (Risk)</span>
                      <span className="tabular-nums font-bold text-kite-red">
                        -{formatPrice(maxRiskAmount)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-kite-text-muted">Max Est. Profit (1:{targetRR})</span>
                      <span className="tabular-nums font-bold text-kite-green">
                        +{formatPrice(maxRewardAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Risk Bar Progress Indicator */}
                  <div className="pt-2 border-t border-kite-border/60">
                    <div className="flex justify-between text-[10px] font-semibold text-kite-text-faint mb-1">
                      <span>Risk ({slPoints} pts)</span>
                      <span>Target ({slPoints * targetRR} pts)</span>
                    </div>
                    <div className="h-1.5 rounded-full flex overflow-hidden bg-kite-surface-muted border border-kite-border">
                      <div className="bg-kite-red transition-all" style={{ width: `${100 / (1 + targetRR)}%` }} />
                      <div className="bg-kite-green transition-all" style={{ width: `${(targetRR * 100) / (1 + targetRR)}%` }} />
                    </div>
                  </div>
                </div>

                {/* Action Buttons: Apply SL Order */}
                <div className="space-y-2 pt-1">
                  <button
                    onClick={() => applySLOrder("SL")}
                    className="w-full rounded-lg border border-kite-blue bg-white py-2.5 text-[12px] font-bold text-kite-blue hover:bg-kite-blue/10 transition-all shadow-xs"
                  >
                    Apply SL Limit Order (Trigger {formatPrice(calculatedTriggerPrice)})
                  </button>
                  <button
                    onClick={() => applySLOrder("SL-M")}
                    className="w-full rounded-lg border border-kite-blue bg-white py-2 text-[12px] font-bold text-kite-blue hover:bg-kite-blue/10 transition-all shadow-xs"
                  >
                    Apply SL-M Order (Market Trigger)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-kite-text-faint">
        {label}
      </span>
      {children}
    </label>
  );
}
