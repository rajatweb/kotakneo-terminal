import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE = "kn_session";
const PROTECTED_PREFIXES = ["/watchlist", "/positions", "/holdings", "/orders", "/funds"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (!isProtected) return NextResponse.next();

  const hasSession = req.cookies.has(SESSION_COOKIE);
  if (!hasSession) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/watchlist/:path*", "/positions/:path*", "/holdings/:path*", "/orders/:path*", "/funds/:path*"],
};
