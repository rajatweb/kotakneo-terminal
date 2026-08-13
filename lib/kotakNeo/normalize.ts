/**
 * Maps raw Kotak Neo API responses (verified against the official SDK's
 * docs/*.md sample payloads) to display-friendly shapes for the UI.
 */

export interface NormalizedPosition {
  symbol: string;
  tradingSymbol: string;
  exchangeSegment: string;
  token: string;
  product: string;
  netQty: number;
  avgPrice: number;
  ltp: number | null;
  pnl: number | null;
}

export interface NormalizedHolding {
  symbol: string;
  exchangeSegment: string;
  token: string;
  qty: number;
  avgCost: number;
  ltp: number;
  curValue: number;
  pnl: number;
  pnlPercent: number;
  dayChangePercent: number | null;
}

export type OrderStatus =
  | "COMPLETE"
  | "OPEN"
  | "CANCELLED"
  | "REJECTED"
  | "TRIGGER PENDING"
  | "PENDING";

export interface NormalizedOrder {
  id: string;
  time: string;
  tradingSymbol: string;
  exchangeSegment: string;
  side: "BUY" | "SELL";
  product: string;
  kind: string;
  qty: number;
  filledQty: number;
  price: number;
  avgPrice: number;
  triggerPrice?: number;
  status: OrderStatus;
  rejectionReason?: string;
  isAMO: boolean;
}

export interface NormalizedTrade {
  id: string;
  time: string;
  tradingSymbol: string;
  exchangeSegment: string;
  side: "BUY" | "SELL";
  product: string;
  kind: string;
  qty: number;
  filledQty: number;
  avgPrice: number;
}

export interface NormalizedMargin {
  orderMargin: number;
  requiredMargin: number;
  marginUsed: number;
  totalMarginUsed: number;
  availableMargin: number;   // avlCash — total cash available before order
  afterOrderMargin: number;  // avlMrgn — remaining margin after order (can be negative)
  availableCash: number;
  insufficientFunds: number;
  isValid: boolean;
}

