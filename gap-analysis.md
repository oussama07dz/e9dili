# Eqdili — Plan vs. Code Gap Analysis Report
**Date**: 2026-11-13 | **Scope**: Full codebase review against `E9DILI_FULL_PLAN.md`

---

## Executive Summary

The codebase has **strong foundational coverage**. All 11 backend modules exist with controllers, services, DTOs, and the Prisma schema is fully defined with all 20 models and 6 enums. The frontend has 14 pages, 8 custom components, 3 hooks, and full i18n/PWA support. However, several **critical integration gaps** remain before the MVP is functional end-to-end.

```mermaid
xychart-beta
  title "Implementation Progress by Area"
  x-axis ["Backend Modules", "DB Schema", "API Endpoints", "Frontend Pages", "Integrations", "Testing", "Infrastructure"]
  y-axis "Completion %" 0 --> 100
  bar [90, 100, 85, 75, 60, 5, 70]
```

---

## ✅ Fully Implemented (Code Matches Plan)

### Backend
| Module | Status | Notes |
|--------|--------|-------|
| Auth | ✅ Complete | Register, login, Google OAuth, refresh, forgot/reset password, `/auth/me` |
| Geo | ✅ Complete | Active wilayas + communes endpoints |
| KYC | ✅ Complete | Submit, status, pending list, admin approve/reject — all in `$transaction` |
| Catalog | ✅ Complete | Categories, services, JSON Schema questionnaires |
| Requests | ✅ Complete | Create (with photos/audio), list, detail, cancel — privacy-safe includes |
| Matching | ✅ Complete | PostGIS spatial matching with `ST_MakePoint(lng, lat)`, SRID 4326, commune coverage OR radius, KYC-approved filter |
| Quotes | ✅ Complete | Create with wallet debit, 4-quote cap, double-spend prevention, accept with chat room creation |
| Chat | ✅ Complete | Socket.io gateway: joinRoom, sendMessage, typing/stopTyping |
| Reviews | ✅ Complete | Create (validates COMPLETED status), list per pro |
| Billing | ✅ Complete | Chargily recharge, HMAC webhook, BaridiMob upload, wallet, subscriptions |
| Notifications | ⚠️ Partial | Service layer done (email, push, DB). **No REST controller** |

### Database / Prisma Schema
| Item | Status |
|------|--------|
| All 20 models defined | ✅ |
| All 6 enums defined | ✅ |
| PostGIS extension enabled | ✅ |
| Seed: 58 wilayas, 1541 communes, 4 categories, services with questionnaires | ✅ |
| Wilaya 07 activated by seed (not hardcoded in business logic) | ✅ |

### Frontend
| Page / Feature | Status |
|----------------|--------|
| i18n routing (`[lang]/`) with AR (RTL) + FR (LTR) | ✅ |
| Homepage with categories + how-it-works | ✅ |
| Login page | ✅ |
| Register page (with role selection) | ✅ |
| Multi-step request wizard (5 steps, dynamic questionnaire) | ✅ |
| Request detail page with quotes | ✅ |
| Pro dashboard overview | ✅ |
| Pro wallet (recharge, BaridiMob, transaction history, subscriptions) | ✅ |
| Real-time chat page with Socket.io | ✅ |
| Admin KYC review page | ✅ |
| Admin wilayas page (UI shell) | ✅ |
| PWA: manifest.json, sw.js, icons (192 + 512) | ✅ |
| Deferred PWA install prompt (post-login only) | ✅ |
| Navbar with role-based navigation | ✅ |
| Language switcher | ✅ |
| Notification bell component | ✅ |
| Audio recorder component + hook | ✅ |
| Geolocation hook | ✅ |
| Socket.io hook | ✅ |
| Shadcn UI components (button, card, input, label, select, textarea, dialog, badge) | ✅ |
| Arabic + French dictionaries | ✅ |

---

## ❌ Missing / Not Yet Implemented

