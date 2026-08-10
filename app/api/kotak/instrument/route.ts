import { NextRequest, NextResponse } from "next/server";
import type { ExchangeSegment } from "@/lib/kotakNeo/config";
import { jsonError } from "@/lib/kotakNeo/errors";
import { findInstrumentByToken } from "@/lib/kotakNeo/scripMaster";
import { getSession } from "@/lib/kotakNeo/session";

/**
 * Resolves authoritative scrip-master fields (lot size, tick size, etc.) for
 * a single already-known instrument — used to self-correct watchlist entries
 * persisted before those fields were captured (see WatchItem.lotSize).
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const exchangeSegment = req.nextUrl.searchParams.get("exchangeSegment") as ExchangeSegment | null;
  const token = req.nextUrl.searchParams.get("token");
  if (!exchangeSegment || !token) {
    return NextResponse.json({ error: "exchangeSegment and token query params are required" }, { status: 400 });
  }

  try {
    const instrument = await findInstrumentByToken(session, exchangeSegment, token);
    if (!instrument) return NextResponse.json({ error: "Instrument not found" }, { status: 404 });
    return NextResponse.json(instrument);
  } catch (error) {
    return jsonError(error);
  }
}
