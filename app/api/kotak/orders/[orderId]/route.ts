import { NextResponse } from "next/server";
import { orderBookByOrderId } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";

export async function GET(_req: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { orderId } = await params;

  try {
    const data = await orderBookByOrderId(session, orderId);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}
