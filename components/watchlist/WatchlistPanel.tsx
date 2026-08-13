"use client";

import { ArrowUpDown, BarChart2, Filter, Search, X } from "lucide-react";
import { useState, useMemo } from "react";
import { formatExpiry, formatPrice, formatSigned, formatSignedPercent } from "@/lib/format";
import { isIndexToken, useWatchlist, watchKey, type WatchItem } from "@/components/providers/WatchlistProvider";
import type { NormalizedQuote } from "@/lib/kotakNeo/quoteMapping";
import type { OrderSide } from "@/lib/types";
import InstrumentSearchBar from "./InstrumentSearchBar";

type SortOption = "default" | "alphabetical" | "changeHigh" | "changeLow" | "priceHigh";

export default function WatchlistPanel() {
  const {
    watchItems,
    watchlists,
    activeWatchlistIndex,
    setActiveWatchlistIndex,
    quotes,
    selectedKey,
    selectInstrument,
    removeInstrument,
    openOrder,
  } = useWatchlist();

  const [filterQuery, setFilterQuery] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("default");
  const [showSortMenu, setShowSortMenu] = useState(false);

  function handleOrder(item: WatchItem, side: OrderSide) {
    selectInstrument(watchKey(item));
    openOrder(side);
  }

  // Filter and sort items
  const processedItems = useMemo(() => {
    let result = [...watchItems];

    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase();
      result = result.filter(
        (item) =>
          item.displayName.toLowerCase().includes(q) ||
          item.tradingSymbol.toLowerCase().includes(q) ||
          (item.symbolName && item.symbolName.toLowerCase().includes(q))
      );
    }

    switch (sortOption) {
      case "alphabetical":
        result.sort((a, b) => a.displayName.localeCompare(b.displayName));
        break;
      case "changeHigh":
        result.sort((a, b) => (quotes[b.token]?.changePercent ?? 0) - (quotes[a.token]?.changePercent ?? 0));
        break;
      case "changeLow":
        result.sort((a, b) => (quotes[a.token]?.changePercent ?? 0) - (quotes[b.token]?.changePercent ?? 0));
        break;
      case "priceHigh":
        result.sort((a, b) => (quotes[b.token]?.ltp ?? 0) - (quotes[a.token]?.ltp ?? 0));
        break;
      default:
        break;
    }

    return result;
  }, [watchItems, filterQuery, sortOption, quotes]);

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-r border-kite-border bg-kite-sidebar text-kite-text">
      {/* Search Header */}
      <InstrumentSearchBar />

      {/* Watchlist Tabs Bar */}
      <div className="flex items-center justify-between border-b border-kite-border bg-white px-2 py-1.5">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none py-0.5">
          {Array.from({ length: 5 }).map((_, idx) => {
            const count = watchlists[idx]?.length ?? 0;
            const isActive = activeWatchlistIndex === idx;
            return (
              <button
                key={idx}
                onClick={() => setActiveWatchlistIndex(idx)}
                className={`relative flex items-center gap-1 rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-all ${
                  isActive
                    ? "bg-kite-blue/10 text-kite-blue shadow-xs"
                    : "text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
                }`}
                title={`Watchlist ${idx + 1}`}
              >
                <span>WL {idx + 1}</span>
                {count > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[9.5px] font-bold ${
                      isActive ? "bg-kite-blue text-white" : "bg-kite-surface-muted text-kite-text-faint"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter and Sort Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-kite-border px-3 py-1.5 bg-kite-surface-muted/40">
        <div className="relative flex flex-1 items-center">
          <Search size={12} className="absolute left-2 text-kite-text-faint pointer-events-none" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter list..."
            className="w-full rounded-md border border-kite-border bg-white py-1 pl-6 pr-6 text-[11.5px] text-kite-text placeholder-kite-text-faint focus:border-kite-blue focus:outline-none"
          />
          {filterQuery && (
            <button
              onClick={() => setFilterQuery("")}
              className="absolute right-2 text-kite-text-faint hover:text-kite-text"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Sort Menu Button */}
        <div className="relative">
          <button
            onClick={() => setShowSortMenu((v) => !v)}
            className={`flex items-center gap-1 rounded-md border border-kite-border px-2 py-1 text-[11px] font-medium transition-colors ${
              sortOption !== "default"
                ? "bg-kite-blue text-white border-kite-blue"
                : "bg-white text-kite-text-muted hover:bg-kite-surface-muted"
            }`}
            title="Sort instruments"
          >
            <ArrowUpDown size={11} />
          </button>

          {showSortMenu && (
            <div className="absolute right-0 top-7 z-20 w-36 overflow-hidden rounded-md border border-kite-border bg-white py-1 shadow-md text-[11.5px]">
              <button
                onClick={() => {
                  setSortOption("default");
                  setShowSortMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left transition-colors ${
                  sortOption === "default" ? "bg-kite-blue/10 font-semibold text-kite-blue" : "hover:bg-kite-surface-muted"
                }`}
              >
                Default Order
              </button>
              <button
                onClick={() => {
                  setSortOption("alphabetical");
                  setShowSortMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left transition-colors ${
                  sortOption === "alphabetical" ? "bg-kite-blue/10 font-semibold text-kite-blue" : "hover:bg-kite-surface-muted"
                }`}
              >
                Name (A to Z)
              </button>
              <button
                onClick={() => {
                  setSortOption("changeHigh");
                  setShowSortMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left transition-colors ${
                  sortOption === "changeHigh" ? "bg-kite-blue/10 font-semibold text-kite-blue" : "hover:bg-kite-surface-muted"
                }`}
              >
                Top Gainers
              </button>
              <button
                onClick={() => {
                  setSortOption("changeLow");
                  setShowSortMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left transition-colors ${
                  sortOption === "changeLow" ? "bg-kite-blue/10 font-semibold text-kite-blue" : "hover:bg-kite-surface-muted"
                }`}
              >
                Top Losers
              </button>
              <button
                onClick={() => {
                  setSortOption("priceHigh");
                  setShowSortMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left transition-colors ${
                  sortOption === "priceHigh" ? "bg-kite-blue/10 font-semibold text-kite-blue" : "hover:bg-kite-surface-muted"
                }`}
              >
                Highest Price
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Watchlist Item List */}
      <div className="scrollbar-thin flex-1 overflow-y-auto py-1">
        {processedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
            <p className="text-[13px] font-medium text-kite-text-muted">
              {filterQuery ? "No matching instruments" : `Watchlist ${activeWatchlistIndex + 1} is empty`}
            </p>
            <p className="text-[11.5px] text-kite-text-faint">
              {filterQuery ? "Try searching with a different term" : "Search and add stocks, options or indices above"}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-kite-border/50">
            {processedItems.map((item) => (
              <WatchlistRow
                key={watchKey(item)}
                item={item}
                quote={quotes[item.token]}
                isSelected={watchKey(item) === selectedKey}
                onClick={() => selectInstrument(watchKey(item))}
                onRemove={() => removeInstrument(watchKey(item))}
                onBuy={() => handleOrder(item, "BUY")}
                onSell={() => handleOrder(item, "SELL")}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer item capacity */}
      <div className="flex items-center justify-between border-t border-kite-border bg-white px-3.5 py-1.5 text-[11px] text-kite-text-faint">
        <span>Watchlist {activeWatchlistIndex + 1}</span>
        <span className="font-medium">{watchItems.length} / 50 items</span>
      </div>
    </aside>
  );
}

function WatchlistRow({
  item,
  quote,
  isSelected,
  onClick,
  onRemove,
  onBuy,
  onSell,
}: {
  item: WatchItem;
  quote: NormalizedQuote | undefined;
  isSelected: boolean;
  onClick: () => void;
  onRemove: () => void;
  onBuy: () => void;
  onSell: () => void;
}) {
  const isPositive = (quote?.change ?? 0) >= 0;
  const isOption = item.optionType && item.strikePrice;

  return (
    <div
      onClick={onClick}
      className={`group relative flex cursor-pointer items-center justify-between px-3.5 py-2.5 transition-colors ${
        isSelected ? "bg-kite-blue/[0.08]" : "hover:bg-kite-surface-muted"
      }`}
    >
      {/* Selected Indicator */}
      <span
        className={`absolute inset-y-1 left-0 w-[3.5px] rounded-r-full transition-colors ${
          isSelected ? "bg-kite-blue" : "bg-transparent"
        }`}
      />

      <div className="min-w-0 pr-2">
        {isOption ? (
          <div className="flex flex-wrap items-center gap-1">
            <span className="truncate text-[13px] font-semibold text-kite-text">
              {item.symbolName ?? item.displayName}
            </span>
            <span className="whitespace-nowrap rounded bg-kite-blue/15 px-1.5 py-0.5 text-[9.5px] font-bold text-kite-blue">
              {Math.round(item.strikePrice as number)} {item.optionType === "CE" ? "CALL" : "PUT"}
            </span>
            {item.expiry && (
              <span className="whitespace-nowrap rounded bg-kite-surface-muted px-1.5 py-0.5 text-[9.5px] font-medium text-kite-text-muted border border-kite-border">
                {formatExpiry(item.expiry)}
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-semibold text-kite-text">{item.displayName}</span>
            {item.exchangeSegment === "bse_cm" || item.exchangeSegment === "nse_cm" ? (
              <span className="rounded bg-kite-surface-muted px-1 py-0.2 text-[9px] font-medium text-kite-text-faint">
                {item.exchangeSegment.split("_")[0].toUpperCase()}
              </span>
            ) : null}
          </div>
        )}
        <p className="truncate text-[10.5px] text-kite-text-faint">
          {item.tradingSymbol || item.displayName}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {/* Hover Quick Actions */}
        <div className="hidden items-center gap-1 group-hover:flex">
          {!isIndexToken(item.token) ? (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onBuy();
                }}
                className="rounded px-2 py-1 text-[10.5px] font-bold text-white shadow-xs transition-colors hover:bg-kite-blue-dark bg-kite-blue"
                title="Buy"
              >
                B
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSell();
                }}
                className="rounded px-2 py-1 text-[10.5px] font-bold text-white shadow-xs transition-colors hover:bg-kite-orange-dark bg-kite-orange"
                title="Sell"
              >
                S
              </button>
            </>
          ) : (
            <span
              className="rounded bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-700 border border-amber-200/80 cursor-help"
              title="Index (Spot) is non-tradeable. Trade Futures/Options instead."
            >
              INDEX
            </span>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            className="flex h-6 w-6 items-center justify-center rounded text-kite-text-muted hover:bg-kite-blue/10 hover:text-kite-blue"
            title="View Details"
          >
            <BarChart2 size={13} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="flex h-6 w-6 items-center justify-center rounded text-kite-text-faint hover:bg-kite-red/10 hover:text-kite-red"
            title="Remove"
          >
            <X size={13} />
          </button>
        </div>

        {/* Regular Prices display */}
        <div className="text-right group-hover:hidden min-w-[70px]">
          {quote ? (
            <>
              <p className="tabular-nums text-[13px] font-semibold text-kite-text">
                {formatPrice(quote.ltp)}
              </p>
              <div className="flex items-center justify-end gap-1">
                <span
                  className={`tabular-nums text-[10.5px] font-medium px-1 rounded ${
                    isPositive ? "bg-kite-green/10 text-kite-green" : "bg-kite-red/10 text-kite-red"
                  }`}
                >
                  {formatSignedPercent(quote.changePercent)}
                </span>
              </div>
            </>
          ) : (
            <p className="text-[11px] text-kite-text-faint">…</p>
          )}
        </div>
      </div>
    </div>
  );
}
