"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent, type ReactNode } from "react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/watchlist";

  const [step, setStep] = useState<"login" | "mpin">("login");
  const [mobileNumber, setMobileNumber] = useState("+91");
  const [ucc, setUcc] = useState("");
  const [totp, setTotp] = useState("");
  const [mpin, setMpin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/kotak/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobileNumber, ucc, totp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      setStep("mpin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/kotak/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mpin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "MPIN verification failed");
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "MPIN verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-kite-surface-muted px-4">
      <div className="w-full max-w-sm rounded-xl border border-kite-border bg-white p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-kite-orange to-kite-orange-dark text-[14px] font-bold text-white shadow-sm">
            K
          </div>
          <span className="text-[16px] font-semibold tracking-tight text-kite-text">Kotak Neo</span>
        </div>

        {step === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <h1 className="text-[15px] font-semibold text-kite-text">Log in</h1>
              <p className="text-[12.5px] text-kite-text-muted">
                Enter your registered mobile number, UCC and the TOTP from your authenticator app.
              </p>
            </div>

            <Field label="Mobile number">
              <input
                required
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="+919999999999"
                className="w-full rounded-md border border-kite-border px-3 py-2 text-[13px] outline-none focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
              />
            </Field>

            <Field label="UCC (Client Code)">
              <input
                required
                value={ucc}
                onChange={(e) => setUcc(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="w-full rounded-md border border-kite-border px-3 py-2 text-[13px] outline-none focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
              />
            </Field>

            <Field label="TOTP code">
              <input
                required
                inputMode="numeric"
                value={totp}
                onChange={(e) => setTotp(e.target.value)}
                placeholder="123456"
                className="w-full rounded-md border border-kite-border px-3 py-2 text-[13px] tabular-nums outline-none focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
              />
            </Field>

            {error && <p className="text-[12.5px] text-kite-red">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-kite-blue py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-kite-blue-dark disabled:opacity-60"
            >
              {loading ? "Continuing…" : "Continue"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <h1 className="text-[15px] font-semibold text-kite-text">Enter MPIN</h1>
              <p className="text-[12.5px] text-kite-text-muted">
                Enter your Kotak Neo MPIN to complete login.
              </p>
            </div>

            <Field label="MPIN">
              <input
                required
                autoFocus
                type="password"
                inputMode="numeric"
                value={mpin}
                onChange={(e) => setMpin(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-md border border-kite-border px-3 py-2 text-[13px] tabular-nums outline-none focus:border-kite-blue focus:ring-2 focus:ring-kite-blue/15"
              />
            </Field>

            {error && <p className="text-[12.5px] text-kite-red">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-kite-blue py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-kite-blue-dark disabled:opacity-60"
            >
              {loading ? "Verifying…" : "Log in"}
            </button>

            <button
              type="button"
              onClick={() => setStep("login")}
              className="w-full text-center text-[12px] text-kite-text-muted hover:text-kite-text"
            >
              Back
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-kite-text-faint">{label}</span>
      {children}
    </label>
  );
}
