import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/kotakNeo/errors";
import { unifiedSearch, type SearchCategory } from "@/lib/kotakNeo/scripMaster";
import { getSession } from "@/lib/kotakNeo/session";

const VALID_CATEGORIES: SearchCategory[] = ["all", "stocks", "fo", "commodities"];

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const params = req.nextUrl.searchParams;
  const query = params.get("q");
  if (!query || query.trim().length === 0) {
    return NextResponse.json({ results: [] });
  }

  const categoryParam = params.get("category");
  const category: SearchCategory = VALID_CATEGORIES.includes(categoryParam as SearchCategory)
    ? (categoryParam as SearchCategory)
    : "all";

  try {
    const results = await unifiedSearch(session, { query, category, limit: 40 });
    return NextResponse.json({ results });
  } catch (error) {
    return jsonError(error);
  }
}
