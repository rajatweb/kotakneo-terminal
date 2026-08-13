import "server-only";
import { getConsumerKey, getNeoFinKey, NAPI_BASE_URL, PATHS, TOTP_BASE_URL } from "./config";
import type {
  CancelOrderParams,
  CheckMarginParams,
  KotakPendingSession,
  KotakSession,
  ModifyOrderParams,
  PlaceOrderParams,
  QuoteInstrumentToken,
  TotpLoginData,
  TotpValidateData,
} from "./types";

export class KotakApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
    public requestUrl?: string
  ) {
    super(message);
    this.name = "KotakApiError";
  }
}

/**
 * Faithful port of neo_api_client/rest.py's RESTClientObject.request().
 * Form-urlencoded bodies are wrapped as a single `jData` field containing the
 * JSON-stringified payload — this is exactly what the Kotak gateway expects,
 * not a convention of ours.
 */
async function request(
  url: string,
  options: {
    method: "GET" | "POST";
    headers: Record<string, string | undefined>;
    query?: Record<string, string | undefined>;
    jsonBody?: Record<string, unknown>;
    formBody?: Record<string, unknown>;
  }
): Promise<unknown> {
  const finalUrl = new URL(url);
  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) finalUrl.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(options.headers)) {
    if (value !== undefined) headers[key] = value;
  }

  let body: string | undefined;
  if (options.jsonBody) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.jsonBody);
  } else if (options.formBody) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams({ jData: JSON.stringify(options.formBody) }).toString();
  }

  const res = await fetch(finalUrl.toString(), {
    method: options.method,
    headers,
    body,
    cache: "no-store",
  });

  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    // Non-JSON response — surfaced as-is via KotakApiError below when !ok.
  }

  const obj = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  const apiErrMsg = obj ? (obj.emsg || obj.errMsg || obj.message || obj.rejRsn) : null;
  const apiStCode = obj ? Number(obj.stCode) : undefined;
  const isKotakNotOk = obj && (obj.stat === "Not_Ok" || (obj.stat !== undefined && obj.stat !== "Ok"));

  if (!res.ok) {
    const errorMsg = typeof apiErrMsg === "string" && apiErrMsg.trim()
      ? apiErrMsg
      : `Kotak Neo API request failed (${res.status})`;
    const status = apiStCode && apiStCode >= 400 && apiStCode < 600 ? apiStCode : res.status;
    throw new KotakApiError(errorMsg, status, parsed, finalUrl.toString());
  }

  if (isKotakNotOk) {
    const errorMsg = typeof apiErrMsg === "string" && apiErrMsg.trim()
      ? apiErrMsg
      : "Kotak Neo API operation failed";
    const status = apiStCode && apiStCode >= 400 && apiStCode < 600 ? apiStCode : 400;
    throw new KotakApiError(errorMsg, status, parsed, finalUrl.toString());
  }

  return parsed;
}

// ---------------------------------------------------------------------------
// Auth: TOTP login (2-step) — session_init/oauth2 password flow is not
// implemented since the official SDK's v2 README documents TOTP as the
// primary flow. See docs/Totp_login.md and docs/Totp_validate.md upstream.
// ---------------------------------------------------------------------------

export async function totpLogin(
  mobileNumber: string,
  ucc: string,
  totp: string
): Promise<KotakPendingSession> {
  const res = (await request(`${TOTP_BASE_URL}/${PATHS.totpLogin}`, {
    method: "POST",
    headers: {
      Authorization: getConsumerKey(),
      "neo-fin-key": getNeoFinKey(),
    },
    jsonBody: { mobileNumber, ucc, totp },
  })) as { data: TotpLoginData };

  return {
    sid: res.data.sid,
    viewToken: res.data.token,
    mobileNumber,
    ucc,
  };
}

export async function totpValidate(
  pending: KotakPendingSession,
  mpin: string
): Promise<KotakSession> {
  const res = (await request(`${TOTP_BASE_URL}/${PATHS.totpValidate}`, {
    method: "POST",
    headers: {
      Authorization: getConsumerKey(),
      sid: pending.sid,
      Auth: pending.viewToken,
      "neo-fin-key": getNeoFinKey(),
    },
    jsonBody: { mpin },
  })) as { data: TotpValidateData };

  return {
    sid: res.data.sid,
    authToken: res.data.token,
    rid: res.data.rid,
    serverId: res.data.hsServerId,
    dataCenter: res.data.dataCenter,
    ucc: res.data.ucc,
    greetingName: res.data.greetingName,
    baseUrl: res.data.baseUrl,
  };
}

// ---------------------------------------------------------------------------
// Session-authenticated calls (Sid/Auth headers).
// ---------------------------------------------------------------------------

function sessionHeaders(session: KotakSession) {
  return { Sid: session.sid, Auth: session.authToken };
}

/**
 * Every doc-confirmed endpoint (Place/Modify/Cancel Order, Order Report,
 * Margins, Positions, Holdings, Limits) requires these two extra headers
 * beyond the standard Sid/Auth session pair, and none of them take an `sId`
 * query param — the SDK-derived guess of adding one was wrong here too.
 */
function orderApiHeaders(session: KotakSession) {
  return { ...sessionHeaders(session), accept: "application/json", "neo-fin-key": getNeoFinKey() };
}

/**
 * Kotak assigns each account to a data-center-specific gateway, returned as
 * `baseUrl` in the login response (neo_utility.py's get_domain() routes
 * every authenticated call through it). Falls back to the general gateway
 * host if the login response didn't include one.
 */
function resolveBaseUrl(session: KotakSession): string {
  return session.baseUrl?.replace(/\/$/, "") || NAPI_BASE_URL;
}

