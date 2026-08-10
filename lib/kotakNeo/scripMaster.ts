import "server-only";
import type { ExchangeSegment } from "./config";
import { scripMasterFilePaths } from "./client";
import type { Instrument, KotakSession } from "./types";

interface CacheEntry<T> {
  value: T;
  fetchedAt: number;
}

const FILE_PATHS_TTL_MS = 60 * 60 * 1000; // 1h
const SEGMENT_ROWS_TTL_MS = 12 * 60 * 60 * 1000; // 12h — these are daily EOD master files

let filePathsCache: CacheEntry<string[]> | null = null;
const segmentRowsCache = new Map<ExchangeSegment, CacheEntry<Instrument[]>>();

/** Minimal RFC4180-ish CSV parser — handles quoted fields containing commas. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

/**
 * Kotak's F&O master stores expiry (column `lExpiryDate`) as an epoch-seconds
 * value based on a non-standard epoch. Confirmed by Kotak's own "Instruments"
 * doc: add 315511200 to the epoch for nse_fo/cde_fo rows before converting;
 * mcx_fo/bse_fo epoch values convert directly with no offset.
 */
function normalizeExpiry(raw: string, segment: ExchangeSegment): string | null {
  const epoch = Number(raw);
  if (!raw || Number.isNaN(epoch) || epoch <= 0) return null;

  const usesOffset = segment !== "mcx_fo" && segment !== "bse_fo";
  const seconds = usesOffset ? epoch + 315511200 : epoch;
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

function normalizeRow(header: string[], cells: string[], segment: ExchangeSegment): Instrument | null {
  const get = (name: string) => {
    const idx = header.indexOf(name);
    return idx >= 0 ? cells[idx]?.trim() : undefined;
  };

  const token = get("pSymbol");
  const tradingSymbol = get("pTrdSymbol");
  if (!token || !tradingSymbol) return null;

  const strikeRaw = get("dStrikePrice;") ?? get("dStrikePrice");
  const strikeNum = strikeRaw ? Number(strikeRaw) : NaN;
  const optionTypeRaw = get("pOptionType");

  return {
    token,
    tradingSymbol,
    symbolName: get("pSymbolName") ?? tradingSymbol,
    exchangeSegment: segment,
    instrumentType: get("pInstType") || null,
    optionType: optionTypeRaw === "CE" || optionTypeRaw === "PE" ? optionTypeRaw : null,
    expiry: normalizeExpiry(get("lExpiryDate") ?? "", segment),
    strikePrice: !Number.isNaN(strikeNum) && strikeNum > 0 ? strikeNum / 100 : null,
    lotSize: Number(get("lLotSize") ?? "1") || 1,
    tickSize: Number(get("dTickSize") ?? "0.05") || 0.05,
    isin: get("pISIN") || null,
  };
}

async function getFilePaths(session: KotakSession): Promise<string[]> {
  if (filePathsCache && Date.now() - filePathsCache.fetchedAt < FILE_PATHS_TTL_MS) {
    return filePathsCache.value;
  }
  const { filesPaths } = await scripMasterFilePaths(session);
  filePathsCache = { value: filesPaths, fetchedAt: Date.now() };
  return filesPaths;
}

export async function getSegmentInstruments(
  session: KotakSession,
  segment: ExchangeSegment
): Promise<Instrument[]> {
  const cached = segmentRowsCache.get(segment);
  if (cached && Date.now() - cached.fetchedAt < SEGMENT_ROWS_TTL_MS) {
    return cached.value;
  }

  const filePaths = await getFilePaths(session);
  const fileUrl = filePaths.find((path) => path.toLowerCase().includes(segment));
  if (!fileUrl) {
    throw new Error(`No scrip master file found for exchange segment "${segment}".`);
  }

  const res = await fetch(fileUrl, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to download scrip master for "${segment}" (${res.status}).`);
  }
  const csvText = await res.text();
  const rows = parseCsv(csvText);
  if (rows.length === 0) return [];

  const header = rows[0].map((h) => h.trim());
  const instruments: Instrument[] = [];
  for (let i = 1; i < rows.length; i++) {
    const instrument = normalizeRow(header, rows[i], segment);
    if (instrument) instruments.push(instrument);
  }

  segmentRowsCache.set(segment, { value: instruments, fetchedAt: Date.now() });
  return instruments;
}

/**
 * Looks up a single instrument by its exact (exchangeSegment, token) pair —
 * used to resolve authoritative fields (lot size, tick size) for an
 * already-known instrument, e.g. one persisted in a client's watchlist
 * before those fields were captured. Reuses the same cached segment rows as
 * unifiedSearch, so this is cheap once a segment has been fetched once.
 */
export async function findInstrumentByToken(
  session: KotakSession,
  segment: ExchangeSegment,
  token: string
): Promise<Instrument | null> {
  const instruments = await getSegmentInstruments(session, segment);
  return instruments.find((i) => i.token === token) ?? null;
}

export type SearchCategory = "all" | "stocks" | "fo" | "commodities";

export interface UnifiedSearchResult extends Instrument {
  category: "stocks" | "fo" | "commodities";
}

const CATEGORY_SEGMENTS: Record<Exclude<SearchCategory, "all">, ExchangeSegment[]> = {
  stocks: ["nse_cm"],
  fo: ["nse_fo", "bse_fo"],
  commodities: ["mcx_fo"],
};

function matchesQuery(instrument: Instrument, query: string, digitsOnly: string): boolean {
  if (instrument.symbolName.toLowerCase().includes(query)) return true;
  if (instrument.tradingSymbol.toLowerCase().includes(query)) return true;
  // A numeric query also matches on strike price — e.g. "25000" should find
  // a NIFTY 25000 strike, same as the Kotak Neo app's own search does.
  if (digitsOnly && instrument.strikePrice !== null) {
    return String(Math.round(instrument.strikePrice)).includes(digitsOnly);
  }
  return false;
}

/**
 * Single free-text search across exchange segments, grouped into the same
 * Stocks / F&O / Commodities categories the Kotak Neo app itself uses.
 * Matches on symbol name, trading symbol, or (for a numeric query) strike
 * price — so "25000" finds NIFTY's 25000-strike contracts directly.
 */
export async function unifiedSearch(
  session: KotakSession,
  params: {
    query: string;
    category?: SearchCategory;
    limit?: number;
  }
): Promise<UnifiedSearchResult[]> {
  const query = params.query.trim().toLowerCase();
  if (!query) return [];
  const digitsOnly = query.replace(/[^0-9]/g, "");

  const categories: Exclude<SearchCategory, "all">[] =
    !params.category || params.category === "all" ? ["stocks", "fo", "commodities"] : [params.category];

  const results: UnifiedSearchResult[] = [];
  for (const category of categories) {
    for (const segment of CATEGORY_SEGMENTS[category]) {
      const instruments = await getSegmentInstruments(session, segment);
      for (const instrument of instruments) {
        if (matchesQuery(instrument, query, digitsOnly)) {
          results.push({ ...instrument, category });
        }
      }
    }
  }

  results.sort((a, b) => {
    const aExact = a.symbolName.toLowerCase() === query ? 0 : 1;
    const bExact = b.symbolName.toLowerCase() === query ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    if (a.expiry !== b.expiry) return (a.expiry ?? "").localeCompare(b.expiry ?? "");
    return (a.strikePrice ?? 0) - (b.strikePrice ?? 0);
  });

  return results.slice(0, params.limit ?? 40);
}
