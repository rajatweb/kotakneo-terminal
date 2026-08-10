import { NextRequest, NextResponse } from "next/server";
import { quotes } from "@/lib/kotakNeo/client";
import type { ExchangeSegment } from "@/lib/kotakNeo/config";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";
import type { QuoteInstrumentToken } from "@/lib/kotakNeo/types";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const tokensParam = req.nextUrl.searchParams.get("tokens");
  const quoteType = (req.nextUrl.searchParams.get("type") ?? "all") as Parameters<typeof quotes>[2];
  if (!tokensParam) {
    return NextResponse.json({ error: "tokens query param is required" }, { status: 400 });
  }

  const instrumentTokens: QuoteInstrumentToken[] = tokensParam.split(",").map((pair) => {
    const [exchangeSegment, instrumentToken] = pair.split(":");
    return { exchangeSegment: exchangeSegment as ExchangeSegment, instrumentToken };
  });

  try {
    const data = await quotes(session, instrumentTokens, quoteType);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}
