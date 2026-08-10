"use client";

export function LoadingState() {
  return (
    <div className="flex flex-1 items-center justify-center bg-kite-surface-muted">
      <p className="text-[13px] text-kite-text-muted">Loading…</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-kite-surface-muted">
      <p className="text-[13px] text-kite-red">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-md border border-kite-border bg-white px-3 py-1.5 text-[12.5px] font-medium text-kite-text hover:bg-kite-surface-muted"
        >
          Retry
        </button>
      )}
    </div>
  );
}
