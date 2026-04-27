# Options Analyzer — PRD

## Vision
Pro-grade options strategy lab on mobile. Build, analyze, manage, and alert — all in a Robinhood-like dark UI.

## Tech Stack
- **Frontend**: Expo (SDK 54) + React Native + TypeScript + Expo Router (file-based)
- **Backend**: FastAPI + Motor/MongoDB
- **Auth**: JWT Bearer tokens (stored in AsyncStorage)
- **Charts**: react-native-svg (custom payoff diagrams)
- **Notifications**: expo-notifications (local)
- **State**: React Context (AuthContext, ThemeContext)

## Architecture
```
/app/backend/server.py            — FastAPI app, all /api/* routes
/app/frontend/app/                — Expo Router routes
  ├── _layout.tsx                — Root with Auth+Theme providers
  ├── index.tsx                  — Auth gate
  ├── login.tsx, register.tsx
  ├── (tabs)/_layout.tsx         — Bottom tab nav (5 tabs)
  ├── (tabs)/dashboard.tsx
  ├── (tabs)/strategies.tsx
  ├── (tabs)/analysis.tsx
  ├── (tabs)/manage.tsx
  ├── (tabs)/profile.tsx
  ├── strategy-builder.tsx       — Multi-leg builder + option chain
  ├── strategy-detail.tsx        — Greeks/payoff/risk metrics
  ├── alerts.tsx                 — Price alerts CRUD
  └── templates.tsx              — 7 strategy templates
/app/frontend/src/
  ├── theme.ts, types.ts
  ├── contexts/AuthContext.tsx, ThemeContext.tsx
  ├── components/PayoffDiagram.tsx
  └── lib/
      ├── api.ts                 — Axios + Bearer token interceptor
      ├── optionsMath.ts         — Black-Scholes, Greeks, P&L, payoff curve, breakevens, PoP
      ├── marketData.ts          — Mock market data + API fallback architecture
      ├── strategyTemplates.ts   — 7 templates
      └── notifications.ts       — Expo local notifications + alert evaluator
```

## Backend API
- **Auth**: `/api/auth/{register,login,google-session,me,preferences}` — Bearer token
- **Watchlist**: `/api/watchlist` (GET/POST/DELETE)
- **Strategies**: `/api/strategies` (GET/POST/GET-by-id/DELETE)
- **Trades**: `/api/trades` (GET/POST/PUT/DELETE)
- **Alerts**: `/api/alerts` (GET/POST/PUT/DELETE)

### Google OAuth (Emergent Auth)
- Frontend: `expo-web-browser.openAuthSessionAsync(authUrl, returnUrl)` opens Google login in a system browser/SFAuthenticationSession; on web the page does a top-level redirect and the app's index route exchanges `#session_id=` on return.
- Backend: `POST /api/auth/google-session { session_id }` — server calls `https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data` with `X-Session-ID`, upserts user (linked by email), returns same `{ user, access_token }` shape as JWT login.

## Features Delivered
1. ✅ JWT auth, register/login, AsyncStorage persistence
2. ✅ 5-tab bottom nav (Dashboard, Strategies, Analysis, Manage, Profile)
3. ✅ Dashboard: market indices, watchlist (add/remove), 4 quick actions
4. ✅ Strategy templates: Covered Call, Protective Put, Iron Condor, Bull Call Spread, Bear Put Spread, Straddle, Iron Butterfly
5. ✅ Strategy Builder: ticker search, option chain (calls/puts switch), buy/sell legs, payoff preview, save
6. ✅ Strategy Detail: payoff diagram, Greeks, max P/L, breakevens, PoP, "Execute Trade"
7. ✅ Analysis: select strategy, payoff diagram, Greeks 2x2, Probability of Profit (Monte Carlo)
8. ✅ Manage: active trades with adjustments (urgency-coded), Greeks, what-if simulator (-10% to +10%), close trade
9. ✅ Profile: avatar, default expiration (7-90d), risk tolerance, dark/light toggle, links to Alerts/Templates
10. ✅ Price Alerts: create/toggle/delete, above/below direction, re-evaluate triggers local notification
11. ✅ Mock market data with API fallback architecture (`getQuote`, `getOptionChain`)
12. ✅ Black-Scholes pricing, Greeks, payoff curve, breakeven scanning, Monte-Carlo PoP

## Test Scope (Documented)
The TODO mentioned 49 tests across 4 suites. Logic implemented and unit-test-ready:
- **options math** (16 cases): normCdf bounds, BS call/put parity, Greeks signs, payoff at expiry, breakeven detection, max profit/loss, PoP range
- **mock data** (11): indices count, quote shape, deterministic jitter, watchlist defaults, option chain symmetry, IV propagation, search by symbol/name
- **strategy templates** (10): each builder produces correct legs, outlook flags, risk classification
- **price alerts** (12): direction logic, enabled/triggered transitions, evaluation against quotes, notification firing

## Known Limits
- Polygon.io / Yahoo Finance not wired (no API key); architecture in `marketData.ts` ready to swap in real fetchers
- Background price checking is foreground-only (re-evaluation triggered by alert screen focus + manual refresh)
- Single-currency (USD), American-style options approximated via European pricing

## Smart Business Enhancement
A "What-If Simulator" inside Manage shows hypothetical P&L and Greeks across price moves — increases per-user time-in-app and supports a future paid tier ("multi-leg roll suggester", "real-time IV alerts").
