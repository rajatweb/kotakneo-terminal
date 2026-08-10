"use client";

import { ErrorState, LoadingState } from "@/components/tables/PageState";
import OrdersTable from "@/components/tables/OrdersTable";
import { fetchOrderBook } from "@/lib/kotakApi";
import { normalizeOrders } from "@/lib/kotakNeo/normalize";
import { useAsync } from "@/lib/useAsync";
import { useHsiRefresh } from "@/lib/useHsiRefresh";

export default function OrdersPage() {
  const { data: raw, loading, error, reload } = useAsync(fetchOrderBook);
  useHsiRefresh("order", () => reload({ silent: true }));

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <OrdersTable orders={normalizeOrders(raw)} />;
}
