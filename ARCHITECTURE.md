# Lucky Zone 247 — Admin Dashboard Architecture & Codeflow

## 1. System Overview

This project is a two-application full-stack operations platform:

- **Frontend (`frontend/`)**: Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4). Handles UI rendering, Dark/Light theming, client-side routing, and authenticated API calls (`credentials: "include"`). It never connects directly to PostgreSQL or Drizzle.
- **Backend (`backend/`)**: Node.js + Express 5 + TypeScript + Zod + Argon2id + Drizzle ORM. Owns all authentication, session persistence, RBAC enforcement, financial transactions, game engine state, and database access.
- **Database**: Neon Serverless PostgreSQL managed via Drizzle ORM schemas (`backend/src/db/schema/`) and SQL migrations (`backend/drizzle/`).

```
Browser (Next.js :3000)
   │  fetch(..., { credentials: "include" })
   ▼
Express API (:5000)
   ├── CORS (exact FRONTEND_URL origin, credentials: true)
   ├── cookie-parser + express.json (16kb limit)
   ├── Rate limiter (auth login & password reset)
   ├── requireAuth + requireRole("super") middleware
   ├── Zod request validators ──► Controllers ──► Services (DB transactions)
   ├── Non-blocking audit/ledger response hook (live server mode)
   ▼
Neon PostgreSQL (Drizzle ORM)
```

---

## 2. Directory Structure

### Backend (`backend/src/`)

| Layer | Directory / Key Files | Responsibility |
| :--- | :--- | :--- |
| Config & Entry | `config/env.ts`, `app.ts`, `server.ts` | Zod-validated environment config, Express app assembly, HTTP server & graceful shutdown |
| Database & Schema | `db/index.ts`, `db/schema/*.ts` | PostgreSQL pool + Drizzle schema (`auth`, `platform`, `command-center`, `withdrawals`, `coupons`, `ledger`) |
| Migrations & Seeds | `drizzle/0000`–`0011`, `db/seed.ts`, `db/seed-demo.ts`, `db/clear-demo.ts` | Versioned schema migrations, initial Super Admin seeder, demo dataset seeder/cleaner |
| Middleware | `middleware/auth.middleware.ts`, `rateLimit.middleware.ts`, `error.middleware.ts` | Cookie session lookup (`requireAuth`), role check (`requireRole`), rate limiting, centralized error handler |
| Utilities | `utils/crypto.ts`, `utils/cookies.ts`, `utils/audit-hook.ts` | Argon2id password hashing + SHA-256 token hashing, `HttpOnly` cookie flags, post-response audit/ledger hook |
| Validators | `validators/*.validator.ts` | Zod schemas for every request payload |
| Routes & Controllers | `routes/*.routes.ts`, `controllers/*.controller.ts` | HTTP routing, auth gating, Zod validation, status mapping |
| Services | `services/*.service.ts` | Domain business logic, repository interfaces, atomic Drizzle transactions |

### Frontend (`frontend/`)

| Layer | Directory / Key Files | Responsibility |
| :--- | :--- | :--- |
| App Shell | `app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/dashboard/page.tsx` | Fonts, Tailwind v4 Dark/Light design tokens, login route (`/`), dashboard route (`/dashboard`) |
| Auth & Theme | `components/ThemeProvider.tsx`, `ThemeToggle.tsx`, `AdminLoginClient.tsx`, `components/auth/*` | Session gate (`DashboardAuthGate`), active session check (`ActiveSessionBanner`), login & reset modal |
| API Clients | `lib/*.ts` (`auth`, `platform`, `command-center`, `result-control`, `results-winners`, `withdrawals`, `admins`, `players`, `coupons`, `ledger`, `game-engine`) | Typed HTTP clients (`fetch` with `credentials: "include"` and `cache: "no-store"`) |
| Dashboard Shell | `components/dashboard/shell/*` | Responsive sidebar (`nav-items.ts`, `DashboardSidebar`), live clock/schedule/pause header (`DashboardHeader`), modals (`PlatformControlsModals`), section switcher (`DashboardShell`) |
| Feature Panels | `components/dashboard/{command-center,result-control,results-winners,withdrawals,admins,players,coupons,ledger,game-engine}/*` | Modular feature panels and action modals |

