"use client";

import { ErrorState, LoadingState } from "@/components/tables/PageState";
import OrdersTable from "@/components/tables/OrdersTable";
import { fetchOrderBook } from "@/lib/kotakApi";
import { normalizeOrders } from "@/lib/kotakNeo/normalize";
import { useAsync } from "@/lib/useAsync";
import { useHsiRefresh } from "@/lib/useHsiRefresh";
import { useTradingStore } from "@/lib/store/useTradingStore";

export default function OrdersPage() {
  const { tradingMode } = useTradingStore();
  const { data: raw, loading, error, reload } = useAsync(fetchOrderBook);
  
  useHsiRefresh("order", () => {
    if (tradingMode === "REAL") reload({ silent: true });
  });

  if (tradingMode === "PAPER") {
    return <OrdersTable orders={[]} onReload={() => {}} />;
  }

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  return <OrdersTable orders={normalizeOrders(raw)} onReload={() => reload({ silent: true })} />;
}