### 1. Backend Gaps

#### 1.1 Notifications REST Controller
> [!IMPORTANT]
> The `NotificationsService` exists with full functionality (email, push, DB notifications) but has **no controller** — no REST endpoints are exposed.

**Missing endpoints:**
| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/notifications` | List user's notifications |
| `PATCH` | `/notifications/:id/read` | Mark notification as read |
| `POST` | `/notifications/push/subscribe` | Register push subscription |

#### 1.2 File Upload System
> [!WARNING]
> S3 config exists ([s3.config.ts](file:///c:/Users/YOUCEF/Desktop/e9dili/backend/src/config/s3.config.ts)) but **no upload controller or service** is implemented. Photos and audio are currently passed as URL strings — there's no way for clients to actually upload files.

**Missing:**
- `POST /uploads/image` — Upload photo (returns URL)
- `POST /uploads/audio` — Upload audio memo (returns URL)
- Multer/multipart middleware integration
- S3-compatible storage write logic

#### 1.3 Admin Wilaya Activation Endpoint
**Missing:**
| Method | Route | Purpose |
|--------|-------|---------|
| `PATCH` | `/geo/wilayas/:code/toggle` | Admin: toggle wilaya `isActive` |
| `GET` | `/geo/wilayas/all` | Admin: list ALL wilayas (active + inactive) |

#### 1.4 Admin BaridiMob Slip Review Endpoints
**Missing:**
| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/billing/baridimob/pending` | Admin: list pending slips |
| `PATCH` | `/billing/baridimob/:id/review` | Admin: approve/reject slip (+ credit wallet) |

#### 1.5 Pro Profile Management Endpoints
**Missing:**
| Method | Route | Purpose |
|--------|-------|---------|
| `PATCH` | `/pro/profile` | Update bio, coverage radius, base coordinates |
| `PUT` | `/pro/profile/communes` | Set commune coverage list |
| `PUT` | `/pro/profile/services` | Set service skills |
| `GET` | `/pro/leads` | Get matched leads for the authenticated pro |

#### 1.6 Unit & E2E Tests
> [!CAUTION]
> **Zero unit tests exist.** The only E2E test is the default NestJS scaffold (`GET /` → 200). The plan specifies comprehensive testing including the full request → match → quote → accept flow.

#### 1.7 Dockerfile
The plan mentions a `backend/Dockerfile` — **it does not exist.**

---

### 2. Frontend Gaps

