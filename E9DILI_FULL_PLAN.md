# Eqdili (اقضيلي) — Master Product Architecture & Implementation Plan
*The On-Demand Home & Local Services Marketplace Tailored for Algeria (Thumbtack for Algeria)*

---

## 1. Executive Summary & Value Proposition

**Eqdili** (اقضيلي) is a two-sided digital marketplace connecting Algerian households and businesses (**Customers**) with qualified, vetted local service professionals (**Pros / Artisans**), starting with high-urgency home maintenance:
* **Plumbing & Heating** (*Plomberie & Chauffage*)
* **Electrical Systems** (*Électricité Générale*)
* **HVAC & Cooling** (*Climatisation & Froid*)
* **Appliance Repair** (*Dépannage Électroménager*)

### Core Architectural Pillars
* **Frontend & Mobile**: **Next.js 15 (App Router) + Optional PWA** (Standard responsive website for desktop and mobile browsers; PWA install prompt is deferred and non-intrusive, only suggested after login or via user profile).
* **Backend API**: **NestJS (TypeScript)** modular API gateway and dispatch engine with WebSockets (`@nestjs/platform-socket.io`).
* **Database & GIS**: **Supabase (PostgreSQL 16 + PostGIS)** managed locally via **Supabase CLI** (accessible via pgAdmin and local Supabase Studio) and Prisma ORM for team synchronization and type-safe spatial indexing.
* **Dual Authentication**: Hybrid auth supporting both **Manual input** (Email/Phone + Password) and **1-Click Google Sign-In** with offline Supabase Auth for local development.
* **Pilot Wilaya**: Focused exclusively on **Wilaya 07 (Biskra)** for launch, with the database architecture and datasets pre-seeded for all **58 Wilayas** and **1,541 Communes** for instant one-click expansion.
* **Payment Rails**: **Chargily Pay v2** (**Carte Edahabia** & **CIB**) for Pro wallet credit packs, with manual BaridiMob slip upload reconciliation.
* **Transactional Emails**: **Resend** (integrated with Supabase Auth Custom SMTP) for password resets, welcome onboarding, lead alerts, and Chargily recharge receipts (3,000 free emails/month).

---

## 2. Algerian Market Realities & Strategic Moats

### 2.1. Cash Dominance & Disintermediation Defense
In Algeria, over 90% of home service transactions are paid in physical cash upon job completion. Attempting to take a percentage commission on completed cash jobs leads to platform leakage (the artisan and homeowner simply exchange phone numbers and bypass the platform).

**The Eqdili Solution: Hybrid Monetization**
1. **Pay-Per-Lead (Credit Wallet)**:
   * Homeowners post service requests for **free**.
   * Pros spend wallet credits (e.g., 10 credits = ~150 DZD) to send a custom price estimate (*Devis*) and unlock direct chat and phone contact.
   * **Fair Play Cap**: A maximum of **3 to 4 pros** can submit quotes per request, ensuring high conversion rates for participating artisans.
2. **"Eqdili Pro" Monthly Subscription (Freemium SaaS)**:
   * Fixed monthly fee (e.g. 2,500 DZD/mo) granting verified badges, priority alerts (5 minutes before free-tier pros), portfolio showcase, and a free bundle of monthly quote credits.
3. **Micro-SaaS for Artisans (*Devis Express*)**:
   * Free bilingual (Arabic/French) quote and invoice generator that artisans can export to PDF and share via WhatsApp in one click, keeping them engaged in the platform ecosystem.

