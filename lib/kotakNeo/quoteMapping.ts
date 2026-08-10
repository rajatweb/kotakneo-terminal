/**
 * Field mapping for the Kotak Neo Quotes REST API, confirmed against
 * Kotak's own "Quotes" API doc. The response is a bare JSON array (not
 * wrapped in `{data: [...]}`) of objects like:
 *
 *   {
 *     "exchange_token": "SENSEX",      // pSymbol for stocks, literal index name for indices
 *     "display_symbol": "SENSEX-IN",
 *     "exchange": "bse_cm",
 *     "ltp": "81809.3400",             // all fields are strings
 *     "change": "-95.3600",
 *     "per_change": "-0.1200",
 *     "year_high": "0", "year_low": "0",
 *     "ohlc": { "open": "...", "high": "...", "low": "...", "close": "..." },
 *     "depth": { "buy": [{price,quantity,orders}, ...], "sell": [...] }
 *   }
 *
 * This does NOT match the compact-key table in settings.py
 * (stock_key_mapping / index_key_mapping, e.g. `ltp`/`cng`/`tk`) — that
 * table appears to describe the WebSocket live-feed payload, a different
 * endpoint than this REST quotes call. normalizeQuote() below still checks
 * those compact keys as a defensive fallback, but the long-form field names
 * confirmed by the doc are tried first.
 */

export interface DepthLevel {
  price: number;
  quantity: number;
  orders: number;
}

export interface NormalizedQuote {
  token: string;
  tradingSymbol?: string;
  ltp: number;
  change: number;
  changePercent: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  depth?: { buy: DepthLevel[]; sell: DepthLevel[] };
}

function pick(raw: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (value !== undefined && value !== null && value !== "") {
      const num = Number(value);
      if (!Number.isNaN(num)) return num;
    }
  }
  return undefined;
}

function pickStr(raw: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return undefined;
}

function normalizeDepthSide(rows: unknown): DepthLevel[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      price: Number(r.price ?? 0),
      quantity: Number(r.quantity ?? 0),
      orders: Number(r.orders ?? 0),
    };
  });
}

export function normalizeQuote(raw: Record<string, unknown>): NormalizedQuote {
  const ohlc = (raw.ohlc as Record<string, unknown> | undefined) ?? {};

  const token = pickStr(raw, "exchange_token", "instrument_token", "tk") ?? "";
  const tradingSymbol = pickStr(raw, "display_symbol", "trading_symbol", "ts");
  const ltp = pick(raw, "ltp", "last_traded_price", "iv") ?? 0;
  const change = pick(raw, "change", "cng") ?? 0;
  const changePercent = pick(raw, "per_change", "net_change_percentage", "nc") ?? 0;
  const open = pick(ohlc, "open") ?? pick(raw, "open", "op", "openingPrice");
  const high = pick(ohlc, "high") ?? pick(raw, "high", "h", "highPrice");
  const low = pick(ohlc, "low") ?? pick(raw, "low", "lo", "lowPrice");
  const close = pick(ohlc, "close") ?? pick(raw, "close", "c", "prev_day_close", "ic");
  const volume = pick(raw, "last_volume", "volume", "v");

  const depthRaw = raw.depth as Record<string, unknown> | undefined;
  const depth = depthRaw
    ? {
        buy: normalizeDepthSide(depthRaw.buy),
        sell: normalizeDepthSide(depthRaw.sell),
      }
    : undefined;

  return { token, tradingSymbol, ltp, change, changePercent, open, high, low, close, volume, depth };
}

/**
 * Merges one HSM WebSocket tick (field-mapping per the "NEO Websocket" doc —
 * tk/ts/ltp/cng/nc/op/h/lo/c/v, all strings) onto a prior NormalizedQuote.
 * A tick only carries fields that changed since the last frame (plus tk/ts/e,
 * which the feed re-sends on every frame), so unset fields fall back to the
 * previous value rather than being zeroed out.
 */
export function mergeHsmTick(prev: NormalizedQuote | undefined, row: Record<string, string>): NormalizedQuote {
  const num = (key: string): number | undefined => {
    const value = row[key];
    if (value === undefined || value === "") return undefined;
    const parsed = Number(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  };

  return {
    token: row.tk || prev?.token || "",
    tradingSymbol: row.ts || prev?.tradingSymbol,
    ltp: num("ltp") ?? prev?.ltp ?? 0,
    change: num("cng") ?? prev?.change ?? 0,
    changePercent: num("nc") ?? prev?.changePercent ?? 0,
    open: num("op") ?? prev?.open,
    high: num("h") ?? prev?.high,
    low: num("lo") ?? prev?.low,
    close: num("c") ?? prev?.close,
    volume: num("v") ?? prev?.volume,
    depth: prev?.depth,
  };
}

/** The quotes endpoint returns a bare JSON array; this stays defensive
 * about other possible envelopes in case a filter/error path differs. */
export function extractQuoteRows(response: unknown): Record<string, unknown>[] {
  if (Array.isArray(response)) return response as Record<string, unknown>[];
  if (response && typeof response === "object") {
    const obj = response as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
    if (obj.data && typeof obj.data === "object") return Object.values(obj.data) as Record<string, unknown>[];
    const values = Object.values(obj);
    if (values.every((v) => v && typeof v === "object")) return values as Record<string, unknown>[];
  }
  return [];
}
