import { NextResponse } from "next/server";
import { holdings, KotakApiError } from "@/lib/kotakNeo/client";
import { jsonError } from "@/lib/kotakNeo/errors";
import { getSession } from "@/lib/kotakNeo/session";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  try {
    const data = await holdings(session);
    return NextResponse.json(data);
  } catch (error) {
    // An empty portfolio comes back as a 424 with a custom
    // {error: [{code, message}]} body ("No holdings found for this
    // client ...") instead of 200 + {data: []} — that's a valid empty
    // state, not a real error, so surface it as one.
    if (error instanceof KotakApiError && error.status === 424) {
      return NextResponse.json({ data: [] });
    }
    return jsonError(error);
  }
}
