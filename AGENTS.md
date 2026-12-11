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
* **Anti-Disintermediation / Anti-Leakage**: Over 90% of Algerian home repairs are settled in physical cash. We **never** charge a percentage fee on cash transactions. Monetization is handled through **Pro Credit Wallets (Pay-per-lead)** and **Eqdili Pro Subscriptions (SaaS)**.
* **Customer Contact Privacy**: A customer's direct phone number is **strictly hidden** until the customer explicitly accepts an artisan's quote.
* **Quote Limit Cap**: A maximum of **3 to 4 artisans** can submit quotes per request. Once the cap is reached, the request status moves to `QUOTED` and rejects further quote bids to protect artisan lead conversion.
* **Geographic Expansion Invariant**: The MVP launches in **Wilaya 07 (Biskra)**. However, **NEVER** hardcode `wilaya_code === 7` in application business logic. All wilayas and communes exist in the database; whether a wilaya is available is controlled exclusively by the database column `wilayas.is_active` and `communes.is_active`.

---

## 2. Technology Stack & Architecture

| Layer | Technology | Key Details |
| :--- | :--- | :--- |
| **Backend API** | **NestJS 10+ (TypeScript)** | Modular architecture, strict DTO validation (`class-validator`), dependency injection, Swagger OpenAPI. |
| **Authentication** | **Dual-Mode JWT (NestJS Passport)** | Email/Phone + Password registration & login + 1-Click Google OAuth (GIS). |
| **Database & GIS** | **Supabase (PostgreSQL 16 + PostGIS)** | Managed locally via Supabase CLI (pgAdmin accessible on port 54322) & cloud deployable. |
| **ORM & Migrations** | **Prisma ORM** | Type-safe queries with `previewFeatures = ["postgresqlExtensions"]`. |
| **Frontend / Mobile** | **Next.js 15 (App Router) + PWA** | Mobile-first responsive UI, installable service worker, Tailwind CSS, Shadcn UI, Lucide icons. |
| **Realtime Chat** | **Socket.io (`@nestjs/platform-socket.io`)** | In-app quote negotiation, live typing indicators, and message attachments. |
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
├── backend/                        # NestJS API
│   ├── prisma/
│   │   ├── schema.prisma           # Prisma schema with PostGIS extension
│   │   └── seed.ts                 # Seeds 58 Wilayas, 1541 Communes, and Services
│   ├── src/
│   │   ├── common/                 # Guards, decorators, DTOs, exception filters
│   │   ├── config/                 # Environment, Chargily, S3, Resend configs
│   │   ├── database/               # PrismaService and database transactions
│   │   ├── modules/
│   │   │   ├── auth/               # Email/Phone + Google auth, JWT, role guards
│   │   │   ├── geo/                # Wilayas & Communes endpoints (58 Wilayas)
│   │   │   ├── kyc/                # Biometric ID card verification pipeline
│   │   │   ├── catalog/            # Categories, services, JSONSchema questionnaires
│   │   │   ├── requests/           # Customer service request lifecycle
│   │   │   ├── matching/           # PostGIS spatial radius matching engine
│   │   │   ├── quotes/             # Pro quote engine & Devis PDF generator
│   │   │   ├── chat/               # Socket.io gateway & chat rooms
│   │   │   ├── reviews/            # Verified job reviews & ratings
│   │   │   ├── billing/            # Chargily Pay v2 webhooks & credit wallet
│   │   │   └── notifications/      # Web Push & Resend email dispatcher
│   │   ├── app.module.ts
│   │   └── main.ts
│   ├── test/                       # E2E and unit test suites
│   ├── Dockerfile
│   └── package.json
├── frontend/                       # Next.js 15 App Router (PWA)
│   ├── public/
│   │   ├── manifest.json           # PWA installation manifest
│   │   ├── sw.js                   # Service worker for offline caching
│   │   └── icons/                  # 192x192 & 512x512 PWA icons
│   ├── src/
│   │   ├── app/
│   │   │   ├── [lang]/             # Dynamic i18n routing ('ar' and 'fr')
│   │   │   │   ├── layout.tsx      # Handles dir="rtl" (Arabic) & dir="ltr" (French)
│   │   │   │   ├── page.tsx        # Homepage with service search
│   │   │   │   ├── request/        # Dynamic questionnaire intake wizard
│   │   │   │   ├── pro/            # Artisan dashboard (Leads, Quotes, Wallet)
│   │   │   │   ├── chat/           # Realtime messaging interface
│   │   │   │   └── admin/          # KYC approvals & wilaya activation toggles
│   │   │   └── api/
│   │   ├── components/             # Reusable UI widgets (Shadcn UI, Modals)
│   │   ├── hooks/                  # useAudioRecorder, useGeoLocation, useSocket
│   │   └── lib/                    # API client, Supabase client, utils
│   └── package.json
└── data/                           # Comprehensive Algeria Geographical Datasets
    ├── algeria_wilayas.json        # 58 Wilayas with Arabic/French names & coordinates
    └── algeria_communes.json       # 1,541 Communes with postal codes & coordinates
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
1. Every user-facing string must support both **Algerian Arabic / Darija** and **French**.
2. When the active language is Arabic (`lang === 'ar'`), root elements must render `dir="rtl"`.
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

# Seed 58 Wilayas, 1541 Communes, and Home Maintenance Services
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

# Start Next.js development server
npm run dev
```

### 5.3. Testing Guidelines
* **Unit Tests**: Run `npm test` inside `/backend` for services, validation pipes, and spatial calculations.
* **E2E Tests**: Run `npm run test:e2e` to verify the full flow:
  1. Customer creates emergency plumbing request in Biskra Ville with photos/audio.
  2. Matching engine locates eligible Biskra plumbers.
  3. Plumber quotes and pays 10 credits from wallet.
  4. Customer accepts quote and phone contact is revealed.

---

## 6. Anti-Patterns to Avoid

* ❌ **Do NOT hardcode Wilaya 07**: Never write `where: { wilayaCode: 7 }` in core controllers or services. Query `wilayas.isActive = true` so activating Oran, Algiers, or Setif later requires zero code refactoring.
* ❌ **Do NOT store plain text phone numbers**: Standardize Algerian phone numbers into international E.164 format: `+213XXXXXXXXX` (e.g. `+213661234567`).
* ❌ **Do NOT bypass KYC**: Artisans with `kyc_status != 'APPROVED'` must never be matched or dispatched customer leads.
* ❌ **Do NOT expose sensitive customer details in lead previews**: In the lead feed, only display the commune (e.g. "Biskra - Chetma"), problem category, photos, and voice note. Never display full name, exact street address, or phone number before quote acceptance.