---

## 3. Authentication & RBAC Flow

### Login & Session Lifecycle

1. User submits `{ userId, password, role, keepActive }` from `AdminLoginClient` to `POST /api/auth/login` (`lib/auth.ts`).
2. `auth.controller.ts` validates the payload with `loginSchema` and passes request IP/User-Agent metadata to `auth.service.ts`.
3. `auth.service.ts` queries `admins` by `userId`:
   - If missing or `!admin.isActive`, executes `verifyDummyPassword` (timing equalization) and returns `401`.
   - Verifies `password` against `admin.passwordHash` via Argon2id (`verifyPassword`).
   - Enforces `admin.role === input.role` from DB (`403` on mismatch).
4. Generates a 32-byte cryptographically random token (`generateOpaqueToken`), hashes it with SHA-256 (`hashToken`), stores only the hash in `admin_sessions` with expiry (`SESSION_SHORT_HOURS = 2` or `SESSION_LONG_HOURS = 8` when `keepActive = true`), and sets the raw token in an `HttpOnly` cookie (`AUTH_COOKIE_NAME`).
5. Subsequent requests run `createRequireAuth(authService.authenticateSession)`:
   - Extracts the cookie, hashes it with SHA-256, checks `admin_sessions` + `admins` (`revokedAt IS NULL`, `expiresAt > now`, `admin.isActive === true`), attaches `req.admin` and `req.authSession`, and refreshes `lastSeenAt` throttled at 60s.
6. `POST /api/auth/logout` revokes the session row (`revokedAt = now`) and clears the cookie.
7. `POST /api/auth/forgot-password` creates a hashed short-lived reset token in `password_reset_tokens` without enumerating `userId`; `POST /api/auth/reset-password` rotates the Argon2id hash and revokes all active sessions for that admin.

### Role-Based Access Control (Super Admin vs. Regional Admin)

- **Super Admin (`role = "super"`)**: Full platform access across all 9 sections, including the 4 `SA`-restricted modules (`Result Control`, `Withdrawals`, `Admin Management`, `Game Engine & Schedule`), global platform pause/resume, operating hours, and cross-admin ledger filtering.
- **Regional Admin (`role = "regional"`)**:
  - Frontend sidebar (`canAccessNavSection` in `nav-items.ts` & `DashboardSidebar`) and `DashboardShell` hide all `SA` sections and `Manage Live Results` / `Open Result Control` triggers.
  - Backend middlewares (`requireRole("super")`) return `403 Forbidden` if a Regional Admin calls any `SA` endpoint.
  - Shared modules enforce desk-level scoping:
    - `Player Management`: views/manages only assigned players; initial deposits and wallet credits atomically deduct from the Regional Admin's own `wallet_balance_inr`.
    - `Coupons Hub`: can generate & redeem `Player`-tier vouchers only (generation reserves voucher value from their regional wallet).
    - `Ledger & Audit Trail`: restricted to their own admin desk scope.

---

## 4. Module Codeflows

### 4.1 Header & Platform Controls (`/api/platform/*`)
- `DashboardHeader` polls `GET /api/platform/status` every 60s and displays the live IST clock, `OPEN` / `CLOSED` / `PAUSED` badge (calculated against `opening_time`, `closing_time`, and `timezone` in `platform_settings`), theme toggle, operator switch/sign-out menu, and Super Admin `PAUSE ALL` / `RESUME` button (`PATCH /api/platform/pause`).

