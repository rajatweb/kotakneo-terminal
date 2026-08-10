import { NextRequest, NextResponse } from "next/server";
import { orderHistory } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const orderId = req.nextUrl.searchParams.get("orderId");
  if (!orderId) return NextResponse.json({ error: "orderId query param is required" }, { status: 400 });

  try {
    const data = await orderHistory(session, orderId);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}
