import { NextResponse } from "next/server";
import { tradeReport } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  try {
    const data = await tradeReport(session);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error);
  }
}