#### 2.1 Pro Leads Page — No Data Integration
[pro/leads/page.tsx](file:///c:/Users/YOUCEF/Desktop/e9dili/frontend/src/app/%5Blang%5D/pro/leads/page.tsx) exists but is a **skeleton** — no API call to fetch matched leads. This also depends on the missing `GET /pro/leads` backend endpoint.

#### 2.2 Pro Profile Editing Page
[pro/profile/page.tsx](file:///c:/Users/YOUCEF/Desktop/e9dili/frontend/src/app/%5Blang%5D/pro/profile/page.tsx) is **read-only**. Missing:
- Edit bio
- Set coverage radius (km)
- Set base coordinates (map picker or geolocation)
- Select covered communes (multi-select from wilaya)
- Select service skills (checkbox from catalog)

#### 2.3 Google OAuth Sign-In Button
Backend supports `POST /auth/google` with `google-auth-library`, but neither the login nor register pages have a **Google Sign-In button** using Google Identity Services (GIS).

#### 2.4 Forgot / Reset Password Pages
Backend has `POST /auth/forgot-password` and `POST /auth/reset-password`, but there are **no frontend pages** for:
- `/auth/forgot-password` — enter email form
- `/auth/reset-password?token=...` — new password form

#### 2.5 File Upload UI (Actual Upload)
Photos and audio recording exist in the UI, but:
- Photos are entered as **comma-separated URL strings** instead of actual file uploads
- Audio is recorded but there's **no upload to server** — the blob/URL stays client-side
- Need: file input → upload to `POST /uploads/...` → get URL → attach to request

#### 2.6 Review Submission UI
No page or component exists for a customer to **submit a review** after a job is completed. Plan specifies a star-rating + text review form.

#### 2.7 Admin BaridiMob Slip Verification Page
No admin page exists for reviewing BaridiMob payment slips. Needs:
- List pending slips with photos
- Approve (credits wallet) / Reject with notes

#### 2.8 Admin Analytics Dashboard
[admin/page.tsx](file:///c:/Users/YOUCEF/Desktop/e9dili/frontend/src/app/%5Blang%5D/admin/page.tsx) shows **placeholder numbers** — no real analytics data is fetched.

#### 2.9 Notification Preferences / Settings
No settings page for managing push notification preferences or user account settings.

---

### 3. Integration Gaps

| Integration | Backend | Frontend | Gap |
|-------------|---------|----------|-----|
| **Google OAuth** | ✅ Implemented | ❌ No GIS button | Frontend button + token flow |
| **Chargily Pay** | ✅ Full (checkout + webhook) | ✅ Recharge form | ✅ Connected |
| **Resend Email** | ✅ Implemented | ❌ No forgot-password page | Frontend pages needed |
| **Web Push** | ✅ Service exists | ⚠️ Bell component exists, no subscribe flow | Push subscription registration |
| **Socket.io Chat** | ✅ Gateway complete | ✅ Chat page works | ✅ Connected |
| **PostGIS Matching** | ✅ Spatial query works | ❌ No leads page data | Pro leads endpoint + page |
| **S3 File Upload** | ❌ Config only | ❌ URL strings only | Full upload pipeline |
| **BaridiMob** | ✅ Upload endpoint | ❌ No admin review page | Admin verification flow |

---

## 📊 Priority Matrix

### 🔴 P0 — Critical for MVP Launch

| # | Gap | Backend | Frontend | Effort |
|---|-----|---------|----------|--------|
| 1 | **File Upload System** | Build upload controller + S3 service | Replace URL inputs with file pickers | High |
| 2 | **Pro Leads Feed** | Add `GET /pro/leads` endpoint using MatchingService | Wire up leads page with data | Medium |
| 3 | **Pro Profile Editing** | Add profile update + commune/service management endpoints | Build edit forms with map/multi-select | Medium |
| 4 | **Notifications Controller** | Add REST endpoints for notifications | Wire notification bell to API | Low |

### 🟡 P1 — Required for Complete User Journey

| # | Gap | Backend | Frontend | Effort |
|---|-----|---------|----------|--------|
| 5 | **Admin Wilaya Toggle** | Add toggle endpoint | Wire toggle switch | Low |
| 6 | **Admin BaridiMob Review** | Add pending list + review endpoints | Build review page | Medium |
| 7 | **Google OAuth Button** | — (already done) | Add GIS library + button to auth pages | Low |
| 8 | **Forgot/Reset Password Pages** | — (already done) | Build 2 pages | Low |
| 9 | **Review Submission UI** | — (already done) | Add review form to completed requests | Low |

### 🟢 P2 — Polish & Production Readiness

| # | Gap | Backend | Frontend | Effort |
|---|-----|---------|----------|--------|
| 10 | **Unit Tests** | Write tests for all services | — | High |
| 11 | **E2E Tests** | Full flow test (request → match → quote → accept) | — | High |
| 12 | **Dockerfile** | Create production Dockerfile | — | Low |
| 13 | **Push Notification Subscribe Flow** | — | Add push permission + subscription registration | Medium |
| 14 | **Admin Analytics** | Add stats endpoints | Wire real data | Medium |

---

> [!TIP]
> The **file upload system (P0 #1)** is the single most impactful gap — it blocks the core user flow since customers can't actually attach photos or audio to their service requests. I'd recommend tackling this first.
