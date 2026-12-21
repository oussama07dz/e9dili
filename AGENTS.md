# AGENTS.md — Development Guidelines for AI Agents & Developers
**Project**: Eqdili (اقضيلي) — On-Demand Local Services Marketplace for Algeria  
**Repository**: `e9dili`  
**Target Market**: Algeria (Pilot Launch: **Wilaya 07 - Biskra**, Scalable to all 58 Wilayas)

---

## 1. Project Mission & Core Business Rules

**Eqdili** connects Algerian households/businesses (**Customers**) with vetted local artisans (**Pros**), focusing initially on emergency home repairs:
1. **Plumbing & Heating** (*Plomberie & Chauffage*)
2. **Electrical Systems** (*Électricité Générale*)
3. **HVAC & Cooling** (*Climatisation & Froid*)
4. **Appliance Repair** (*Dépannage Électroménager*)

### Critical Business & Operational Invariants
* **Anti-Disintermediation / Anti-Leakage**: Over 90% of Algerian home repairs are settled in physical cash. We **never** charge a percentage fee on cash transactions. Monetization is handled through **Pro Credit Wallets (Pay-per-lead)** today; `SubscriptionTier` (`FREE`, `PRO_MONTHLY`, `PRO_ANNUAL`) and `SUBSCRIPTION_PAYMENT` exist in the schema and ranking logic boosts non-`FREE` tiers, while subscription billing endpoints are not yet implemented.
* **Customer Contact Privacy**: A customer's direct phone number is **strictly hidden** until the customer explicitly accepts an artisan's quote.
* **Quote Limit Cap**: A maximum of **3 to 4 artisans** can submit quotes per request. Once the cap is reached, the request status moves to `QUOTED` and rejects further quote bids to protect artisan lead conversion.
* **Geographic Expansion Invariant**: The MVP launches in **Wilaya 07 (Biskra)**. However, **NEVER** hardcode `wilaya_code === 7` in application business logic. All wilayas and communes exist in the database; whether a wilaya is available is controlled exclusively by the database column `wilayas.is_active` and `communes.is_active`.

---

## 2. Technology Stack & Architecture

| Layer | Technology | Key Details |
| :--- | :--- | :--- |
| **Backend API** | **NestJS 11 (TypeScript)** | Modular architecture, Express 5 adapter, strict DTO validation (`class-validator`), dependency injection, Swagger OpenAPI. |
| **Authentication** | **Dual-Mode JWT (NestJS Passport)** | Email/Phone + Password registration & login + 1-Click Google OAuth (GIS). |
| **Database & GIS** | **Supabase (PostgreSQL 17 + PostGIS)** | Managed locally via Supabase CLI (`supabase/config.toml`: Postgres on port `54322`, Studio on `54323`, API on `54321`) & cloud deployable. |
| **ORM & Migrations** | **Prisma ORM** | Type-safe queries with `previewFeatures = ["postgresqlExtensions"]`. |
| **Frontend / Mobile** | **Next.js 16 (App Router) + PWA** | Next.js `16.4.5`, React `19.3.0`, mobile-first responsive UI, installable service worker, Tailwind CSS v4 (`@tailwindcss/turbopack`), Lucide icons, custom UI components. |
| **Realtime Chat** | **Socket.io (`@nestjs/platform-socket.io`)** | In-app quote negotiation, live typing indicators, read receipts, and message attachments. |
| **Storage & Uploads** | **Supabase Storage REST + Local Dev** | Public media (`images`, `audio`) and signed private documents (KYC IDs, BaridiMob slips, devis PDFs). |
| **Payment Gateway** | **Chargily Pay v2 API** | Automated credit recharges via **Carte Edahabia** & **CIB** with HMAC SHA-256 webhook verification. |
| **Offline Payment** | **BaridiMob Slip Upload** | Manual receipt upload and admin verification workflow for unbanked artisans. |
| **Email & Notifications** | **Resend + Web Push API** | Resend handles password resets, onboarding emails, and receipts. Native Web Push handles instant mobile alerts. |

---

## 3. Repository Directory Structure

Agents should respect and maintain this directory layout:

```text
e9dili/
├── AGENTS.md                       # This developer and agent rulebook
├── E9DILI_FULL_PLAN.md             # Master product and architectural blueprint
├── gap-analysis.md                 # Implementation audit & gap analysis
├── README.md                       # Project overview & setup instructions
├── supabase/
│   └── config.toml                 # Local Supabase CLI config (Postgres 17 + Studio)
├── backend/                        # NestJS API
│   ├── prisma/
│   │   ├── schema.prisma           # Prisma schema with PostGIS extension
│   │   ├── migrations/             # Prisma SQL migrations
│   │   └── seed.ts                 # Seeds 58 Wilayas, 88 Communes, and Services
│   ├── src/
│   │   ├── common/                 # Guards, decorators, and utils (env, phone, intake, cookies)
│   │   ├── database/               # PrismaService and DatabaseModule
│   │   ├── modules/
│   │   │   ├── admin/              # KYC review, BaridiMob slip review, wilaya toggles, stats
│   │   │   ├── auth/               # Email/Phone + Google auth, JWT, password reset, profile
│   │   │   ├── billing/            # Chargily Pay v2 webhooks, credit wallet, BaridiMob slips
│   │   │   ├── catalog/            # Categories, services, JSONSchema questionnaires
│   │   │   ├── chat/               # Socket.io gateway (/chat) & chat REST endpoints
│   │   │   ├── geo/                # Wilayas & Communes endpoints (58 Wilayas)
│   │   │   ├── kyc/                # Biometric ID card verification submission & status
│   │   │   ├── matching/           # PostGIS spatial radius matching engine & leads feed
│   │   │   ├── notifications/      # Web Push (VAPID) & Resend email dispatcher
│   │   │   ├── pro/                # Artisan profile, services & coverage management
│   │   │   ├── quotes/             # Pro quote engine & quote acceptance (stores uploaded devisPdfUrl; no server PDF generator yet)
│   │   │   ├── requests/           # Customer service request lifecycle & completion
│   │   │   ├── reviews/            # Verified job reviews & ratings
│   │   │   └── uploads/            # Public media & HMAC-signed private document uploads
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── test/
│   │   └── e2e-simulation.ts       # End-to-end simulation script
│   ├── Dockerfile
│   └── package.json
├── frontend/                       # Next.js 16 App Router (PWA)
│   ├── AGENTS.md                   # Next.js 16 agent rules (auto-managed by next dev)
│   ├── public/
│   │   ├── manifest.json           # PWA installation manifest
│   │   ├── sw.js                   # Service worker for offline caching
│   │   └── icons/                  # 192x192 & 512x512 PWA icons
│   ├── src/
│   │   ├── middleware.ts           # JWT cookie verification & role/route guards
│   │   ├── app/
│   │   │   ├── [lang]/             # Dynamic i18n routing ('ar', 'fr', and 'en')
│   │   │   │   ├── layout.tsx      # Handles dir="rtl" ('ar') & dir="ltr" ('fr', 'en')
│   │   │   │   ├── page.tsx        # Homepage with service search
│   │   │   │   ├── auth/           # login, register, register/pro, reset-password
│   │   │   │   ├── profile/        # User account & requests overview
│   │   │   │   ├── request/        # Dynamic intake wizard ([slug]) & tracking (track/[id])
│   │   │   │   ├── pro/            # Artisan dashboard, profile, and wallet
│   │   │   │   ├── chat/           # Realtime messaging list & [roomId] view
│   │   │   │   └── admin/          # KYC approvals, BaridiMob slips & wilaya toggles
│   │   │   └── api/
│   │   │       └── auth/session/   # Next.js session cookie bridge route
│   │   ├── components/             # Custom Tailwind UI components, shells, guards, modals
│   │   ├── hooks/                  # useAudioRecorder, useGoogleSignIn, usePwaInstall, useSocket
│   │   ├── lib/                    # API client, catalog helpers, translations (ar/fr/en)
│   │   └── types/                  # TypeScript declarations (e.g. google.d.ts)
│   └── package.json
└── data/                           # Algeria Geographical Datasets
    ├── algeria_wilayas.json        # 58 Wilayas with Arabic/French names & active flags
    └── algeria_communes.json       # 88 Communes (27 in Biskra; sample coverage for other wilayas)
```

---

## 4. Coding & Architecture Invariants for Agents

### 4.1. PostGIS Spatial Invariants (Crucial)
1. **Coordinate Order**: In PostgreSQL/PostGIS, the function `ST_MakePoint(longitude, latitude)` requires **Longitude FIRST**, then **Latitude**. (Format: `ST_MakePoint(lng, lat)`). Passing latitude first will invert coordinates into the Indian Ocean or Antarctica!
2. **Spatial SRID**: Always use **SRID 4326** cast to `geography` for distance calculations in meters:
   ```sql
   ST_DWithin(
     ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
     ST_SetSRID(ST_MakePoint(r.longitude, r.latitude), 4326)::geography,
     p.coverage_radius_km * 1000
   )
   ```
