import type { ExchangeSegment } from "./config";

/** What we persist server-side (httpOnly cookie) once login completes. */
export interface KotakSession {
  sid: string;
  authToken: string;
  rid: string;
  serverId: string;
  dataCenter?: string;
  ucc?: string;
  greetingName?: string;
  /**
   * Per-account API base URL returned by totp_validate. The official SDK
   * (neo_utility.py's get_domain()) routes every authenticated call through
   * this rather than a fixed host — Kotak apparently assigns accounts to
   * different data-center gateways. Falls back to a fixed host if absent.
   */
  baseUrl?: string;
}

/** Intermediate state between totp_login and totp_validate. */
export interface KotakPendingSession {
  sid: string;
  viewToken: string;
  mobileNumber: string;
  ucc: string;
}

export interface TotpLoginData {
  token: string;
  sid: string;
  rid: string;
  hsServerId: string;
  ucc: string;
  greetingName: string;
  dataCenter: string;
  status: string;
  baseUrl?: string;
}

export type TotpValidateData = TotpLoginData;

export interface PlaceOrderParams {
  exchangeSegment: ExchangeSegment;
  product: "NRML" | "CNC" | "MIS" | "CO" | "BO" | "MTF";
  price: string;
  orderType: "L" | "MKT" | "SL" | "SL-M";
  quantity: string;
  validity: "DAY" | "IOC" | "GTC" | "EOS" | "GTD";
  tradingSymbol: string;
  transactionType: "B" | "S";
  amo?: "YES" | "NO";
  disclosedQuantity?: string;
  triggerPrice?: string;
  tag?: string;
}

/**
 * Bracket/Cover Order fields from the "Margins" doc (slAbsOrTks, slVal, etc.)
 * are omitted — BO/CO were discontinued on Trade APIs since Apr 1, 2026, per
 * the Place Order doc's own note, and PlaceOrderParams.product doesn't offer
 * them either.
 */
export interface CheckMarginParams {
  exchangeSegment: ExchangeSegment;
  price: string;
  orderType: "L" | "MKT" | "SL" | "SL-M";
  product: string;
  quantity: string;
  instrumentToken: string;
  transactionType: "B" | "S";
}

export interface CancelOrderParams {
  orderId: string;
  amo?: "YES" | "NO";
  /** Mandatory when cancelling an AMO order, per the Cancel Order API doc. */
  tradingSymbol?: string;
}

export interface ModifyOrderParams {
  orderId: string;
  price: string;
  orderType: "L" | "MKT" | "SL" | "SL-M";
  quantity: string;
  validity: "DAY" | "IOC" | "GTC" | "EOS" | "GTD";
  instrumentToken: string;
  exchangeSegment: ExchangeSegment;
  product: string;
  tradingSymbol: string;
  transactionType: "B" | "S";
  triggerPrice?: string;
  disclosedQuantity?: string;
  filledQuantity?: string;
  amo?: "YES" | "NO";
}

/** A single normalized row from a scrip master CSV — see lib/kotakNeo/scripMaster.ts. */
export interface Instrument {
  token: string;
  tradingSymbol: string;
  symbolName: string;
  exchangeSegment: ExchangeSegment;
  instrumentType: string | null;
  optionType: "CE" | "PE" | null;
  expiry: string | null;
  strikePrice: number | null;
  lotSize: number;
  tickSize: number;
  isin: string | null;
}

export interface QuoteInstrumentToken {
  instrumentToken: string;
  exchangeSegment: ExchangeSegment;
}
