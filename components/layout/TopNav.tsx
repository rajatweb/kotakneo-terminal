"use client";

import { ChevronDown, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchSession, logout } from "@/lib/kotakApi";
import { useTradingStore } from "@/lib/store/useTradingStore";

const TABS = [
  { href: "/watchlist", label: "Watchlist" },
  { href: "/positions", label: "Positions" },
  { href: "/holdings", label: "Holdings" },
  { href: "/orders", label: "Orders" },
  { href: "/funds", label: "Funds" },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export default function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [profile, setProfile] = useState<{ greetingName?: string; ucc?: string } | null>(null);

  const { tradingMode } = useTradingStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    fetchSession()
      .then((session) => {
        if (session.loggedIn) setProfile({ greetingName: session.greetingName, ucc: session.ucc });
      })
      .catch(() => {});
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  const displayName = profile?.greetingName || profile?.ucc || "Account";

  return (
    <header className="relative z-10 flex h-[52px] shrink-0 items-center border-b border-kite-border bg-white px-4">
      <div className="flex items-center gap-2 pr-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-kite-orange to-kite-orange-dark text-[13px] font-bold text-white shadow-sm">
          K
        </div>
        <span className="text-[14.5px] font-semibold tracking-tight text-kite-text">
          Kotak Neo
        </span>
      </div>

      <div className="mr-2 h-5 w-px bg-kite-border" />

      <nav className="flex h-full items-stretch gap-0.5">
        {TABS.map((tab) => {
          const isActive = pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex items-center rounded-md px-3 text-[13px] font-medium transition-colors ${
                isActive
                  ? "text-kite-blue"
                  : "text-kite-text-muted hover:bg-kite-surface-muted hover:text-kite-text"
              }`}
            >
              {tab.label}
              {isActive && (
                <span className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-kite-blue" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        {/* Active Mode Indicator Badge (Navigates to Settings) */}
        {mounted && (
          <button
            onClick={() => router.push("/funds")}
            title="Trading Mode Status (Configured in Settings)"
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold shadow-2xs transition-all cursor-pointer ${
              tradingMode === "PAPER"
                ? "bg-purple-100 text-purple-700 border border-purple-300 hover:bg-purple-200"
                : "bg-emerald-100 text-emerald-700 border border-emerald-300 hover:bg-emerald-200"
            }`}
          >
            <span className={`h-2 w-2 rounded-full animate-pulse ${tradingMode === "PAPER" ? "bg-purple-600" : "bg-emerald-600"}`} />
            {tradingMode === "PAPER" ? "PAPER MODE" : "REAL MODE"}
          </button>
        )}

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-kite-surface-muted"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-kite-blue to-kite-blue-dark text-[11px] font-semibold text-white shadow-sm ring-2 ring-white">
              {initials(displayName)}
            </div>
            <ChevronDown size={14} className="text-kite-text-muted" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-11 z-20 w-48 overflow-hidden rounded-lg border border-kite-border bg-white py-1 shadow-lg">
              <div className="border-b border-kite-border px-3.5 py-3">
                <p className="truncate text-[13px] font-medium text-kite-text">{displayName}</p>
                {profile?.ucc && <p className="text-[11px] text-kite-text-faint">{profile.ucc}</p>}
                {mounted && (
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-purple-600">
                    Mode: {tradingMode}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  router.push("/funds");
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13px] text-kite-text transition-colors hover:bg-kite-surface-muted"
              >
                <Settings size={14} /> Settings &amp; Mode
              </button>
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13px] text-kite-red transition-colors hover:bg-kite-surface-muted disabled:opacity-60"
              >
                <LogOut size={14} /> {loggingOut ? "Logging out…" : "Logout"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
