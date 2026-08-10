"use client";

import type { ExchangeSegment } from "@/lib/kotakNeo/config";
import type { SearchCategory, UnifiedSearchResult } from "@/lib/kotakNeo/scripMaster";
import type { CheckMarginParams, Instrument } from "@/lib/kotakNeo/types";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request to ${url} failed (${res.status})`);
  return data as T;
}

export function fetchSession() {
  return apiFetch<{ loggedIn: boolean; ucc?: string; greetingName?: string }>("/api/kotak/session");
}

export function logout() {
  return apiFetch<{ ok: true }>("/api/kotak/auth/logout", { method: "POST" });
}

export function searchInstruments(q: string, category: SearchCategory = "all") {
  const search = new URLSearchParams({ q, category });
  return apiFetch<{ results: UnifiedSearchResult[] }>(`/api/kotak/search?${search.toString()}`);
}

export function fetchWsSession() {
  return apiFetch<{ sid: string; token: string; dataCenter?: string }>("/api/kotak/ws-session");
}

export function fetchQuotes(tokens: { exchangeSegment: ExchangeSegment; instrumentToken: string }[]) {
  if (tokens.length === 0) return Promise.resolve({});
  const tokensParam = tokens.map((t) => `${t.exchangeSegment}:${t.instrumentToken}`).join(",");
  return apiFetch<unknown>(`/api/kotak/quotes?tokens=${encodeURIComponent(tokensParam)}&type=all`);
}

export function fetchPositions() {
  return apiFetch<unknown>("/api/kotak/positions");
}

export function fetchHoldings() {
  return apiFetch<unknown>("/api/kotak/holdings");
}

export function fetchOrderBook() {
  return apiFetch<unknown>("/api/kotak/orders");
}

export function fetchLimits() {
  return apiFetch<unknown>("/api/kotak/limits");
}

export function fetchInstrument(exchangeSegment: ExchangeSegment, token: string) {
  const search = new URLSearchParams({ exchangeSegment, token });
  return apiFetch<Instrument>(`/api/kotak/instrument?${search.toString()}`);
}

export function fetchOrderById(orderId: string) {
  return apiFetch<unknown>(`/api/kotak/orders/${encodeURIComponent(orderId)}`);
}

export function fetchOrderHistory(orderId: string) {
  return apiFetch<unknown>(`/api/kotak/orders/history?orderId=${encodeURIComponent(orderId)}`);
}

export function fetchTradeBook() {
  return apiFetch<unknown>("/api/kotak/orders/trades");
}

export function fetchMargin(body: CheckMarginParams) {
  return apiFetch<unknown>("/api/kotak/margin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function placeOrder(body: unknown) {
  return apiFetch<unknown>("/api/kotak/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function cancelOrder(orderId: string, amo: "YES" | "NO" = "NO") {
  return apiFetch<unknown>("/api/kotak/orders/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderId, amo }),
  });
}
