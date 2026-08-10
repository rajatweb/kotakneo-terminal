import { NextRequest, NextResponse } from "next/server";
import { totpValidate } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { clearPendingSession, getPendingSession, setSession } from "@/lib/kotakNeo/session";

export async function POST(req: NextRequest) {
  try {
    const { mpin } = await req.json();
    if (!mpin) {
      return NextResponse.json({ error: "mpin is required" }, { status: 400 });
    }

    const pending = await getPendingSession();
    if (!pending) {
      return NextResponse.json(
        { error: "Login session expired. Start over from the mobile number step." },
        { status: 401 }
      );
    }

    const session = await totpValidate(pending, mpin);
    await setSession(session);
    await clearPendingSession();

    return NextResponse.json({ ok: true, greetingName: session.greetingName, ucc: session.ucc });
  } catch (error) {
    return jsonError(error, 401);
  }
}
