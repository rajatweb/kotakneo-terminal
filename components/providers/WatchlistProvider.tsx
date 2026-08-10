"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fetchQuotes, fetchWsSession } from "@/lib/kotakApi";
import type { ExchangeSegment } from "@/lib/kotakNeo/config";
import {
  extractQuoteRows,
  mergeHsmTick,
  normalizeQuote,
  type NormalizedQuote,
} from "@/lib/kotakNeo/quoteMapping";
import { connectHsm, type HsmConnection } from "@/lib/kotakNeo/ws/hsmClient";
import type { OrderSide } from "@/lib/types";

export interface WatchItem {
  exchangeSegment: ExchangeSegment;
  token: string;
  tradingSymbol: string;
  displayName: string;
  /** Orders must be placed in multiples of this (Kotak rejects otherwise:
   * stCode 1009 "please provide valid lotwise quantity"). 1 for indices/cash
   * equity, >1 for F&O contracts — see scrip master's lLotSize column. */
  lotSize: number;
  /** Underlying name without strike/option-type (e.g. "NIFTY") — optional,
   * only present for items added via search; used to render the strike/CE-PE
   * and expiry as separate badges instead of baking them into displayName. */
  symbolName?: string;
  strikePrice?: number | null;
  optionType?: "CE" | "PE" | null;
  expiry?: string | null;
}

export function watchKey(item: Pick<WatchItem, "exchangeSegment" | "token">) {
  return `${item.exchangeSegment}:${item.token}`;
}

const STORAGE_KEY = "kn_watchlist_v1";

/**
 * Index quote identifiers must be these exact case-sensitive names, per
 * Kotak's "Quotes" API doc glossary (indices aren't looked up via the scrip
 * master — they're a fixed name list on nse_cm/bse_cm).
 */
const DEFAULT_WATCHLIST: WatchItem[] = [
  { exchangeSegment: "nse_cm", token: "Nifty 50", tradingSymbol: "NIFTY 50", displayName: "NIFTY 50", lotSize: 1 },
  {
    exchangeSegment: "nse_cm",
    token: "Nifty Bank",
    tradingSymbol: "NIFTY BANK",
    displayName: "NIFTY BANK",
    lotSize: 1,
  },
  { exchangeSegment: "bse_cm", token: "SENSEX", tradingSymbol: "SENSEX", displayName: "SENSEX", lotSize: 1 },
];

/** Index tokens are literal names ("Nifty 50", "SENSEX"); scrip/option tokens
 * from the scrip master are numeric pSymbol values — this tells the HSM feed
 * which subscribe type ("ifs" vs "mws") a watch item needs. */
export function isIndexToken(token: string): boolean {
  return !/^\d+$/.test(token);
}

export interface WatchlistContextValue {
  watchItems: WatchItem[];
  watchlists: WatchItem[][];
  activeWatchlistIndex: number;
  setActiveWatchlistIndex: (index: number) => void;
  addInstrument: (item: WatchItem, targetIndex?: number) => void;
  removeInstrument: (key: string, targetIndex?: number) => void;
  updateInstrument: (key: string, patch: Partial<WatchItem>, targetIndex?: number) => void;
  quotes: Record<string, NormalizedQuote>;
  selectedKey: string | null;
  selectInstrument: (key: string) => void;
  orderSide: OrderSide | null;
  openOrder: (side: OrderSide) => void;
  closeOrder: () => void;
}

const WatchlistContext = createContext<WatchlistContextValue | null>(null);

const STORAGE_KEY_V2 = "kn_watchlists_v2";
const STORAGE_KEY_V1 = "kn_watchlist_v1";