### 2.2. Geographic Strategy: Focused Launch in Wilaya 07 (Biskra)
* **Wilaya 07 (Biskra - عاصمة الزيبان)**: Strategic regional hub characterized by extreme desert summer temperatures ($>45^\circ\text{C}$), generating non-negotiable, emergency demand for **HVAC / Climatisation & Froid** (split, multi-split, armoires, and cold rooms), water pumps (*moteurs d'eau / pompes immergées*), domestic plumbing, and electrical cooling equipment.
* **Artisan Liquidity in a Concentrated Market**: Launching in Biskra first allows Eqdili to achieve high artisan density, rapid response times, and strong word-of-mouth among local artisans and households before expanding.
* **Scalable 58-Wilaya Backbone**: All 58 wilayas and 1,541 communes are stored in the database from day one with coordinates, boundaries, and postal codes. Expanding to Algiers (16), Oran (31), Constantine (25), or Setif (19) requires simply toggling `is_active = true`.

### 2.3. Multilingual & Audio UX (Darija Voice Notes)
* Full support for **RTL (Arabic script & Darija)** and **LTR (French & English)**.
* **Darija Audio Memo**: In Algerian culture, many homeowners find it difficult to describe technical mechanical problems in written French or Standard Arabic. Eqdili allows customers to record a **30-second audio note in spoken Algerian Darija** to accompany their intake request.

### 2.4. Trust & 2-Tier KYC Pipeline
1. **Direct Contact Onboarding**: Direct entry of Algerian phone numbers (+213) with zero OTP barriers for fast signup.
2. **Tier 1 (Identity Verified — *Vérifié par Eqdili*)**: Manual verification of the Algerian Biometric National ID Card (*Carte Nationale d'Identité Biométrique*), extracting NIN and matching face photo.
3. **Tier 2 (Master Craftsman / Pro)**: Verification of official credentials:
   * *Carte d'Artisan* issued by the CAM (*Chambre de l'Artisanat et des Métiers*).
   * *Registre de Commerce* (RC) for established maintenance companies.
4. **Closed-Loop Reviews**: Only customers who initiated a verified request on Eqdili can leave a rating and review, completely eliminating competitor review manipulation.

---

## 3. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Frontend Layer (Next.js 15 PWA)"]
        UI["Customer Web & PWA Portal (RTL / LTR)"]
        PRO_UI["Pro Dashboard & Lead Dispatcher"]
        ADMIN["Admin KYC & Operations Console"]
        SW["Service Worker (Offline Cache & PWA Install)"]
    end

    subgraph API["Backend Layer (NestJS TypeScript)"]
        GW["REST API Gateway & Auth Guards"]
        WS["WebSocket Gateway (Realtime Quotes & Chat)"]
        DISPATCH["Spatial Dispatch Worker (BullMQ + Redis)"]
    end

    subgraph Data["Data & Infrastructure Layer"]
        SUPA[("Supabase: PostgreSQL 16 + PostGIS")]
        PRISMA["Prisma ORM Layer"]
        STORAGE["Supabase Object Storage (KYC IDs, Audio Memos, Photos)"]
        REDIS[("Redis (Pub/Sub, Rate Limiting, Queues)")]
    end

    subgraph External["Third-Party Integrations"]
        CHARGILY["Chargily Pay v2 (Edahabia & CIB)"]
        RESEND["Resend API (Transactional & Auth Emails)"]
        WEBPUSH["Web Push API (VAPID / Browser Push)"]
    end

    UI --> GW
    PRO_UI --> GW
    PRO_UI --> WS
    ADMIN --> GW
    GW --> PRISMA
    PRISMA --> SUPA
    SUPA --> RESEND
    WS --> REDIS
    DISPATCH --> PRISMA
    GW --> CHARGILY
    DISPATCH --> WEBPUSH
    GW --> RESEND
    GW --> STORAGE
```

---

## 4. Database Schema Specification (Prisma + Supabase PostGIS)

```prisma
datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  directUrl  = env("DIRECT_URL")
  extensions = [postgis, uuidOssp(map: "uuid-ossp")]
}

generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

enum UserRole {
  CUSTOMER
  PRO
  ADMIN
}

enum KycStatus {
  UNSUBMITTED
  PENDING
  APPROVED
  REJECTED
}

enum SubscriptionTier {
  FREE
  PRO_MONTHLY
  PRO_ANNUAL
}

enum RequestStatus {
  OPEN
  QUOTED
  ASSIGNED
  IN_PROGRESS
  COMPLETED
  CANCELLED
  EXPIRED
}

enum QuoteStatus {
  PENDING
  ACCEPTED
  DECLINED
  EXPIRED
  WITHDRAWN
}

enum UrgencyLevel {
  EMERGENCY
  TODAY
  THIS_WEEK
  FLEXIBLE
}

enum TransactionType {
  WALLET_RECHARGE
  LEAD_FEE
  REFUND
  SUBSCRIPTION_PAYMENT
}

enum PaymentGateway {
  CHARGILY_EDAHABIA
  CHARGILY_CIB
  BARIDIMOB_OFFLINE
  PROMO_BONUS
}

model Wilaya {
  code            Int              @id // 1 to 58
  nameAr          String           @map("name_ar")
  nameFr          String           @map("name_fr")
  slug            String           @unique
  isActive        Boolean          @default(false) @map("is_active") // True for Biskra (07) initially
  communes        Commune[]
  serviceRequests ServiceRequest[]
  proProfiles     ProProfile[]

  @@map("wilayas")
}

