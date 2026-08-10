import { NextRequest, NextResponse } from "next/server";
import { checkMargin } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";
import type { CheckMarginParams } from "@/lib/kotakNeo/types";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  try {
    const params = (await req.json()) as CheckMarginParams;
    const data = await checkMargin(session, params);
    return NextResponse.json(data);
  } catch (error) {
    return jsonError(error, 400);
  }
}