### 4.2 Live Command Center (`/api/command-center`)
- `LiveCommandCenter` polls `GET /api/command-center?gameId=...` every 15s.
- `command-center.service.ts` loads active games, finds the active unfinalized round for the selected game, runs `computeRoundExposure` across `round_number_stakes` (`potentialPayoutInr = totalStakeInr * payoutMultiplier`, `houseNetInr = totalPoolInr - potentialPayoutInr`, risk classification `safe` / `moderate` / `high`), ranks top-3 house-safe numbers (`suggestions`), and summarizes `game_cashflow_buckets`.
- Clicking `Open Result Control` or any heatmap tile (Super Admin only) sets `resultControlContext` in `DashboardShell` and navigates directly to Result Control with the game & number pre-selected.

### 4.3 Result Control & House Protection (`/api/result-control/*`, Super Admin Only)
- `GET /api/result-control?gameId=...` computes real-time exposure, phase (`BETTING_OPEN_LOCKED`, `FINAL_COUNTDOWN`, `FINALIZED`), server-synced countdown seconds, and `Recent Round Results History`. If an active round reaches `00:00` (`closesAt <= now`), `result-control.service.ts` automatically executes `finalizeRoundAutoFallback` with the number that leaves the highest house profit (equal numbers share the draw; `games.fallback_strategy` is no longer read).
- `DEMO_MODE` (`.env`) decides how numbers are chosen. `true`: play credits only; the admin may pick the number, the player app says so, and withdrawals are refused. `false` (default): picks are refused and every result is a uniform random draw (`crypto.randomInt`).
- `GET /api/result-control/trends` returns each game's last 30 announced rounds for the area charts.
- `POST /api/result-control/pick` `{ gameId, roundId, winningNumber | null }` sets, changes or clears the pick until the result is announced (`bettingClosesAt + games.result_delay_seconds`). The round engine then finalizes the round and, in one transaction, pays every winning bet, records winners and writes the ledger. The next round opens for bets when betting closes on the running one (`nextRound` in the public feed); its own betting runs until a full betting time after that round's `closesAt`.
- Player app: `POST /api/player/login`, `GET /api/player/me`, `POST /api/player/bets`, `POST /api/player/logout` (Bearer token). `npm run db:setup-demo` sets the demo timings and creates the demo player.

### 4.4 Results & Winners (`/api/results-winners/*`)
- `GET /api/results-winners?gameId=...` returns live/latest status cards for all active games (`Lucky Dice`, `Lucky 36`, etc.) and declared round history (`All Games` or filtered by `gameId`), counting winners from `round_winners` (falling back to winning slot `round_number_stakes.bet_count`).
- `GET /api/results-winners/rounds/:roundId/winners` returns round summary + individual winning tickets from `round_winners` for the `View Winners` modal.

### 4.5 Player Withdrawal Requests (`/api/withdrawals/*`, Super Admin Only)
- `GET /api/withdrawals?status=...` returns queue items joined with `players` plus summary KPI counts (`requestedCount`, `pendingVerificationCount`, `completedCount`, `completedTotalInr`, `actionRequiredCount` synced to the sidebar badge).
- **Two-Step Settlement Flow**:
  1. `POST /api/withdrawals/:id/approve`: Validates `status === "REQUESTED"` and sufficient player wallet balance, generates a random 6-digit code, stores `hashToken(id + ":" + code)` in `secret_code_hash`, and transitions status to `PENDING_VERIFICATION` without deducting the wallet yet. (`devVerificationCode` preview is returned only when `NODE_ENV !== "production"`.)
  2. `POST /api/withdrawals/:id/verify-code`: Constant-time compares the submitted code (`crypto.timingSafeEqual`, max 5 attempts), then inside a Drizzle transaction atomically verifies `players.wallet_balance_inr >= amountInr`, deducts the wallet balance, marks `status = "COMPLETED"`, and clears `secret_code_hash`.
  3. `POST /api/withdrawals/:id/reject`: Moves `REQUESTED` or `PENDING_VERIFICATION` to `REJECTED` with an optional reason, leaving the player's wallet untouched.