model Commune {
  id              Int                  @id @default(autoincrement())
  wilayaCode      Int                  @map("wilaya_code")
  nameAr          String               @map("name_ar")
  nameFr          String               @map("name_fr")
  postalCode      String?              @map("postal_code")
  slug            String
  latitude        Float
  longitude       Float
  isActive        Boolean              @default(false) @map("is_active")
  wilaya          Wilaya               @relation(fields: [wilayaCode], references: [code], onDelete: Cascade)
  serviceRequests ServiceRequest[]
  proCoverage     ProCommuneCoverage[]
  proProfiles     ProProfile[]

  @@index([wilayaCode])
  @@map("communes")
}

model User {
  id              String           @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  email           String?          @unique
  phoneNumber     String?          @unique @map("phone_number")
  fullName        String           @map("full_name")
  passwordHash    String?          @map("password_hash") // Populated for manual register; null for Google-only
  googleId        String?          @unique @map("google_id") // Populated for Google sign-in
  avatarUrl       String?          @map("avatar_url") // Google profile photo or uploaded avatar
  role            UserRole         @default(CUSTOMER)
  languagePref    String           @default("fr") @map("language_pref") // 'ar' or 'fr'
  pushSubscription Json?          @map("push_subscription") // W3C Web Push VAPID endpoint & keys
  isActive        Boolean          @default(true) @map("is_active")
  createdAt       DateTime         @default(now()) @map("created_at")
  updatedAt       DateTime         @updatedAt @map("updated_at")

  proProfile      ProProfile?
  serviceRequests ServiceRequest[]
  chatMessages    ChatMessage[]
  reviews         Review[]

  @@map("users")
}

model ProProfile {
  id                    String               @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  userId                String               @unique @map("user_id") @db.Uuid
  businessName          String               @map("business_name")
  bio                   String?
  wilayaCode            Int                  @map("wilaya_code")
  communeId             Int                  @map("commune_id")
  latitude              Float
  longitude             Float
  coverageRadiusKm      Int                  @default(25) @map("coverage_radius_km")
  walletBalanceCredits  Int                  @default(100) @map("wallet_balance_credits") // Starting welcome credits
  subscriptionTier      SubscriptionTier     @default(FREE) @map("subscription_tier")
  subscriptionExpiresAt DateTime?            @map("subscription_expires_at")
  kycStatus             KycStatus            @default(UNSUBMITTED) @map("kyc_status")
  kycNinNumber          String?              @map("kyc_nin_number")
  kycIdCardFrontUrl     String?              @map("kyc_id_card_front_url")
  kycIdCardBackUrl      String?              @map("kyc_id_card_back_url")
  kycArtisanCardUrl     String?              @map("kyc_artisan_card_url")
  kycRejectionReason    String?              @map("kyc_rejection_reason")
  ratingAvg             Decimal              @default(0.00) @map("rating_avg") @db.Decimal(3, 2)
  reviewsCount          Int                  @default(0) @map("reviews_count")
  completedJobsCount    Int                  @default(0) @map("completed_jobs_count")
  isAvailable           Boolean              @default(true) @map("is_available")
  createdAt             DateTime             @default(now()) @map("created_at")
  updatedAt             DateTime             @updatedAt @map("updated_at")

  user                  User                 @relation(fields: [userId], references: [id], onDelete: Cascade)
  wilaya                Wilaya               @relation(fields: [wilayaCode], references: [code])
  commune               Commune              @relation(fields: [communeId], references: [id])
  services              ProService[]
  coverageCommunes      ProCommuneCoverage[]
  quotes                Quote[]
  walletTransactions    WalletTransaction[]
  reviewsReceived       Review[]
  chatRooms             ChatRoom[]

  @@index([wilayaCode, communeId])
  @@map("pro_profiles")
}

model Category {
  id           Int       @id @default(autoincrement())
  slug         String    @unique
  nameAr       String    @map("name_ar")
  nameFr       String    @map("name_fr")
  iconName     String?   @map("icon_name")
  displayOrder Int       @default(0) @map("display_order")
  isActive     Boolean   @default(true) @map("is_active")
  services     Service[]

  @@map("categories")
}

model Service {
  id              String           @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  categoryId      Int              @map("category_id")
  slug            String           @unique
  nameAr          String           @map("name_ar")
  nameFr          String           @map("name_fr")
  baseLeadCredits Int              @default(10) @map("base_lead_credits")
  intakeSchema    Json             @map("intake_schema")
  isActive        Boolean          @default(true) @map("is_active")
  category        Category         @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  proServices     ProService[]
  serviceRequests ServiceRequest[]

  @@map("services")
}

