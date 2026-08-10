/**
 * Endpoint map. Auth/order/position/holdings/limits paths ported from the
 * official Kotak Neo Python SDK (github.com/Kotak-Neo/Kotak-neo-api-v2,
 * neo_api_client/settings.py, urls.py). The scrip-master path is taken from
 * Kotak's own "Instruments" reference doc, which corrected the SDK-derived
 * guess (see PATHS.scripMaster).
 */

export const TOTP_BASE_URL = "https://mis.kotaksecurities.com";
export const NAPI_BASE_URL = "https://gw-napi.kotaksecurities.com";

export const PATHS = {
  totpLogin: "login/1.0/tradeApiLogin",
  totpValidate: "login/1.0/tradeApiValidate",
  // Confirmed against Kotak's "Place/Modify/Cancel Order" API doc — no
  // "Orders/2.0/" prefix, unlike the SDK-derived guess (same class of bug
  // that caused the earlier scripMaster/quotes 404s).
  placeOrder: "quick/order/rule/ms/place",
  cancelOrder: "quick/order/cancel",
  modifyOrder: "quick/order/vr/modify",
  // Confirmed against Kotak's "Order Report APIs" doc — same "no Orders/2.0/
  // prefix" fix as place/modify/cancel above. Also: no `sId` query param on
  // any of the three (unlike the un-doc-confirmed GET calls further below).
  orderHistory: "quick/order/history",
  orderBook: "quick/user/orders",
  orderBookById: "quick/user/orders/{order_no}",
  tradeReport: "quick/user/trades",
  // Confirmed against Kotak's "Positions" API doc — same prefix fix.
  positions: "quick/user/positions",
  // Confirmed against Kotak's "Holdings" API doc — wrong prefix again
  // ("Portfolio/1.0/" doesn't belong; the real path is just portfolio/v1/...).
  holdings: "portfolio/v1/holdings",
  // Confirmed against Kotak's "Margins" API doc — same prefix fix.
  margin: "quick/user/check-margin",
  // Confirmed against Kotak's "Instruments" API doc — the SDK's settings.py
  // path ("Files/1.0/masterscrip/v2/file-paths") 404s against the real API.
  scripMaster: "script-details/1.0/masterscrip/file-paths",
  // Confirmed against Kotak's "Limits" API doc — same prefix fix.
  limits: "quick/user/limits",
  // Confirmed against Kotak's "Quotes" API doc — same host-family fix as
  // scripMaster; the SDK-derived "apim/quotes/1.0/..." path was wrong.
  quotesNeoSymbol: "script-details/1.0/quotes/neosymbol/{neo_symbols}/{quote_type}",
} as const;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Add it to .env.local — see .env.example.`
    );
  }
  return value;
}

export function getConsumerKey(): string {
  return requireEnv("KOTAK_CONSUMER_KEY");
}

export function getNeoFinKey(): string {
  return process.env.KOTAK_NEO_FIN_KEY || "neotradeapi";
}

/** Exchange segments accepted by the Kotak Neo API. */
export const EXCHANGE_SEGMENTS = ["nse_cm", "bse_cm", "nse_fo", "bse_fo", "cde_fo", "mcx_fo"] as const;
export type ExchangeSegment = (typeof EXCHANGE_SEGMENTS)[number];
