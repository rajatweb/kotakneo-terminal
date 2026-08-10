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

export default function PositionsPage() {
  const { data: raw, loading, error, reload } = useAsync(fetchPositions);
  useHsiRefresh("position", () => reload({ silent: true }));
  const [ltpByToken, setLtpByToken] = useState<Record<string, number>>({});

  useEffect(() => {
    const rows = (raw as { data?: Record<string, unknown>[] } | null)?.data ?? [];
    if (rows.length === 0) return;

    // `tok` isn't in Kotak's documented Positions response fields (unlike
    // exSeg/trdSym/qty/etc.) — guard against it being absent rather than
    // sending a garbage "exSeg:undefined" quote request.
    const tokens = [...new Set(rows.filter((r) => r.tok).map((r) => `${r.exSeg}:${r.tok}`))].map((pair) => {
      const [exchangeSegment, instrumentToken] = pair.split(":");
      return { exchangeSegment: exchangeSegment as ExchangeSegment, instrumentToken };
    });

    let cancelled = false;
    fetchQuotes(tokens)
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, number> = {};
        for (const row of extractQuoteRows(res)) {
          const quote = normalizeQuote(row);
          if (quote.token) map[quote.token] = quote.ltp;
        }
        setLtpByToken(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [raw]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <PositionsTable positions={normalizePositions(raw, ltpByToken)} />;
}