export interface NormalizedFunds {
  availableMargin: number;
  marginUsed: number;
  collateral: number;
  payIn: number;
  payOut: number;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Confirmed against Kotak's "Positions" API doc: each row is already a
 * single net position (not a per-fill leg to aggregate) — `qty` is the net
 * quantity, `buyAmt`/`sellAmt`/`flBuyQty`/`flSellQty` are already totals.
 * An earlier version of this assumed a different (per-leg, trnsTp/fldQty/
 * avgPrc) shape ported from an unconfirmed guess — the real response
 * doesn't look like that at all. LTP/PnL require a live quote per token,
 * supplied by the caller once fetched.
 */
export function normalizePositions(
  raw: unknown,
  ltpByToken: Record<string, number> = {}
): NormalizedPosition[] {
  const rows = (raw as { data?: Record<string, unknown>[] })?.data ?? [];

  const positions: NormalizedPosition[] = rows.map((row) => {
    const netQty = num(row.qty);
    const buyAmt = num(row.buyAmt);
    const sellAmt = num(row.sellAmt);
    const flBuyQty = num(row.flBuyQty);
    const flSellQty = num(row.flSellQty);
    const multiplier = num(row.multiplier) || 1;
    const genNum = num(row.genNum) || 1;
    const genDen = num(row.genDen) || 1;
    const prcNum = num(row.prcNum) || 1;
    const prcDen = num(row.prcDen) || 1;
    const scale = multiplier * (genNum / genDen) * (prcNum / prcDen);

    const buyAvg = flBuyQty > 0 ? buyAmt / (flBuyQty * scale) : 0;
    const sellAvg = flSellQty > 0 ? sellAmt / (flSellQty * scale) : 0;
    const avgPrice = netQty > 0 ? buyAvg : netQty < 0 ? sellAvg : 0;

    const token = String(row.tok ?? "");
    const ltp = ltpByToken[token];
    const pnl = ltp !== undefined ? sellAmt - buyAmt + netQty * ltp * scale : null;

    return {
      symbol: String(row.trdSym ?? row.sym ?? ""),
      tradingSymbol: String(row.trdSym ?? ""),
      exchangeSegment: String(row.exSeg ?? ""),
      token,
      product: String(row.prod ?? ""),
      netQty,
      avgPrice,
      ltp: ltp ?? null,
      pnl,
    };
  });

  return positions.filter((p) => p.netQty !== 0);
}

export function normalizeHoldings(raw: unknown): NormalizedHolding[] {
  const rows = (raw as { data?: Record<string, unknown>[] })?.data ?? [];
  return rows.map((row) => {
    const qty = num(row.quantity);
    const holdingCost = num(row.holdingCost);
    const mktValue = num(row.mktValue);
    const closingPrice = num(row.closingPrice);
    const ltp = qty > 0 ? mktValue / qty : closingPrice;
    const pnl = mktValue - holdingCost;

    return {
      symbol: String(row.displaySymbol ?? row.symbol ?? ""),
      exchangeSegment: String(row.exchangeSegment ?? ""),
      token: String(row.instrumentToken ?? ""),
      qty,
      avgCost: num(row.averagePrice),
      ltp,
      curValue: mktValue,
      pnl,
      pnlPercent: holdingCost > 0 ? (pnl / holdingCost) * 100 : 0,
      dayChangePercent: closingPrice > 0 ? ((ltp - closingPrice) / closingPrice) * 100 : null,
    };
  });
}

const ORDER_KIND_LABEL: Record<string, string> = {
  L: "LIMIT",
  MKT: "MARKET",
  SL: "SL",
  "SL-M": "SL-M",
};

function normalizeStatus(raw: string): OrderStatus {
  const s = raw.trim().toLowerCase();
  if (s === "complete" || s === "traded") return "COMPLETE";
  if (s === "open" || s === "confirm" || s === "replaced") return "OPEN";
  if (s === "cancelled") return "CANCELLED";
  if (s === "rejected") return "REJECTED";
  if (s === "trigger pending") return "TRIGGER PENDING";
  return "PENDING";
}

export function normalizeOrders(raw: unknown): NormalizedOrder[] {
  const rows = (raw as { data?: Record<string, unknown>[] })?.data ?? [];
  return rows.map((row) => ({
    id: String(row.nOrdNo ?? ""),
    time: String(row.ordEntTm ?? row.ordDtTm ?? ""),
    tradingSymbol: String(row.trdSym ?? row.sym ?? ""),
    exchangeSegment: String(row.exSeg ?? ""),
    side: row.trnsTp === "B" ? "BUY" : "SELL",
    product: String(row.prod ?? ""),
    kind: ORDER_KIND_LABEL[String(row.prcTp)] ?? String(row.prcTp ?? ""),
    qty: num(row.qty),
    filledQty: num(row.fldQty),
    price: num(row.prc),
    avgPrice: num(row.avgPrc),
    triggerPrice: num(row.trgPrc) > 0 ? num(row.trgPrc) : undefined,
    status: normalizeStatus(String(row.ordSt ?? row.stat ?? "")),
    rejectionReason: row.rejRsn && row.rejRsn !== "--" ? String(row.rejRsn) : undefined,
    isAMO: String(row.ordGenTp ?? "").toUpperCase() === "AMO",
  }));
}

export function normalizeTrades(raw: unknown): NormalizedTrade[] {
  const rows = (raw as { data?: Record<string, unknown>[] })?.data ?? [];
  return rows.map((row) => ({
    id: String(row.nOrdNo ?? ""),
    time: String(row.exTm ?? row.flDt ?? ""),
    tradingSymbol: String(row.trdSym ?? row.sym ?? ""),
    exchangeSegment: String(row.exSeg ?? ""),
    side: row.trnsTp === "B" ? "BUY" : "SELL",
    product: String(row.prod ?? ""),
    kind: ORDER_KIND_LABEL[String(row.prcTp)] ?? String(row.prcTp ?? ""),
    qty: num(row.qty),
    filledQty: num(row.fldQty),
    avgPrice: num(row.avgPrc),
  }));
}

export function normalizeMargin(raw: unknown): NormalizedMargin {
  const data = raw as Record<string, unknown>;
  return {
    orderMargin: num(data?.ordMrgn),
    requiredMargin: num(data?.reqdMrgn),
    marginUsed: num(data?.mrgnUsd),
    totalMarginUsed: num(data?.totMrgnUsd),
    availableMargin: num(data?.avlCash),   // avlCash = total cash available
    afterOrderMargin: num(data?.avlMrgn),  // avlMrgn = remaining after this order
    availableCash: num(data?.avlCash),
    insufficientFunds: num(data?.insufFund),
    isValid: data?.rmsVldtd === "OK",
  };
}

export function normalizeFunds(raw: unknown): NormalizedFunds {
  const data = raw as Record<string, unknown>;
  return {
    availableMargin: num(data?.Net),
    marginUsed: num(data?.MarginUsed),
    collateral: num(data?.CollateralValue ?? data?.Collateral),
    payIn: num(data?.RmsPayInAmt),
    payOut: num(data?.RmsPayOutAmt),
  };
}
