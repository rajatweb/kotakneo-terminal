import { NextRequest, NextResponse } from "next/server";
import { orderBook, placeOrder } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";
import type { PlaceOrderParams } from "@/lib/kotakNeo/types";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  try {
    const data = await orderBook(session);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  try {
    const params = (await req.json()) as PlaceOrderParams;
    const data = await placeOrder(session, params);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error, 400);
  }
}