model ProService {
  proId     String     @map("pro_id") @db.Uuid
  serviceId String     @map("service_id") @db.Uuid
  pro       ProProfile @relation(fields: [proId], references: [id], onDelete: Cascade)
  service   Service    @relation(fields: [serviceId], references: [id], onDelete: Cascade)

  @@id([proId, serviceId])
  @@map("pro_services")
}

model ProCommuneCoverage {
  proId     String     @map("pro_id") @db.Uuid
  communeId Int        @map("commune_id")
  pro       ProProfile @relation(fields: [proId], references: [id], onDelete: Cascade)
  commune   Commune    @relation(fields: [communeId], references: [id], onDelete: Cascade)

  @@id([proId, communeId])
  @@map("pro_commune_coverage")
}

model ServiceRequest {
  id                  String         @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  customerId          String         @map("customer_id") @db.Uuid
  serviceId           String         @map("service_id") @db.Uuid
  wilayaCode          Int            @map("wilaya_code")
  communeId           Int            @map("commune_id")
  latitude            Float
  longitude           Float
  addressNotes        String?        @map("address_notes")
  urgency             UrgencyLevel   @default(EMERGENCY)
  scheduledFor        DateTime?      @map("scheduled_for")
  intakeResponses     Json           @map("intake_responses")
  voiceNoteUrl        String?        @map("voice_note_url")
  photoUrls           String[]       @default([]) @map("photo_urls")
  status              RequestStatus  @default(OPEN)
  maxQuotesAllowed    Int            @default(4) @map("max_quotes_allowed")
  quotesReceivedCount Int            @default(0) @map("quotes_received_count")
  createdAt           DateTime       @default(now()) @map("created_at")
  expiresAt           DateTime       @map("expires_at")

  customer            User           @relation(fields: [customerId], references: [id], onDelete: Cascade)
  service             Service        @relation(fields: [serviceId], references: [id])
  wilaya              Wilaya         @relation(fields: [wilayaCode], references: [code])
  commune             Commune        @relation(fields: [communeId], references: [id])
  quotes              Quote[]
  review              Review?
  chatRooms           ChatRoom[]

  @@index([status, wilayaCode])
  @@map("service_requests")
}

model Quote {
  id                   String         @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  requestId            String         @map("request_id") @db.Uuid
  proId                String         @map("pro_id") @db.Uuid
  estimatedPriceMinDzd Decimal        @map("estimated_price_min_dzd") @db.Decimal(10, 2)
  estimatedPriceMaxDzd Decimal?       @map("estimated_price_max_dzd") @db.Decimal(10, 2)
  message              String
  devisPdfUrl          String?        @map("devis_pdf_url")
  leadCreditsPaid      Int            @map("lead_credits_paid")
  status               QuoteStatus    @default(PENDING)
  createdAt            DateTime       @default(now()) @map("created_at")

  request              ServiceRequest @relation(fields: [requestId], references: [id], onDelete: Cascade)
  pro                  ProProfile     @relation(fields: [proId], references: [id], onDelete: Cascade)

  @@unique([requestId, proId])
  @@map("quotes")
}

model ChatRoom {
  id        String         @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  requestId String         @map("request_id") @db.Uuid
  proId     String         @map("pro_id") @db.Uuid
  createdAt DateTime       @default(now()) @map("created_at")

  request   ServiceRequest @relation(fields: [requestId], references: [id], onDelete: Cascade)
  pro       ProProfile     @relation(fields: [proId], references: [id], onDelete: Cascade)
  messages  ChatMessage[]

  @@unique([requestId, proId])
  @@map("chat_rooms")
}

model ChatMessage {
  id             String    @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  roomId         String    @map("room_id") @db.Uuid
  senderId       String    @map("sender_id") @db.Uuid
  content        String?
  attachmentUrl  String?   @map("attachment_url")
  attachmentType String?   @map("attachment_type") // 'IMAGE', 'VOICE_NOTE', 'DEVIS_PDF'
  isRead         Boolean   @default(false) @map("is_read")
  createdAt      DateTime  @default(now()) @map("created_at")

  room           ChatRoom  @relation(fields: [roomId], references: [id], onDelete: Cascade)
  sender         User      @relation(fields: [senderId], references: [id])

  @@index([roomId, createdAt])
  @@map("chat_messages")
}

