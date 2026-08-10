"use client";

import OrderPanel from "@/components/dashboard/OrderPanel";
import QuotePanel from "@/components/dashboard/QuotePanel";
import { useWatchlist, watchKey } from "@/components/providers/WatchlistProvider";

export default function WatchlistPage() {
  const { watchItems, quotes, selectedKey, orderSide, openOrder, closeOrder } = useWatchlist();

  const selectedItem = watchItems.find((i) => watchKey(i) === selectedKey) ?? watchItems[0];

  if (!selectedItem) {
    return (
      <div className="flex flex-1 items-center justify-center bg-kite-surface-muted">
        <p className="text-[13px] text-kite-text-muted">
          Your watchlist is empty — search for an instrument to get started.
        </p>
      </div>
    );
  }

  const quote = quotes[selectedItem.token];

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <QuotePanel item={selectedItem} quote={quote} onOrder={openOrder} />

      {orderSide && (
        <OrderPanel item={selectedItem} ltp={quote?.ltp} side={orderSide} onClose={closeOrder} />
      )}
    </div>
  );
}