- **Redeem codes** (cash out in the player app): `POST /api/player/cash-outs` takes the amount off the wallet and adds a row with `payout_method = "REDEEM_CODE"`, whose `request_code` is the code the player shows (one active code per player; `GET /api/player/cash-outs` lists them, `POST /api/player/cash-outs/cancel` gives the money back). In the queue, `POST /api/withdrawals/:id/pay` marks it paid (ledger + audit log) and `/reject` returns the amount to the wallet. Making and paying codes is refused when `DEMO_MODE=true`.

### 4.6 Admin Management (`/api/admins/*`, Super Admin Only)
- `GET /api/admins` lists Regional Admins (`role = "regional"`) with live `assignedPlayersCount` derived from `players` and `walletBalanceInr`.
- `POST /api/admins` creates a Regional Admin with Argon2id password hashing and initial wallet allocation (`409` on duplicate `userId`).
- `POST /api/admins/:id/top-up` credits a Regional Admin's `wallet_balance_inr` from unlimited Super Admin funds and logs `Admin Wallet Credit`.
- `POST /api/admins/:id/reset-password` rotates the Regional Admin's Argon2id password and revokes all of their active `admin_sessions`.
- `PATCH /api/admins/:id/status` toggles `isActive` (`Active` / `Suspended`) and immediately revokes active `admin_sessions` on suspension.
- `POST /api/admins/super/reset-password` verifies the current Super Admin password (`verifyPassword`), updates the hash, and revokes all *other* active Super Admin sessions (`ne(id, currentSessionId)`).