3. **Spatial Matching Logic**: An artisan matches a request if:
   * The artisan explicitly selected the commune in `pro_commune_coverage`, **OR**
   * The distance between the artisan's base location and the request location is $\le$ `pro.coverage_radius_km`.

### 4.2. Financial & Credit Ledger Invariants
1. **Atomic Transactions**: Never increment or decrement `wallet_balance_credits` without wrapping the update in a Prisma `$transaction` that simultaneously creates a `WalletTransaction` audit record.
2. **Double-Spend Prevention**: Always verify that `wallet_balance_credits >= lead_cost_credits` in the database transaction before confirming a quote submission.
3. **Idempotent Webhooks**: Chargily Pay webhooks must verify `chargily_checkout_id` before processing to guarantee payments are never credited twice.

### 4.3. Multilingual & RTL Rules
1. Every user-facing string must support **Algerian Arabic / Darija (`ar`)**, **French (`fr`)**, and **English (`en`)**.
2. When the active language is Arabic (`lang === 'ar'`), root elements must render `dir="rtl"` (and `dir="ltr"` for `fr` and `en`).
3. Support **Audio Memo Intake**: Customers can upload up to 30 seconds of audio recorded in spoken Algerian Darija (`audio/webm;codecs=opus` or `audio/mp4`).

### 4.4. Frontend UX & Non-Intrusive PWA Invariant
1. **Responsive First**: The platform must be 100% usable directly inside standard mobile browsers (Chrome, Safari) and desktop browsers with zero install requirements.
2. **Deferred PWA Install**: Never show an aggressive or immediate install prompt upon initial visit. Intercept the browser's `beforeinstallprompt` event and defer the install option until after the user logs in or requests it via their profile menu.

---

## 5. Development & Environment Workflows

### 5.1. Backend Setup & Run
```bash
# Navigate to backend
cd backend

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env
# Ensure DATABASE_URL, DIRECT_URL, CHARGILY_API_SECRET, JWT_SECRET are populated

# Apply Prisma migrations (with PostGIS extensions)
npx prisma migrate dev --name init

# Seed 58 Wilayas, 88 Communes (current dataset), and Home Maintenance Services
npm run seed

# Start development server
npm run start:dev
```

### 5.2. Frontend Setup & Run
```bash
# Navigate to frontend
cd frontend

# Install dependencies
npm install

# Start Next.js development server (listens on port 3001)
npm run dev
```

### 5.3. Testing Guidelines
* **Unit Tests**: Run `npm test` inside `/backend` for services, validation pipes, and spatial calculations.
* **E2E Tests**: Run `npm run test:e2e` to run [e2e-simulation.ts](backend/test/e2e-simulation.ts), which verifies:
  1. Customer creates an emergency HVAC request (`reparation-climatiseur`) in Biskra Ville with a Darija voice note.
  2. Matching engine locates the approved Chetma artisan within the 15 km coverage radius.
  3. Artisan quotes and pays 10 credits atomically from the wallet.
  4. Customer accepts the quote, phone contact is revealed, and Socket.io `/chat` + frontend routes respond properly.

---

## 6. Anti-Patterns to Avoid

* ❌ **Do NOT hardcode Wilaya 07**: Never write `where: { wilayaCode: 7 }` in core controllers or services. Query `wilayas.isActive = true` so activating Oran, Algiers, or Setif later requires zero code refactoring.
* ❌ **Do NOT store unnormalized phone numbers**: Always standardize Algerian mobile numbers into strict international E.164 format via `normalizeAlgerianPhone()` (`+213[567]XXXXXXXX`, e.g. `+213661234567`).
* ❌ **Do NOT ignore `frontend/AGENTS.md`**: Next.js 16 has breaking changes — check `frontend/node_modules/next/dist/docs/` before modifying frontend framework code.
* ❌ **Do NOT bypass KYC**: Artisans with `kyc_status != 'APPROVED'` must never be matched or dispatched customer leads.
* ❌ **Do NOT expose sensitive customer details in lead previews**: In the lead feed, only display the commune (e.g. "Biskra - Chetma"), problem category, photos, and voice note. Never display full name, exact street address, or phone number before quote acceptance.
