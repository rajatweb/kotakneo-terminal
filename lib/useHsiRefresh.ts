"use client";

import { useEffect, useRef } from "react";
import { fetchWsSession } from "@/lib/kotakApi";
import { connectHsi, type HsiConnection } from "@/lib/kotakNeo/ws/hsiClient";

const REFRESH_DEBOUNCE_MS = 500;

/**
 * Opens a page-scoped connection to the HSI order/position stream and calls
 * `onUpdate` (debounced) whenever a matching event arrives. Callers use this
 * to trigger a REST refetch rather than hand-merging the stream's partial
 * delta fields into already-normalized rows — simpler and reuses the
 * already-correct normalize*() logic.
 */
export function useHsiRefresh(eventType: "order" | "position", onUpdate: () => void) {
  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  useEffect(() => {
    let cancelled = false;
    let conn: HsiConnection | null = null;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleUpdate = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => onUpdateRef.current(), REFRESH_DEBOUNCE_MS);
    };

    (async () => {
      try {
        const { sid, token, dataCenter } = await fetchWsSession();
        if (cancelled) return;
        conn = await connectHsi(token, sid, dataCenter);
        if (cancelled) {
          conn.close();
          return;
        }
        if (eventType === "order") conn.onOrderUpdate(scheduleUpdate);
        else conn.onPositionUpdate(scheduleUpdate);
      } catch {
        // No live feed this session — the page's initial REST fetch + manual retry still work.
      }
    })();

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      conn?.close();
    };
  }, [eventType]);
}