### 4.7 Player Management (`/api/players/*`)
- `GET /api/players` lists all players (Super Admin) or desk-assigned players (Regional Admin) alongside eligible `assignableAdmins`.
- `POST /api/players` provisions a player with `playerCode` (`User ID`), `name`, Argon2id `password_hash`, `assignedAdminId`, and `initialDepositInr` (deducted atomically from the Regional Admin's wallet when created by a Regional Admin).
- `POST /api/players/:id/credit`, `POST /api/players/:id/reset-password`, and `PATCH /api/players/:id/status` (`Ban` / `Unban`) enforce ownership and Regional Admin wallet bounds.

- **Cancelling bets**: `POST /api/player/bets/cancel` (`{ ids }`, the app's bet ids) deletes the bets, returns the stakes to the wallet and takes them off `round_number_stakes`, only while betting on their round is open.
- **Wallet requests**: players ask for credit from the app (`GET`/`POST /api/player/credit-requests`, `POST /api/player/credit-requests/cancel`), one open request each. Pending ones come with `GET /api/players` as `creditRequests`, scoped like the players. `POST /api/players/credit-requests/:id/approve` credits the wallet once (deducted from a Regional Admin's own wallet); `/decline` changes no money. Both write the audit log.

### 4.8 Coupons Hub (`/api/coupons/*`)
- `GET /api/coupons?status=...&q=...` computes summary KPIs (`totalCount`, `activeCount`, `redeemedCount`, `activeUnredeemedValueInr`, `redeemedVolumeInr`) and eligible redemption recipients.
- `POST /api/coupons` creates an `ACTIVE` single-use voucher (`Admin` or `Player` tier for Super Admin; `Player` tier with atomic wallet deduction for Regional Admin).
- `POST /api/coupons/:id/redeem` atomically marks `status = "REDEEMED"` and credits `valueInr` to the chosen active Regional Admin or Player wallet inside a DB transaction.

### 4.9 Financial Ledger & Audit Trail (`/api/ledger/*`)
- `GET /api/ledger?scope=...&q=...` aggregates `ledger_transactions` (`totalIncomingInr`, `totalOutgoingInr`, `netCalculatedInr`, `matchingCount`) and `audit_logs` filtered by admin scope and search query.
- `GET /api/ledger/export` streams an RFC-4180 CSV download with formula-injection neutralization.
- `audit-hook.ts` + `app.ts` append live ledger transactions and immutable audit logs after successful `2xx` mutations when running via `server.ts`.

### 4.10 Game Engine & Operating Schedule (`/api/game-engine/*`, Super Admin Only)
- `GET /api/game-engine` lists active configured games (`Lucky Dice`, `Lucky 36`, etc.) with rules, round codes, and `isPaused` status.
- Reuses `PATCH /api/platform/timing` for the `Daily Operating Window (IST)` card.
- `PATCH /api/game-engine/games/:id/rules` updates `payoutMultiplier`, `minBetInr`, and `maxBetInr`.
- `PATCH /api/game-engine/games/:id/status` toggles per-game `isPaused` (`ACTIVE` / `PAUSED`).
- `POST /api/game-engine/games` deploys a new game (Game 3 / Game 4+) along with its initial `LIVE` round and cashflow buckets inside a DB transaction.

---

## 5. Neon Database Schema & Migrations

14 PostgreSQL tables managed across `backend/src/db/schema/` and `backend/drizzle/0000`–`0011`:

- **Auth (`schema/auth.ts`)**: `admins` (includes `wallet_balance_inr`), `admin_sessions`, `password_reset_tokens`
- **Platform (`schema/platform.ts`)**: `platform_settings`
- **Games & Draws (`schema/command-center.ts`)**: `games` (includes `fallback_strategy`, `countdown_window_seconds`, `min_bet_inr`, `max_bet_inr`, `lots_per_round`, `is_paused`), `draw_rounds`, `round_number_stakes`, `game_cashflow_buckets`, `round_winners`
- **Players & Withdrawals (`schema/withdrawals.ts`)**: `players` (includes `password_hash`, `lifetime_bet_inr`, `lifetime_won_inr`, `assigned_admin_id`), `withdrawal_requests`
- **Wallet requests (`schema/credit-requests.ts`)**: `credit_requests` (migration `0013`)
- **Coupons (`schema/coupons.ts`)**: `coupons`
- **Audit & Finance (`schema/ledger.ts`)**: `ledger_transactions`, `audit_logs`

---

## 6. Environment Variables

### Backend (`backend/.env`)

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://<user>:<password>@<neon-host>/<db>?sslmode=verify-full
FRONTEND_URL=http://localhost:3000
AUTH_COOKIE_NAME=LuckyZone247_session
SESSION_SHORT_HOURS=2
SESSION_LONG_HOURS=8
RESET_TOKEN_TTL_MINUTES=30
```

### Frontend (`frontend/.env`)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

---

## 7. Running, Seeding & Verifying

### Apply Migrations & Seed Initial Super Admin

```powershell
cd backend
npm install
npm run db:migrate

# Create initial Super Admin (reads SEED_ADMIN_* env vars)
$env:SEED_ADMIN_USER_ID="SUPER-ROOT"
$env:SEED_ADMIN_NAME="Super Admin"
$env:SEED_ADMIN_PASSWORD="ReplaceWithStrongPassword123!"
$env:SEED_ADMIN_ROLE="super"
npm run db:seed

# Optional: populate demo games, rounds, stakes, players, withdrawals, coupons, ledger & audit history
npm run db:seed-demo

# Before production: remove demo records (preserves admins, sessions & platform_settings)
npm run db:clear-demo
```

### Run Development Servers

```powershell
# Terminal 1 (Backend on :5000)
cd backend; npm run dev

# Terminal 2 (Frontend on :3000)
cd frontend; npm run dev
```

### Verification Commands

```powershell
# Backend typecheck, build & 12 integration test suites
cd backend
npm run typecheck
npm run build
npm test

# Frontend typegen, TypeScript check, ESLint & production build
cd frontend
npx next typegen
npx tsc --noEmit
npm run lint
npm run build
```
