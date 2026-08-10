"use client";

import { ErrorState, LoadingState } from "@/components/tables/PageState";
import FundsView from "@/components/tables/FundsView";
import { fetchLimits } from "@/lib/kotakApi";
import { normalizeFunds } from "@/lib/kotakNeo/normalize";
import { useAsync } from "@/lib/useAsync";

export default function FundsPage() {
  const { data: raw, loading, error, reload } = useAsync(fetchLimits);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <FundsView funds={normalizeFunds(raw)} />;
}