const DEFAULT_WATCHLISTS: WatchItem[][] = [
  [
    { exchangeSegment: "nse_cm", token: "Nifty 50", tradingSymbol: "NIFTY 50", displayName: "NIFTY 50", lotSize: 1 },
    { exchangeSegment: "nse_cm", token: "Nifty Bank", tradingSymbol: "NIFTY BANK", displayName: "NIFTY BANK", lotSize: 1 },
    { exchangeSegment: "bse_cm", token: "SENSEX", tradingSymbol: "SENSEX", displayName: "SENSEX", lotSize: 1 },
  ],
  [
    { exchangeSegment: "nse_cm", token: "Nifty 50", tradingSymbol: "NIFTY 50", displayName: "NIFTY 50", lotSize: 1 },
  ],
  [],
  [],
  [],
];

export function WatchlistProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [watchlists, setWatchlists] = useState<WatchItem[][]>(DEFAULT_WATCHLISTS);
  const [activeWatchlistIndex, setActiveWatchlistIndex] = useState<number>(0);
  const [hydrated, setHydrated] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Record<string, NormalizedQuote>>({});
  const [orderSide, setOrderSide] = useState<OrderSide | null>(null);

  // Current active watchlist items
  const watchItems = watchlists[activeWatchlistIndex] ?? [];

  // Hydrate from localStorage
  useEffect(() => {
    try {
      const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (Array.isArray(parsed) && parsed.length === 5) {
          setWatchlists(
            parsed.map((list) =>
              Array.isArray(list)
                ? list.map((item: WatchItem) => ({
                    ...item,
                    lotSize: item.lotSize && item.lotSize > 0 ? item.lotSize : 1,
                  }))
                : []
            )
          );
        }
      } else {
        // Migration from v1
        const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1);
        if (rawV1) {
          const parsedV1 = JSON.parse(rawV1) as WatchItem[];
          if (Array.isArray(parsedV1) && parsedV1.length > 0) {
            const list0 = parsedV1.map((item) => ({
              ...item,
              lotSize: item.lotSize && item.lotSize > 0 ? item.lotSize : 1,
            }));
            setWatchlists([list0, [], [], [], []]);
          }
        }
      }
    } catch {
      // Fallback to default
    } finally {
      setHydrated(true);
    }
  }, []);

  // Save to localStorage
  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(watchlists));
  }, [watchlists, hydrated]);

  // Unique list of all items across all watchlists for quote subscription
  const allSubscribedItems = useMemo(() => {
    const map = new Map<string, WatchItem>();
    watchlists.forEach((list) => {
      list.forEach((item) => {
        map.set(watchKey(item), item);
      });
    });
    return Array.from(map.values());
  }, [watchlists]);

  const effectiveSelectedKey = selectedKey ?? (watchItems[0] ? watchKey(watchItems[0]) : null);

  // REST snapshot
  const initialSnapshotDone = useRef(false);
  useEffect(() => {
    if (initialSnapshotDone.current || allSubscribedItems.length === 0) return;
    initialSnapshotDone.current = true;

    (async () => {
      try {
        const response = await fetchQuotes(
          allSubscribedItems.map((i) => ({ exchangeSegment: i.exchangeSegment, instrumentToken: i.token }))
        );
        const rows = extractQuoteRows(response);
        const next: Record<string, NormalizedQuote> = {};
        for (const row of rows) {
          const normalized = normalizeQuote(row);
          if (normalized.token) next[normalized.token] = normalized;
        }
        if (Object.keys(next).length === 0 && rows.length === allSubscribedItems.length) {
          rows.forEach((row, idx) => {
            next[allSubscribedItems[idx].token] = normalizeQuote(row);
          });
        }
        setQuotes((prev) => ({ ...next, ...prev }));
      } catch {
        // HSM fallback
      }
    })();
  }, [allSubscribedItems]);

  // Live HSM WebSocket connection
  const hsmRef = useRef<HsmConnection | null>(null);
  const [hsmReady, setHsmReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let conn: HsmConnection | null = null;

    (async () => {
      try {
        const { sid, token } = await fetchWsSession();
        if (cancelled) return;
        conn = await connectHsm(token, sid);
        if (cancelled) {
          conn.close();
          return;
        }
        hsmRef.current = conn;
        conn.onTick((rows) => {
          setQuotes((prev) => {
            const next = { ...prev };
            for (const row of rows) {
              const tickToken = row.tk;
              if (!tickToken) continue;
              next[tickToken] = mergeHsmTick(prev[tickToken], row);
            }
            return next;
          });
        });
        setHsmReady(true);
      } catch {
        // Session fallback
      }
    })();

    return () => {
      cancelled = true;
      conn?.close();
      hsmRef.current = null;
      setHsmReady(false);
    };
  }, []);

  // Sync subscriptions
  const subscribedItemsRef = useRef<WatchItem[]>([]);
  useEffect(() => {
    const conn = hsmRef.current;
    if (!conn || !hsmReady) return;

    const prevKeys = new Set(subscribedItemsRef.current.map(watchKey));
    const currentKeys = new Set(allSubscribedItems.map(watchKey));
    const added = allSubscribedItems.filter((i) => !prevKeys.has(watchKey(i)));
    const removed = subscribedItemsRef.current.filter((i) => !currentKeys.has(watchKey(i)));

    const addedScrips = added.filter((i) => !isIndexToken(i.token));
    const addedIndices = added.filter((i) => isIndexToken(i.token));
    const removedScrips = removed.filter((i) => !isIndexToken(i.token));
    const removedIndices = removed.filter((i) => isIndexToken(i.token));

    if (addedScrips.length) conn.subscribeScrips(addedScrips);
    if (addedIndices.length) conn.subscribeIndices(addedIndices);
    if (removedScrips.length) conn.unsubscribeScrips(removedScrips);
    if (removedIndices.length) conn.unsubscribeIndices(removedIndices);

    subscribedItemsRef.current = allSubscribedItems;
  }, [allSubscribedItems, hsmReady]);

  const addInstrument = useCallback((item: WatchItem, targetIndex?: number) => {
    const idx = targetIndex ?? activeWatchlistIndex;
    setWatchlists((prev) => {
      const next = [...prev];
      const currentList = next[idx] ?? [];
      if (currentList.some((i) => watchKey(i) === watchKey(item))) return prev;
      next[idx] = [...currentList, item];
      return next;
    });
    setSelectedKey(watchKey(item));
  }, [activeWatchlistIndex]);

  const removeInstrument = useCallback((key: string, targetIndex?: number) => {
    const idx = targetIndex ?? activeWatchlistIndex;
    setWatchlists((prev) => {
      const next = [...prev];
      const currentList = next[idx] ?? [];
      next[idx] = currentList.filter((i) => watchKey(i) !== key);
      return next;
    });
  }, [activeWatchlistIndex]);

  const updateInstrument = useCallback((key: string, patch: Partial<WatchItem>, targetIndex?: number) => {
    const idx = targetIndex ?? activeWatchlistIndex;
    setWatchlists((prev) => {
      const next = [...prev];
      const currentList = next[idx] ?? [];
      next[idx] = currentList.map((i) => (watchKey(i) === key ? { ...i, ...patch } : i));
      return next;
    });
  }, [activeWatchlistIndex]);

  const selectInstrument = useCallback(
    (key: string) => {
      setSelectedKey(key);
      if (pathname !== "/watchlist") router.push("/watchlist");
    },
    [pathname, router]
  );

  const value = useMemo<WatchlistContextValue>(
    () => ({
      watchItems,
      watchlists,
      activeWatchlistIndex,
      setActiveWatchlistIndex,
      addInstrument,
      removeInstrument,
      updateInstrument,
      quotes,
      selectedKey: effectiveSelectedKey,
      selectInstrument,
      orderSide,
      openOrder: setOrderSide,
      closeOrder: () => setOrderSide(null),
    }),
    [
      watchItems,
      watchlists,
      activeWatchlistIndex,
      addInstrument,
      removeInstrument,
      updateInstrument,
      quotes,
      effectiveSelectedKey,
      selectInstrument,
      orderSide,
    ]
  );

  return <WatchlistContext.Provider value={value}>{children}</WatchlistContext.Provider>;
}

export function useWatchlist() {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error("useWatchlist must be used within WatchlistProvider");
  return ctx;
}