model Review {
  id         String         @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  requestId  String         @unique @map("request_id") @db.Uuid
  proId      String         @map("pro_id") @db.Uuid
  customerId String         @map("customer_id") @db.Uuid
  rating     Int
  comment    String?
  proReply   String?        @map("pro_reply")
  createdAt  DateTime       @default(now()) @map("created_at")

  request    ServiceRequest @relation(fields: [requestId], references: [id])
  pro        ProProfile     @relation(fields: [proId], references: [id])
  customer   User           @relation(fields: [customerId], references: [id])

  @@map("reviews")
}

model WalletTransaction {
  id                 String          @id @default(dbgenerated("uuid_generate_v4()")) @db.Uuid
  proId              String          @map("pro_id") @db.Uuid
  type               TransactionType
  creditsDelta       Int             @map("credits_delta")
  amountDzd          Decimal         @default(0.00) @map("amount_dzd") @db.Decimal(10, 2)
  paymentGateway     PaymentGateway? @map("payment_gateway")
  chargilyCheckoutId String?         @map("chargily_checkout_id")
  proofImageUrl      String?         @map("proof_image_url")
  status             String          @default("COMPLETED")
  createdAt          DateTime        @default(now()) @map("created_at")

  pro                ProProfile      @relation(fields: [proId], references: [id], onDelete: Cascade)

  @@index([proId, createdAt])
  @@map("wallet_transactions")
}
```

---

## 5. Dynamic Intake Questionnaires (JSONSchema)

Stored in `services.intake_schema` to dynamically drive the frontend form wizard.

### 5.1. HVAC & Cooling (*Climatisation & Froid*)
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Demande Climatisation & Froid",
  "type": "object",
  "required": ["system_type", "issue_type", "urgency", "housing_type"],
  "properties": {
    "system_type": {
      "type": "string",
      "title": "Type de système",
      "title_ar": "نوع المكيف",
      "enum": ["SPLIT_WALL", "MULTI_SPLIT", "ARMOIRE", "CENTRAL_HVAC", "COLD_ROOM"],
      "enumNames": [
        "Climatiseur Split Mural (مكيف جداري عادي)",
        "Multi-Split (متعدد الوحدات)",
        "Armoire de climatisation (مكيف عمودي)",
        "Système Centralisé / Gainable (مركزي)",
        "Chambre froide (غرفة تبريد)"
      ]
    },
    "issue_type": {
      "type": "string",
      "title": "Quel est le problème ?",
      "title_ar": "ما هو العطل؟",
      "enum": ["GAS_REFILL", "NOT_COOLING", "WATER_LEAK", "NO_POWER", "INSTALLATION", "RELOCATION", "ANNUAL_MAINTENANCE"],
      "enumNames": [
        "Recharge de Gaz R410A / R22 (شحن غاز)",
        "Ne souffle pas d'air froid (لا يبرد)",
        "Fuite d'eau intérieure (تسرب ماء في الداخل)",
        "L'appareil ne s'allume pas (لا يشتغل)",
        "Installation d'un nouvel appareil (تركيب جديد)",
        "Démontage et déplacement (تفكيك ونقل)",
        "Nettoyage et entretien saisonnier (تنظيف وصيانة)"
      ]
    },
    "capacity_btu": {
      "type": "string",
      "title": "Capacité en BTU (si connue)",
      "title_ar": "سعة المكيف",
      "enum": ["UNKNOWN", "9000_BTU", "12000_BTU", "18000_BTU", "24000_BTU", "OTHER"],
      "enumNames": ["Je ne sais pas", "9 000 BTU", "12 000 BTU", "18 000 BTU", "24 000 BTU", "Autre / Supérieur"]
    },
    "brand": {
      "type": "string",
      "title": "Marque de l'appareil",
      "title_ar": "العلامة التجارية",
      "enum": ["CONDOR", "LG", "MEDIA", "SAMSUNG", "BEKO", "TCL", "OTHER"],
      "enumNames": ["Condor", "LG", "Midea / Media", "Samsung", "Beko", "TCL", "Autre"]
    }
  }
}
```

