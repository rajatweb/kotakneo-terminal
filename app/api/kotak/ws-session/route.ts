import { NextResponse } from "next/server";
import { getSession } from "@/lib/kotakNeo/session";

/**
 * Hands the browser just enough to open the HSM market-data WebSocket
 * directly (per Kotak's own browser-based demo — the connection is meant to
 * be opened client-side). This is the live session's sid/token/dataCenter,
 * not the permanent consumer key, but it is live trading-session material —
 * keep this route's response as narrow as this.
 */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  return NextResponse.json({
    sid: session.sid,
    token: session.authToken,
    dataCenter: session.dataCenter,
  });
}
