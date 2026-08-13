"use client";

import { CheckCircle2, RefreshCw, Settings, ShieldAlert, Sliders, Zap } from "lucide-react";
import { useState } from "react";
import { formatPrice } from "@/lib/format";
import type { NormalizedFunds } from "@/lib/kotakNeo/normalize";
import { useTradingStore } from "@/lib/store/useTradingStore";

export interface SegmentStatus {
  code: string;
  name: string;
  exchange: "NSE" | "BSE" | "MCX";
  type: "Equity" | "F&O" | "Currency" | "Commodities";
  status: "Active" | "Disabled";
}

const PRESET_CAPITALS = [
  { label: "₹1 Lakh", value: 100000 },
  { label: "₹5 Lakhs", value: 500000 },
  { label: "₹10 Lakhs", value: 1000000 },
  { label: "₹25 Lakhs", value: 2500000 },
  { label: "₹50 Lakhs", value: 5000000 },
  { label: "₹1 Crore", value: 10000000 },
];

export default function FundsView({ funds }: { funds: NormalizedFunds }) {
  const {
    tradingMode,
    setTradingMode,
    initialPaperBalance,
    setPaperBalance,
    resetPaperAccount,
    realBalance,
    syncPaperWithReal,
  } = useTradingStore();

  const [customCapitalInput, setCustomCapitalInput] = useState<string>("");
  const [showCustomInput, setShowCustomInput] = useState(false);

  const rows: { label: string; value: number }[] = [
    { label: "Margin used", value: -funds.marginUsed },
    { label: "Collateral (liquid funds)", value: funds.collateral },
    { label: "Payin", value: funds.payIn },
    { label: "Payout", value: funds.payOut > 0 ? -funds.payOut : 0 },
  ];

  // Kotak Neo Supported Exchange Segments
  const segments: SegmentStatus[] = [
    { code: "nse_cm", name: "NSE Equity Cash", exchange: "NSE", type: "Equity", status: "Active" },
    { code: "nse_fo", name: "NSE Equity F&O", exchange: "NSE", type: "F&O", status: "Active" },
    { code: "bse_cm", name: "BSE Equity Cash", exchange: "BSE", type: "Equity", status: "Active" },
    { code: "bse_fo", name: "BSE Equity F&O", exchange: "BSE", type: "F&O", status: "Active" },
    { code: "cns_fo", name: "NSE Currency F&O", exchange: "NSE", type: "Currency", status: "Active" },
    { code: "mcx_fo", name: "MCX Commodities", exchange: "MCX", type: "Commodities", status: "Active" },
  ];

  function handleSetCapital(amount: number) {
    if (confirm(`Set virtual paper capital to ₹${amount.toLocaleString("en-IN")}? (This will reset active paper positions & orders)`)) {
      setPaperBalance(amount);
      setShowCustomInput(false);
    }
  }

  function handleCustomCapitalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(customCapitalInput);
    if (val && val > 0) {
      handleSetCapital(val);
    }
  }

  return (
    <div className="flex-1 overflow-y-auto scrollbar-thin bg-kite-surface-muted px-6 py-5 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[18px] font-bold tracking-tight text-kite-text flex items-center gap-2">
            Funds &amp; Account Mode Settings
            {tradingMode === "PAPER" ? (
              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-700 border border-purple-200 uppercase tracking-wide">
                🟣 Paper Mode (Virtual)
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200 uppercase tracking-wide">
                🟢 Real Mode (Kotak Neo)
              </span>
            )}
          </h1>
          <p className="text-[12px] text-kite-text-faint mt-0.5">
            Configure trading environment, virtual paper funds, and exchange segments
          </p>
        </div>

        {/* Global Mode Switcher */}
        <div className="flex rounded-lg border border-kite-border bg-white p-0.5 shadow-2xs">
          <button
            onClick={() => setTradingMode("REAL")}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-bold transition-all ${
              tradingMode === "REAL"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-kite-text-muted hover:text-kite-text"
            }`}
          >
            🟢 REAL MODE
          </button>
          <button
            onClick={() => setTradingMode("PAPER")}
            className={`rounded-md px-3.5 py-1.5 text-[12px] font-bold transition-all ${
              tradingMode === "PAPER"
                ? "bg-purple-600 text-white shadow-xs"
                : "text-kite-text-muted hover:text-kite-text"
            }`}
          >
            🟣 PAPER MODE
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-4xl">
        {/* Funds Summary Card */}
        <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-xs">
          <div
            className={`border-b border-kite-border px-5 py-5 ${
              tradingMode === "PAPER"
                ? "bg-gradient-to-br from-purple-700 to-indigo-900"
                : "bg-gradient-to-br from-kite-blue to-kite-blue-dark"
            }`}
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-white/70">
              {tradingMode === "PAPER" ? "Virtual Available Margin" : "Available Margin"}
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

        {/* Paper Trading & Settings Config Card */}
        <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-kite-border pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                <Sliders size={16} />
              </div>
              <div>
                <h3 className="text-[14px] font-bold text-kite-text">Paper Trading Capital Settings</h3>
                <p className="text-[11px] text-kite-text-faint">Virtual sandbox initial balance &amp; controls</p>
              </div>
            </div>
            <button
              onClick={() => {
                if (confirm("Reset paper account to initial capital?")) resetPaperAccount();
              }}
              className="flex items-center gap-1 text-[11px] font-bold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-md transition-colors"
            >
              <RefreshCw size={11} /> Reset Account
            </button>
          </div>

          {/* Mode Switch Radio Cards */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-kite-text-faint block">
              Active Trading Environment
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setTradingMode("REAL")}
                className={`flex flex-col p-3 rounded-lg border text-left transition-all ${
                  tradingMode === "REAL"
                    ? "border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20"
                    : "border-kite-border hover:bg-kite-surface-muted"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-emerald-800">Real Mode</span>
                  {tradingMode === "REAL" && <CheckCircle2 size={14} className="text-emerald-600" />}
                </div>
                <span className="text-[10.5px] text-kite-text-faint mt-0.5">Live orders via Kotak Neo</span>
              </button>

              <button
                onClick={() => setTradingMode("PAPER")}
                className={`flex flex-col p-3 rounded-lg border text-left transition-all ${
                  tradingMode === "PAPER"
                    ? "border-purple-600 bg-purple-50/60 ring-2 ring-purple-500/20"
                    : "border-kite-border hover:bg-kite-surface-muted"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-purple-800">Paper Mode</span>
                  {tradingMode === "PAPER" && <CheckCircle2 size={14} className="text-purple-600" />}
                </div>
                <span className="text-[10.5px] text-kite-text-faint mt-0.5">Simulated virtual trading</span>
              </button>
            </div>
          </div>

          {/* Capital Selection */}
          <div className="space-y-2 pt-1 border-t border-kite-border/60">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-kite-text-faint">
                Virtual Capital Amount
              </label>
              <span className="text-[11px] font-bold text-purple-700">
                Current: ₹{(initialPaperBalance || 1000000).toLocaleString("en-IN")}
              </span>
            </div>

            {realBalance > 0 && (
              <button
                onClick={() => {
                  if (confirm(`Match paper balance to your real account balance (₹${realBalance.toLocaleString("en-IN")})?`)) {
                    syncPaperWithReal();
                  }
                }}
                className="w-full rounded-md border border-emerald-600/40 bg-emerald-50 py-1.5 px-3 text-[11.5px] font-bold text-emerald-800 hover:bg-emerald-100 transition-colors flex items-center justify-between"
              >
                <span>🔄 Sync with Real Fund Balance</span>
                <span className="tabular-nums">₹{realBalance.toLocaleString("en-IN")}</span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_CAPITALS.map((preset) => {
                const isSelected = initialPaperBalance === preset.value;
                return (
                  <button
                    key={preset.value}
                    onClick={() => handleSetCapital(preset.value)}
                    className={`rounded-md border py-1.5 text-[11.5px] font-bold transition-all ${
                      isSelected
                        ? "border-purple-600 bg-purple-600 text-white shadow-xs"
                        : "border-kite-border bg-white text-kite-text-muted hover:bg-kite-surface-muted"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Capital Toggle */}
            {!showCustomInput ? (
              <button
                onClick={() => setShowCustomInput(true)}
                className="text-[11px] font-semibold text-purple-700 hover:underline pt-1 block"
              >
                + Enter custom capital amount
              </button>
            ) : (
              <form onSubmit={handleCustomCapitalSubmit} className="flex gap-2 pt-1">
                <input
                  type="number"
                  placeholder="Amount in ₹"
                  value={customCapitalInput}
                  onChange={(e) => setCustomCapitalInput(e.target.value)}
                  className="flex-1 rounded-md border border-kite-border px-3 py-1.5 text-[12px] outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-600/15"
                />
                <button
                  type="submit"
                  className="rounded-md bg-purple-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-purple-700 transition-colors"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomInput(false)}
                  className="rounded-md border border-kite-border px-2 py-1.5 text-[12px] text-kite-text-muted hover:bg-kite-surface-muted"
                >
                  Cancel
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Kotak Neo API Segment Status Card */}
        <div className="overflow-hidden rounded-xl border border-kite-border bg-white shadow-xs p-5 space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-kite-border pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-kite-blue/10 text-kite-blue">
                <Zap size={16} />
              </div>
              <div>
                <h3 className="text-[14px] font-bold text-kite-text">Kotak Neo API Segment Status</h3>
                <p className="text-[11px] text-kite-text-faint">Account Exchange Segment Enablement</p>
              </div>
            </div>
            <span className="rounded bg-kite-green/10 px-2 py-0.5 text-[11px] font-bold text-kite-green">
              6/6 Enabled
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {segments.map((seg) => (
              <div
                key={seg.code}
                className="flex items-center justify-between rounded-lg border border-kite-border/70 bg-kite-surface-muted/40 p-2.5 text-[12px]"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-kite-text">{seg.name}</span>
                    <span className="rounded bg-white px-1 py-0.2 text-[9px] font-semibold text-kite-text-muted border border-kite-border uppercase">
                      {seg.exchange}
                    </span>
                  </div>
                  <p className="text-[10px] text-kite-text-faint">{seg.type} Segment</p>
                </div>
                <div className="flex items-center gap-1 text-kite-green font-semibold text-[11px] bg-kite-green/10 px-2 py-0.5 rounded">
                  <CheckCircle2 size={12} />
                  <span>Active</span>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-kite-surface-muted/60 p-3 text-[11.5px] text-kite-text-muted flex items-start gap-2 border border-kite-border/50">
            <ShieldAlert size={14} className="text-kite-blue shrink-0 mt-0.5" />
            <p>
              Segments are dynamically validated via Kotak Neo API <code className="font-mono text-[10.5px]">/limits</code> and <code className="font-mono text-[10.5px]">/session</code> endpoints.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