### 5.2. Plumbing & Heating (*Plomberie & Chauffage*)
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "Demande Plomberie & Chauffage",
  "type": "object",
  "required": ["issue_type", "location_in_home", "urgency", "housing_type"],
  "properties": {
    "issue_type": {
      "type": "string",
      "title": "Nature du problème",
      "title_ar": "طبيعة العطل",
      "enum": ["LEAK", "CLOG", "INSTALLATION", "WATER_HEATER", "WATER_PUMP"],
      "enumNames": [
        "Fuite d'eau (تسرب مياه)",
        "Canalisation bouchée (انسداد)",
        "Installation robinetterie / sanitaire (تركيب)",
        "Panne Chauffe-eau / Chaudière (سخان ماء)",
        "Panne Moteur / Pompe à eau (مضخة مياه)"
      ]
    },
    "location_in_home": {
      "type": "string",
      "title": "Où se situe l'intervention ?",
      "title_ar": "مكان العطل",
      "enum": ["KITCHEN", "BATHROOM", "TOILET", "ROOF_TERRACE", "WATER_TANK_SURFACE"],
      "enumNames": ["Cuisine", "Salle de bain", "WC", "Terrasse / Toiture", "Bâche à eau / Citerne"]
    },
    "water_cut_off": {
      "type": "boolean",
      "title": "Avez-vous réussi à couper l'eau principale ?",
      "title_ar": "هل تمكنت من قطع المحبس الرئيسي للمياه؟"
    }
  }
}
```

---

## 6. Algorithmic Matching & PostGIS Dispatch Engine

### 6.1. Spatial SQL Query
Executed when a request is dispatched to find qualified pros in range:
```sql
SELECT 
    p.id AS pro_id,
    p.user_id,
    u.phone_number,
    u.push_subscription,
    p.subscription_tier,
    p.rating_avg,
    ROUND(
      ST_Distance(
        ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      ) / 1000.0, 1
    )::float AS distance_km
FROM pro_profiles p
JOIN users u ON u.id = p.user_id
JOIN pro_services ps ON ps.pro_id = p.id
WHERE 
    ps.service_id = $3::uuid
    AND p.is_available = TRUE
    AND p.kyc_status = 'APPROVED'
    AND (
      -- Condition 1: Pro explicitly listed the commune in coverage list
      EXISTS (
        SELECT 1 FROM pro_commune_coverage pcc 
        WHERE pcc.pro_id = p.id AND pcc.commune_id = $4
      )
      OR
      -- Condition 2: PostGIS spatial radius check (base_location -> request_location)
      ST_DWithin(
        ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
        ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
        p.coverage_radius_km * 1000
      )
    )
ORDER BY 
    CASE WHEN p.subscription_tier != 'FREE' THEN 0 ELSE 1 END ASC,
    p.rating_avg DESC,
    distance_km ASC
LIMIT 20;
```

---

## 7. Chargily Pay v2 Integration

### 7.1. Webhook Signature Verification & Credit Top-up (NestJS)
```typescript
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import * as crypto from 'crypto';

@Injectable()
export class BillingService {
  constructor(private prisma: PrismaService) {}

