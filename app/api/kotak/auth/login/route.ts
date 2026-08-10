import { NextRequest, NextResponse } from "next/server";
import { totpLogin } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { setPendingSession } from "@/lib/kotakNeo/session";

export async function POST(req: NextRequest) {
  try {
    const { mobileNumber, ucc, totp } = await req.json();
    if (!mobileNumber || !ucc || !totp) {
      return NextResponse.json(
        { error: "mobileNumber, ucc and totp are all required" },
        { status: 400 }
      );
    }

    const pending = await totpLogin(mobileNumber, ucc, totp);
    await setPendingSession(pending);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error, 401);
  }
}