export async function placeOrder(session: KotakSession, params: PlaceOrderParams) {
  return request(`${resolveBaseUrl(session)}/${PATHS.placeOrder}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: {
      am: params.amo ?? "NO",
      dq: params.disclosedQuantity ?? "0",
      es: params.exchangeSegment,
      mp: "0",
      pc: params.product,
      pf: "N",
      pr: params.price,
      pt: params.orderType,
      qt: params.quantity,
      rt: params.validity,
      tp: params.triggerPrice ?? "0",
      ts: params.tradingSymbol,
      tt: params.transactionType,
    },
  });
}

export async function cancelOrder(session: KotakSession, params: CancelOrderParams) {
  return request(`${resolveBaseUrl(session)}/${PATHS.cancelOrder}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: {
      am: params.amo ?? "NO",
      on: params.orderId,
      ts: params.tradingSymbol ?? "",
    },
  });
}

export async function modifyOrder(session: KotakSession, params: ModifyOrderParams) {
  return request(`${resolveBaseUrl(session)}/${PATHS.modifyOrder}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: {
      tk: params.instrumentToken ?? "",
      mp: "0",
      pc: params.product,
      dd: "NA",
      dq: params.disclosedQuantity ?? "0",
      vd: params.validity,
      ts: params.tradingSymbol,
      tt: params.transactionType,
      pr: params.price,
      tp: params.triggerPrice ?? "0",
      qt: params.quantity,
      no: params.orderId,
      es: params.exchangeSegment,
      os: "NEOTRADEAPI",
    },
  });
}

export async function orderBook(session: KotakSession) {
  return request(`${resolveBaseUrl(session)}/${PATHS.orderBook}`, {
    method: "GET",
    headers: orderApiHeaders(session),
  });
}

export async function orderBookByOrderId(session: KotakSession, orderId: string) {
  const path = PATHS.orderBookById.replace("{order_no}", orderId);
  return request(`${resolveBaseUrl(session)}/${path}`, {
    method: "GET",
    headers: orderApiHeaders(session),
  });
}

export async function orderHistory(session: KotakSession, orderId: string) {
  return request(`${resolveBaseUrl(session)}/${PATHS.orderHistory}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: { nOrdNo: orderId },
  });
}

export async function tradeReport(session: KotakSession) {
  return request(`${resolveBaseUrl(session)}/${PATHS.tradeReport}`, {
    method: "GET",
    headers: orderApiHeaders(session),
  });
}

export async function checkMargin(session: KotakSession, params: CheckMarginParams) {
  return request(`${resolveBaseUrl(session)}/${PATHS.margin}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: {
      brkName: "KOTAK",
      brnchId: "ONLINE",
      exSeg: params.exchangeSegment,
      prc: params.price,
      prcTp: params.orderType,
      prod: params.product,
      qty: params.quantity,
      tok: params.instrumentToken,
      trnsTp: params.transactionType,
    },
  });
}

export async function positions(session: KotakSession) {
  return request(`${resolveBaseUrl(session)}/${PATHS.positions}`, {
    method: "GET",
    headers: orderApiHeaders(session),
  });
}

export async function holdings(session: KotakSession) {
  return request(`${resolveBaseUrl(session)}/${PATHS.holdings}`, {
    method: "GET",
    headers: orderApiHeaders(session),
  });
}

export async function limits(
  session: KotakSession,
  params: { segment?: string; exchange?: string; product?: string } = {}
) {
  return request(`${resolveBaseUrl(session)}/${PATHS.limits}`, {
    method: "POST",
    headers: orderApiHeaders(session),
    formBody: {
      seg: params.segment ?? "ALL",
      exch: params.exchange ?? "ALL",
      prod: params.product ?? "ALL",
    },
  });
}

// ---------------------------------------------------------------------------
// Consumer-key-authenticated calls (Authorization: <consumer key> only, no
// Sid/Auth headers needed) — but per the official SDK these still route
// through the account's assigned base URL, not a fixed host, so a session
// is required here too even though only its baseUrl is actually used.
// ---------------------------------------------------------------------------

export async function scripMasterFilePaths(session: KotakSession): Promise<{ filesPaths: string[] }> {
  const res = (await request(`${resolveBaseUrl(session)}/${PATHS.scripMaster}`, {
    method: "GET",
    headers: { Authorization: getConsumerKey() },
  })) as { data: { filesPaths: string[] } };
  return res.data;
}

export async function quotes(
  session: KotakSession,
  instrumentTokens: QuoteInstrumentToken[],
  quoteType:
    | "all"
    | "depth"
    | "ohlc"
    | "ltp"
    | "oi"
    | "52W"
    | "circuit_limits"
    | "scrip_details" = "all"
) {
  // Per Kotak's "Quotes" doc: queries are "exchSeg|instrument", comma-
  // separated (e.g. "nse_cm|Nifty 50,nse_cm|Nifty Bank" — index names are
  // the literal case-sensitive value, not a numeric token). The doc's own
  // curl example sends "|" and "," unencoded in the path, so we don't
  // encodeURIComponent the whole thing — the URL constructor in request()
  // still percent-encodes what actually needs it (e.g. spaces).
  const neoSymbols = instrumentTokens
    .map((t) => `${t.exchangeSegment}|${t.instrumentToken}`)
    .join(",");
  const path = PATHS.quotesNeoSymbol
    .replace("{neo_symbols}", neoSymbols)
    .replace("{quote_type}", quoteType);

  return request(`${resolveBaseUrl(session)}/${path}`, {
    method: "GET",
    headers: { Authorization: getConsumerKey(), "Content-Type": "application/json" },
  });
}