  async handleChargilyWebhook(rawBody: Buffer, signature: string) {
    const secret = process.env.CHARGILY_API_SECRET;
    const computedSignature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    if (computedSignature !== signature) {
      throw new BadRequestException('Signature mismatch: Unauthorized webhook call');
    }

    const event = JSON.parse(rawBody.toString());

    if (event.type === 'checkout.paid') {
      const checkout = event.data;
      const { proId, creditsToAdd, amountDzd } = checkout.metadata;

      // Atomic balance increment + ledger record
      await this.prisma.$transaction([
        this.prisma.proProfile.update({
          where: { id: proId },
          data: {
            walletBalanceCredits: { increment: Number(creditsToAdd) },
          },
        }),
        this.prisma.walletTransaction.create({
          data: {
            proId,
            type: 'WALLET_RECHARGE',
            creditsDelta: Number(creditsToAdd),
            amountDzd: Number(amountDzd),
            paymentGateway: checkout.payment_method === 'edahabia' ? 'CHARGILY_EDAHABIA' : 'CHARGILY_CIB',
            chargilyCheckoutId: checkout.id,
            status: 'COMPLETED',
          },
        }),
      ]);
    }

    return { received: true };
  }
}
```

---

## 8. REST & WebSocket API Specification

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Manual registration (Email, Full Name, Password, optional Phone) |
| `POST` | `/api/v1/auth/login` | Manual login (Email or Phone + Password) |
| `POST` | `/api/v1/auth/google` | 1-Click Google Sign-in / Register (auto-fetches Name, Email, Avatar) |
| `POST` | `/api/v1/auth/register-pro` | Register business name, wilaya, services |
| `POST` | `/api/v1/pro/kyc/upload` | Upload national biometric ID & artisan card |
| `GET` | `/api/v1/geo/wilayas` | List wilayas (Wilaya 07 active) |
| `GET` | `/api/v1/geo/wilayas/:code/communes` | List all communes for a wilaya |
| `GET` | `/api/v1/services` | List categories and active home services |
| `GET` | `/api/v1/services/:slug/intake` | Get JSONSchema questionnaire for a service |
| `POST` | `/api/v1/requests` | Customer submits request with intake answers, audio memo, and photos |
| `GET` | `/api/v1/requests/:id` | Get request status and received quotes |
| `GET` | `/api/v1/pro/leads` | Get matched incoming leads for authenticated pro |
| `POST` | `/api/v1/quotes` | Pro submits quote (deducts 10 credits; enforced $\le 4$ quotes) |
| `POST` | `/api/v1/quotes/:id/accept` | Customer accepts quote, unlocking direct phone connection |
| `POST` | `/api/v1/billing/recharge-pack` | Generate Chargily Pay checkout URL for Edahabia/CIB |
| `POST` | `/api/v1/billing/chargily-webhook` | Listen to Chargily Pay webhooks and credit pro wallet |
| `POST` | `/api/v1/billing/baridimob-slip` | Upload offline BaridiMob receipt for manual approval |
| `WS` | `/chat (Socket.io)` | Realtime bidirectional chat, typing indicators, quote attachments |

---

## 9. Project Directory Structure

```text
e9dili/
├── E9DILI_FULL_PLAN.md             # Master Architecture & Technical Specification
├── backend/                        # NestJS TypeScript API Gateway & Microservices
│   ├── prisma/
│   │   ├── schema.prisma           # Complete Supabase schema (PostGIS enabled)
│   │   └── seed.ts                 # Seeds 58 Wilayas + 1541 Communes + 4 Services
│   ├── src/
│   │   ├── common/                 # Guards, DTOs, Decorators, Exception filters
│   │   ├── config/                 # Environment variables, Chargily, Cloudflare, S3
│   │   ├── modules/
│   │   │   ├── auth/               # Email/Password & Google auth, JWT, User roles
│   │   │   ├── geo/                # Wilayas (01-58) & Communes APIs
│   │   │   ├── kyc/                # Biometric ID card verification pipeline
│   │   │   ├── catalog/            # 4 Home repair services & JSONSchema questionnaires
│   │   │   ├── requests/           # Customer intake submission & lifecycle
│   │   │   ├── matching/           # PostGIS spatial radius matching engine
│   │   │   ├── quotes/             # Pro quotation builder & Devis PDF generator
│   │   │   ├── chat/               # Socket.io gateway & message persistence
│   │   │   ├── reviews/            # Closed-loop review submission
│   │   │   ├── billing/            # Chargily Pay v2 webhook & credit ledger
│   │   │   └── notifications/      # Web Push (VAPID) & Resend email dispatcher
│   │   ├── database/prisma.service.ts
│   │   └── main.ts
│   ├── Dockerfile
│   └── package.json
├── frontend/                       # Next.js 15 App Router (PWA)
│   ├── public/
│   │   ├── manifest.json           # PWA configuration
│   │   ├── sw.js                   # Service worker for offline caching
│   │   └── icons/                  # PWA app icons (192x192, 512x512)
│   ├── src/
│   │   ├── app/
│   │   │   ├── [lang]/
│   │   │   │   ├── layout.tsx      # RTL (Arabic) / LTR (French) wrapper
│   │   │   │   ├── page.tsx        # Hero search & popular home services
│   │   │   │   ├── request/        # Dynamic intake wizard (questions + voice memo)
│   │   │   │   ├── pro/            # Pro dashboard (Lead feed, quotes, wallet)
│   │   │   │   └── admin/          # KYC approvals & wilaya activation toggle
│   │   │   └── api/
│   │   ├── components/             # Tailwind & Shadcn UI components
│   │   ├── hooks/                  # useAudioRecorder, useGeoLocation, useSocket
│   │   └── lib/                    # Supabase client, API client, utils
│   └── package.json
└── data/                           # Comprehensive Algeria Geo Dataset (58 Wilayas)
    ├── algeria_wilayas.json
    └── algeria_communes.json
