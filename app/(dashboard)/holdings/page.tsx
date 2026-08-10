"use client";

import { ErrorState, LoadingState } from "@/components/tables/PageState";
import HoldingsTable from "@/components/tables/HoldingsTable";
import { fetchHoldings } from "@/lib/kotakApi";
import { normalizeHoldings } from "@/lib/kotakNeo/normalize";
import { useAsync } from "@/lib/useAsync";

export default function HoldingsPage() {
  const { data: raw, loading, error, reload } = useAsync(fetchHoldings);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <HoldingsTable holdings={normalizeHoldings(raw)} />;
}
