"use client";

import { useEffect, useState } from "react";
import { ErrorState, LoadingState } from "@/components/tables/PageState";
import PositionsTable from "@/components/tables/PositionsTable";
import { fetchPositions, fetchQuotes } from "@/lib/kotakApi";
import type { ExchangeSegment } from "@/lib/kotakNeo/config";
import { normalizePositions } from "@/lib/kotakNeo/normalize";
import { extractQuoteRows, normalizeQuote } from "@/lib/kotakNeo/quoteMapping";
import { useAsync } from "@/lib/useAsync";
import { useHsiRefresh } from "@/lib/useHsiRefresh";

import { useTradingStore } from "@/lib/store/useTradingStore";

export default function PositionsPage() {
  const { tradingMode, paperPositions, paperOrders, evaluatePendingPaperOrders } = useTradingStore();
  const { data: raw, loading, error, reload } = useAsync(fetchPositions);
  useHsiRefresh("position", () => reload({ silent: true }));
  const [ltpByToken, setLtpByToken] = useState<Record<string, number>>({});

  useEffect(() => {
    let tokens: { exchangeSegment: ExchangeSegment; instrumentToken: string }[] = [];

    if (tradingMode === "PAPER") {
      const posTokens = paperPositions
        .filter((p) => p.token)
        .map((p) => ({
          exchangeSegment: p.exchangeSegment as ExchangeSegment,
          instrumentToken: p.token,
        }));
      const orderTokens = paperOrders
        .filter((o) => (o.status === "OPEN" || o.status === "TRIGGER PENDING") && o.token)
        .map((o) => ({
          exchangeSegment: o.exchangeSegment as ExchangeSegment,
          instrumentToken: o.token,
        }));
      
      const tokenSet = new Set<string>();
      for (const t of [...posTokens, ...orderTokens]) {
        if (!tokenSet.has(`${t.exchangeSegment}:${t.instrumentToken}`)) {
          tokenSet.add(`${t.exchangeSegment}:${t.instrumentToken}`);
          tokens.push(t);
        }
      }
    } else {
      const rows = (raw as { data?: Record<string, unknown>[] } | null)?.data ?? [];
      if (rows.length === 0) return;
      tokens = [...new Set(rows.filter((r) => r.tok).map((r) => `${r.exSeg}:${r.tok}`))].map((pair) => {
        const [exchangeSegment, instrumentToken] = pair.split(":");
        return { exchangeSegment: exchangeSegment as ExchangeSegment, instrumentToken };
      });
    }

    if (tokens.length === 0) return;

    let cancelled = false;

    const pullQuotes = () => {
      if (cancelled) return;
      fetchQuotes(tokens)
        .then((res) => {
          if (cancelled) return;
          const map: Record<string, number> = {};
          for (const row of extractQuoteRows(res)) {
            const quote = normalizeQuote(row);
            if (quote.token) map[quote.token] = quote.ltp;
          }
          setLtpByToken((prev) => ({ ...prev, ...map }));
          if (tradingMode === "PAPER") {
            evaluatePendingPaperOrders(map);
          }
        })
        .catch(() => {});
    };

    pullQuotes();
    const interval = setInterval(pullQuotes, 1200);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [raw, tradingMode, paperPositions, paperOrders, evaluatePendingPaperOrders]);

  if (tradingMode === "PAPER") {
    const updatedPaperPositions = paperPositions.map((p) => {
      const liveLtp = ltpByToken[p.token] ?? p.ltp;
      const netQty = p.netQty;
      const pnl = liveLtp !== null && liveLtp !== undefined ? (p.sellValue - p.buyValue + netQty * liveLtp) : p.pnl;
      return {
        ...p,
        ltp: liveLtp,
        pnl,
      };
    });
    return <PositionsTable positions={updatedPaperPositions} />;
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <PositionsTable positions={normalizePositions(raw, ltpByToken)} />;
}