```

---

## 10. Modular Phase-by-Phase Build Execution Roadmap

Each phase is self-contained with explicit inputs, deliverables, commands, and verification checkpoints so it can be built and validated incrementally.

```mermaid
flowchart TD
    P1["Phase 1: Environment & 58-Wilaya Data Seeding\n- Datasets (58 Wilayas & Biskra Communes)\n- Supabase PostGIS setup"]
    P2["Phase 2: Backend Scaffolding & Prisma ORM\n- NestJS modular core\n- Prisma schema & migrations"]
    P3["Phase 3: Catalog & Dynamic Intake Engine\n- 4 Home repair services JSONSchema\n- Voice memo audio specs"]
    P4["Phase 4: PostGIS Spatial Matching & Dispatch\n- Distance radius query (Biskra)\n- Pro commune coverage logic"]
    P5["Phase 5: Quotes, Credit Wallet & Chargily Sandbox\n- Pro quote submission (cap <= 4)\n- Atomic credit deduction & top-up"]
    P6["Phase 6: Realtime Chat Gateway\n- Socket.io chat rooms\n- Quote negotiation & attachments"]
    P7["Phase 7: Next.js 15 PWA Frontend\n- Mobile-first responsive UI (RTL/LTR)\n- Intake wizard & Pro dashboard"]
    P8["Phase 8: End-to-End Local Verification\n- Complete simulated customer -> pro flow in Biskra"]

    P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8
```

### Phase 1: Environment, Database & Algeria Geographic Datasets
* **Deliverables**: `data/algeria_wilayas.json` (58 Wilayas), `data/algeria_communes.json` (Biskra 27 communes with GPS coordinates), `.env` configs.
* **Commands**: `mkdir data` and populate JSON datasets.
* **Verification**: Datasets parse as valid JSON; Biskra (07) contains valid centroids for Biskra Ville, Chetma, Tolga, Sidi Okba.

### Phase 2: NestJS Backend & Prisma PostGIS Models
* **Deliverables**: NestJS 10 backend, `prisma/schema.prisma` with PostGIS extensions, `prisma/seed.ts`.
* **Commands**: `cd backend && npm install && npx prisma migrate dev --name init && npm run seed && npm run start:dev`
* **Verification**: Migration applies cleanly on Supabase; `GET /api/v1/geo/wilayas` returns Wilaya 07 active.

### Phase 3: Service Catalog & Dynamic Intake Questionnaires
* **Deliverables**: JSONSchema dynamic question trees for Plumbing, Electrical, HVAC, Appliance Repair; Request submission endpoint.
* **Commands**: `curl http://localhost:3000/api/v1/services/climatisation/intake-schema`
* **Verification**: Returns bilingual Arabic/French questionnaire; Request creation stores valid JSONB intake responses.

### Phase 4: PostGIS Spatial Matching & Lead Dispatch Engine
* **Deliverables**: `matching.service.ts` using `ST_DWithin` and commune coverage; Pro lead feed API.
* **Commands**: `npm run test matching.service.spec.ts`
* **Verification**: Pro in Biskra Ville matches Chetma (7km), excludes Tolga (>30km) unless explicit coverage exists.

### Phase 5: Pro Quoting (*Devis*), Wallet Credits & Chargily Sandbox
* **Deliverables**: Quote submission engine (cap $\le 4$ quotes), atomic Prisma `$transaction` credit deduction, Chargily Pay v2 webhook listener.
* **Commands**: Test quote submission and webhook signature simulation with `crypto.createHmac`.
* **Verification**: Pro wallet balance decrements by 10 credits; 5th quote is rejected; Chargily `checkout.paid` webhook increments balance idempotently.

### Phase 6: Realtime Chat Gateway (Socket.io)
* **Deliverables**: Socket.io gateway (`/chat`), room management, message persistence.
* **Commands**: Run WebSocket test script simulating client join and message dispatch.
* **Verification**: Messages deliver bidirectionally in real-time with typing indicators.

### Phase 7: Next.js 15 PWA Frontend (Desktop & Mobile)
* **Deliverables**: Next.js 15 App Router, PWA `manifest.json`, service worker, RTL/LTR dynamic layout, Audio recorder component.
* **Commands**: `cd frontend && npm install && npm run dev`
* **Verification**: UI loads at `http://localhost:3001/ar` with RTL layout; PWA install prompt triggers in browser; Audio recorder captures 30s voice memo.

### Phase 8: End-to-End Local System Verification
* **Deliverables**: Full localized simulation.
* **Flow**: Customer creates emergency AC repair request in Biskra with voice memo $\rightarrow$ PostGIS dispatches to Biskra HVAC pros $\rightarrow$ Pro quotes and pays 10 credits $\rightarrow$ Customer accepts $\rightarrow$ Phone revealed and chat begins.
