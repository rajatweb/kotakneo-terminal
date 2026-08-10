/**
 * Thin wrapper around Kotak's own `hslib.js` (vendored verbatim at
 * /public/kotak-hslib.js — its binary frame protocol is dense bit-level
 * parsing, not something to hand-port). That file defines a global
 * `HSWebSocket` constructor once loaded as a plain <script>, matching
 * Kotak's own demo (public/kotak-hslib.js, demo.js). This module loads it
 * lazily, opens the HSM market-data feed, and exposes a small typed API for
 * subscribe/unsubscribe/tick-listening instead of the demo's DOM-bound glue.
 *
 * HSM only (no HSI/order-feed) — HSI uses a different, JSON-only protocol
 * and datacenter-specific host and was out of scope for this pass.
 */

interface HsmSocket {
  readyState: number;
  onopen: () => void;
  onclose: () => void;
  onerror: () => void;
  onmessage: (msg: string) => void;
  send: (json: string) => void;
  close: () => void;
}

/** Matches the underlying native WebSocket's readyState (HSWebSocket mirrors
 * it 1:1 via userSocket.readyState in hslib.js). */
const WS_OPEN = 1;

declare global {
  interface Window {
    HSWebSocket?: new (url: string) => HsmSocket;
  }
}

const HSM_URL = "wss://mlhsm.kotaksecurities.com";
const HSLIB_SRC = "/kotak-hslib.js";
const HEARTBEAT_MS = 30000;
const RECONNECT_MS = 3000;
const CHANNEL = 1;

let scriptLoadPromise: Promise<void> | null = null;

function loadHsLib(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("HSM client is browser-only"));
  }
  if (window.HSWebSocket) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = HSLIB_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load HSM client library"));
    document.head.appendChild(script);
  });
  return scriptLoadPromise;
}

export type HsmTickRow = Record<string, string>;

export interface HsmScripRef {
  exchangeSegment: string;
  token: string;
}

export interface HsmConnection {
  subscribeScrips(items: HsmScripRef[]): void;
  unsubscribeScrips(items: HsmScripRef[]): void;
  subscribeIndices(items: HsmScripRef[]): void;
  unsubscribeIndices(items: HsmScripRef[]): void;
  onTick(cb: (rows: HsmTickRow[]) => void): () => void;
  close(): void;
}

function joinScrips(items: HsmScripRef[]): string {
  return items.map((i) => `${i.exchangeSegment}|${i.token}`).join("&");
}

export async function connectHsm(token: string, sid: string): Promise<HsmConnection> {
  await loadHsLib();
  const Ctor = window.HSWebSocket;
  if (!Ctor) throw new Error("HSM client library did not initialize");

  const tickListeners = new Set<(rows: HsmTickRow[]) => void>();
  let socket: HsmSocket;
  let closedByUser = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  // send() throws synchronously (InvalidStateError) if the native WebSocket
  // isn't OPEN yet — e.g. a subscribe call landing while a reconnect is still
  // in flight. Silently drop rather than crash; the next reconnect + resync
  // recovers the subscription.
  const safeSend = (payload: unknown) => {
    if (socket.readyState !== WS_OPEN) return;
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // Socket transitioned out of OPEN between the check and the call — drop this frame.
    }
  };

  let resolveFirstOpen: (() => void) | null = null;
  const firstOpen = new Promise<void>((resolve) => {
    resolveFirstOpen = resolve;
  });

  const attach = () => {
    socket = new Ctor(HSM_URL);
    socket.onopen = () => {
      safeSend({ type: "cn", Authorization: token, Sid: sid });
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = setInterval(() => safeSend({ type: "ti", scrips: "" }), HEARTBEAT_MS);
      resolveFirstOpen?.();
      resolveFirstOpen = null;
    };
    socket.onmessage = (msg: string) => {
      let rows: unknown;
      try {
        rows = JSON.parse(msg);
      } catch {
        return;
      }
      if (!Array.isArray(rows)) return;
      // Tick payloads carry a `name` field ("sf"/"if"/"dp" feed type); control
      // acks (connect/subscribe/pause/resume confirmations) carry `type` instead.
      const ticks = rows.filter(
        (r): r is HsmTickRow => !!r && typeof r === "object" && "name" in r
      );
      if (ticks.length > 0) tickListeners.forEach((cb) => cb(ticks));
    };
    socket.onclose = () => {
      if (heartbeat) clearInterval(heartbeat);
      if (closedByUser) return;
      reconnectTimer = setTimeout(attach, RECONNECT_MS);
    };
    socket.onerror = () => {
      // The underlying WebSocket fires close right after error — reconnect is handled there.
    };
  };

  attach();
  await firstOpen;

  return {
    subscribeScrips(items) {
      if (items.length === 0) return;
      safeSend({ type: "mws", scrips: joinScrips(items), channelnum: CHANNEL });
    },
    unsubscribeScrips(items) {
      if (items.length === 0) return;
      safeSend({ type: "mwu", scrips: joinScrips(items), channelnum: CHANNEL });
    },
    subscribeIndices(items) {
      if (items.length === 0) return;
      safeSend({ type: "ifs", scrips: joinScrips(items), channelnum: CHANNEL });
    },
    unsubscribeIndices(items) {
      if (items.length === 0) return;
      safeSend({ type: "ifu", scrips: joinScrips(items), channelnum: CHANNEL });
    },
    onTick(cb) {
      tickListeners.add(cb);
      return () => tickListeners.delete(cb);
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (heartbeat) clearInterval(heartbeat);
      socket.close();
    },
  };
}
