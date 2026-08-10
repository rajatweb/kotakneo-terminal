Kotak Neo Terminal — a Kite-style trading UI backed by the real Kotak Neo Trade API.

## Getting started

1. Copy `.env.example` to `.env.local` and fill in `KOTAK_CONSUMER_KEY` (from
   the Kotak Neo app/web → Invest tab → Trade API card → Generate application).
2. Register TOTP for your account once, at
   [kotaksecurities.com/platform/kotak-neo-trade-api](https://www.kotaksecurities.com/platform/kotak-neo-trade-api/)
   → Register for Totp, if you haven't already.
3. Run the dev server:

```bash
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000) — you'll be redirected to `/login`.
   Log in with your registered mobile number, UCC, a TOTP code from your
   authenticator app, and then your MPIN.

## How it's wired to Kotak Neo

- `lib/kotakNeo/` — the connector: a server-only REST client (`client.ts`),
  session-cookie handling (`session.ts`), and scrip-master download/cache/search
  (`scripMaster.ts`) for instrument search including NIFTY/BANK NIFTY/SENSEX
  options. Ported from the official
  [Kotak-Neo/Kotak-neo-api-v2](https://github.com/Kotak-Neo/Kotak-neo-api-v2)
  Python SDK's documented endpoints and payload shapes.
- `app/api/kotak/` — Next.js route handlers that proxy to the connector.
  Credentials and session tokens never reach the browser — the client only
  ever talks to these same-origin routes.
- `middleware.ts` — redirects to `/login` for any dashboard route without a
  session cookie.
- Quotes are polled over REST every 5s (`components/providers/WatchlistProvider.tsx`).
  A WebSocket live feed exists in the upstream API (`wss://mlhsm.kotaksecurities.com`)
  but isn't wired up yet — it needs a persistent-connection server, not just
  request/response route handlers.
- The price chart in the watchlist view is a labelled placeholder — no
  historical-candle endpoint is documented upstream, so it isn't real data.

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [Kotak Neo API v2 SDK](https://github.com/Kotak-Neo/Kotak-neo-api-v2) (the reference this connector was ported from)
