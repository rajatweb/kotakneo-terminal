import type { ReactNode } from "react";
import TopNav from "@/components/layout/TopNav";
import { WatchlistProvider } from "@/components/providers/WatchlistProvider";
import WatchlistPanel from "@/components/watchlist/WatchlistPanel";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-screen w-full flex-col bg-white overflow-hidden">
      <WatchlistProvider>
        <TopNav />
        <div className="flex flex-1 overflow-hidden">
          <WatchlistPanel />
          <main className="flex flex-1 flex-col overflow-hidden bg-kite-surface-muted">
            {children}
          </main>
        </div>
      </WatchlistProvider>
    </div>
  );
}
