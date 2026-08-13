"use client";

import { ErrorState, LoadingState } from "@/components/tables/PageState";
import FundsView from "@/components/tables/FundsView";
import { fetchLimits } from "@/lib/kotakApi";
import { normalizeFunds } from "@/lib/kotakNeo/normalize";
import { useAsync } from "@/lib/useAsync";

import { useEffect } from "react";
import { useTradingStore } from "@/lib/store/useTradingStore";

export default function FundsPage() {
  const { tradingMode, getPaperFunds, setRealBalance } = useTradingStore();
  const { data: raw, loading, error, reload } = useAsync(fetchLimits);

  useEffect(() => {
    if (raw) {
      const funds = normalizeFunds(raw);
      if (funds.availableMargin > 0) {
        setRealBalance(funds.availableMargin);
      }
    }
  }, [raw, setRealBalance]);

  if (tradingMode === "PAPER") {
    return <FundsView funds={getPaperFunds()} />;
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <FundsView funds={normalizeFunds(raw)} />;
}
