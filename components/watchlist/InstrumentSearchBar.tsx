"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useWatchlist } from "@/components/providers/WatchlistProvider";
import { formatExpiry } from "@/lib/format";
import { searchInstruments } from "@/lib/kotakApi";
import type { SearchCategory, UnifiedSearchResult } from "@/lib/kotakNeo/scripMaster";

const CATEGORY_PILLS: { id: SearchCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "stocks", label: "Stocks" },
  { id: "fo", label: "F&O" },
  { id: "commodities", label: "Commodities" },
];

const INDEX_UNDERLYINGS = new Set([
  "NIFTY",
  "BANKNIFTY",
  "FINNIFTY",
  "MIDCPNIFTY",
  "NIFTYNXT50",
  "SENSEX",
  "BANKEX",
]);

function describeResult(r: UnifiedSearchResult): { exchange: string; label: string } {
  const exchange = r.exchangeSegment.startsWith("nse") ? "NSE" : r.exchangeSegment.startsWith("bse") ? "BSE" : "MCX";
  if (r.category === "stocks") return { exchange, label: "EQUITY" };
  if (r.category === "commodities") return { exchange, label: "COMMODITIES" };
  return { exchange, label: INDEX_UNDERLYINGS.has(r.symbolName.toUpperCase()) ? "INDICES" : "STOCKS" };
}

function displayName(r: UnifiedSearchResult) {
  return r.optionType && r.strikePrice
    ? `${r.symbolName} ${Math.round(r.strikePrice)} ${r.optionType}`
    : r.tradingSymbol;
}

export default function InstrumentSearchBar() {
  const { addInstrument } = useWatchlist();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<SearchCategory>("all");
  const [results, setResults] = useState<UnifiedSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(() => {
      if (query.trim().length === 0) {
        setResults([]);
        setError(null);
        return;
      }

      setLoading(true);
      setError(null);
      searchInstruments(query, category)
        .then(({ results: rows }) => {
          if (!cancelled) setResults(rows);
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Search failed");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query, category]);

  function handleSelect(r: UnifiedSearchResult) {
    addInstrument({
      exchangeSegment: r.exchangeSegment,
      token: r.token,
      tradingSymbol: r.tradingSymbol,
      displayName: displayName(r),
      lotSize: r.lotSize > 0 ? r.lotSize : 1,
      symbolName: r.symbolName,
      strikePrice: r.strikePrice,
      optionType: r.optionType,
      expiry: r.expiry,
    });
    setQuery("");
    setResults([]);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative border-b border-kite-border px-3 py-3">
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-kite-text-faint" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Search & add (try a strike price)"
          className="w-full rounded-md border border-kite-border bg-white py-1.5 pl-8 pr-7 text-[13px] text-kite-text outline-none transition-shadow placeholder:text-kite-text-faint focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
        />
        {query && (
          <button
            onClick={() => {
              setQuery("");
              setResults([]);
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-kite-text-faint hover:text-kite-text"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute inset-x-3 top-full z-20 mt-1.5 overflow-hidden rounded-lg border border-kite-border bg-white shadow-lg">
          <div className="flex gap-1 border-b border-kite-border px-2 py-1.5">
            {CATEGORY_PILLS.map((pill) => (
              <button
                key={pill.id}
                onClick={() => setCategory(pill.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  category === pill.id
                    ? "bg-kite-blue text-white"
                    : "bg-kite-surface-muted text-kite-text-muted hover:bg-kite-border/60"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="scrollbar-thin max-h-80 overflow-y-auto">
            {loading ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-kite-text-muted">Searching…</p>
            ) : error ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-kite-red">{error}</p>
            ) : results.length === 0 ? (
              <p className="px-3 py-6 text-center text-[12.5px] text-kite-text-muted">No results</p>
            ) : (
              results.map((r) => {
                const { exchange, label } = describeResult(r);
                return (
                  <div
                    key={`${r.exchangeSegment}:${r.token}`}
                    onClick={() => handleSelect(r)}
                    className="flex cursor-pointer items-center justify-between border-b border-kite-border px-3 py-2.5 last:border-b-0 hover:bg-kite-surface-muted transition-colors group"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-kite-text">{r.symbolName}</span>
                        {r.optionType && r.strikePrice && (
                          <span className="rounded bg-kite-blue/10 px-1.5 py-0.5 text-[10px] font-bold text-kite-blue">
                            {Math.round(r.strikePrice)} {r.optionType === "CE" ? "CALL" : "PUT"}
                          </span>
                        )}
                        {r.expiry && (
                          <span className="rounded bg-kite-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-kite-text-muted border border-kite-border">
                            {formatExpiry(r.expiry)}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[10.5px] text-kite-text-faint">
                        {exchange} • {label} • Lot: {r.lotSize || 1}
                      </p>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelect(r);
                      }}
                      className="ml-2 flex items-center gap-1 rounded bg-kite-blue/10 px-2 py-1 text-[11px] font-semibold text-kite-blue group-hover:bg-kite-blue group-hover:text-white transition-colors shrink-0"
                    >
                      + Add
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
