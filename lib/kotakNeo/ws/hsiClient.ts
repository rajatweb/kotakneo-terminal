/**
 * Order & Position Streaming API (HSI) client — confirmed against Kotak's
 * own "Order & Position Streaming API (WebSocket)" doc. Unlike HSM (market
 * data), this feed is plain JSON over a standard WebSocket — no custom
 * binary framing, so no vendored library needed here.
 *
 * The doc is explicit and unusual on one point: the initial connection
 * payload must be sent as a raw, non-JSON string — `JSON.stringify` on it is
 * wrong and the doc calls this out directly. Every message *received* after
 * that, including the connection ack, is normal JSON.
 */

export type HsiOrderUpdate = Record<string, string | number>;
export type HsiPositionUpdate = Record<string, string | number>;

const RECONNECT_BASE_MS = 3000;
const RECONNECT_MAX_MS = 30000;

/**
 * Maps the login response's `dataCenter` code to its HSI host. Mirrors
 * Kotak's own demo (connectHsi in their websocket sample bundle) — the new
 * streaming doc's own example (`wss://e21.kotaksecurities.com/realtime`)
 * matches this mapping, so it's used here in preference to hand-parsing the
 * doc's ambiguous `<baseurl>` placeholder.
 */
function resolveHsiUrl(dataCenter?: string): string {
  switch (dataCenter) {
    case "adc":
      return "wss://cis.kotaksecurities.com/realtime";
    case "e21":
      return "wss://e21.kotaksecurities.com/realtime";
    case "e22":
      return "wss://e22.kotaksecurities.com/realtime";
    case "e41":
      return "wss://e41.kotaksecurities.com/realtime";
    case "e43":
      return "wss://e43.kotaksecurities.com/realtime";
    default:
      return "wss://mis.kotaksecurities.com/realtime";
  }
}

export interface HsiConnection {
  onOrderUpdate(cb: (data: HsiOrderUpdate) => void): () => void;
  onPositionUpdate(cb: (data: HsiPositionUpdate) => void): () => void;
  close(): void;
}

export async function connectHsi(token: string, sid: string, dataCenter?: string): Promise<HsiConnection> {
  if (typeof window === "undefined") throw new Error("HSI client is browser-only");

  const url = resolveHsiUrl(dataCenter);
  const orderListeners = new Set<(data: HsiOrderUpdate) => void>();
  const positionListeners = new Set<(data: HsiPositionUpdate) => void>();

  let socket: WebSocket;
  let closedByUser = false;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  let resolveFirstOpen: (() => void) | null = null;
  const firstOpen = new Promise<void>((resolve) => {
    resolveFirstOpen = resolve;
  });

  const attach = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      reconnectAttempt = 0;
      // Per the doc: NOT JSON.stringify — a single raw string.
      socket.send(`{type:cn,Authorization:${token},Sid:${sid},src:WEB}`);
      resolveFirstOpen?.();
      resolveFirstOpen = null;
    };
    socket.onmessage = (event: MessageEvent<string>) => {
      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message || typeof message !== "object") return;
      const { type, data } = message as { type?: string; data?: unknown };
      if (type === "order" && data && typeof data === "object") {
        orderListeners.forEach((cb) => cb(data as HsiOrderUpdate));
      } else if (type === "position" && data && typeof data === "object") {
        positionListeners.forEach((cb) => cb(data as HsiPositionUpdate));
      }
      // type === "cn" is the connection ack — nothing to do with it.
    };
    socket.onclose = () => {
      if (closedByUser) return;
      const delay = Math.min(RECONNECT_BASE_MS * 2 ** reconnectAttempt, RECONNECT_MAX_MS);
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(attach, delay);
    };
    socket.onerror = () => {
      // The underlying WebSocket fires close right after error — reconnect is handled there.
    };
  };

  attach();
  await firstOpen;

  return {
    onOrderUpdate(cb) {
      orderListeners.add(cb);
      return () => orderListeners.delete(cb);
    },
    onPositionUpdate(cb) {
      positionListeners.add(cb);
      return () => positionListeners.delete(cb);
    },
    close() {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket.close();
    },
  };
}
