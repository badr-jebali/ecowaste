# Architecture & technical notes

## Overview

```
┌──────────────────────────┐      ┌──────────────────────────┐
│  Android app (citizens)  │      │  Web app (admins, ops)   │
│  Kotlin · Compose · MVVM │      │  Next.js 15 · TS · Tailwind│
│  Retrofit · osmdroid OSM │      │  Leaflet + OSM tiles     │
└────────────┬─────────────┘      └────────────┬─────────────┘
             │  HTTPS-less local HTTP, JWT Bearer, JSON
             └───────────────┬─────────────────┘
                             ▼
             ┌────────────────────────────────┐
             │   Express 5 REST API /api/v1   │
             │  routes → controllers → services│
             │  Zod validation · JWT guard     │
             │  multer uploads · Helmet · CORS │
             └───────────────┬────────────────┘
                             ▼
             ┌────────────────────────────────┐
             │   Prisma 6 ORM  →  MySQL 8      │
             │   13 tables, FKs, indexes       │
             └────────────────────────────────┘
                             │
                   uploads/ (UUID image files, protected by auth)
```

## Backend layers

| Layer | Responsibility |
|---|---|
| `routes/*.routes.js` | URL + HTTP method → middleware chain (`authenticate`, `authorize`, `upload*`, `validate`) → controller |
| `validators/schemas.js` | All Zod schemas. Parsed values land in `req.validated.{params,query,body}` (Express 5 `req.query` is read-only) |
| `controllers/*.controller.js` | Thin: call the service, wrap the result in `sendSuccess(res, data, message, status, meta)` |
| `services/*.service.js` | Business rules, ownership checks, Prisma queries and transactions, notification creation |
| `utils/serializers.js` | Map Prisma rows to stable camelCase DTOs (no password hashes, no internal file paths; `/api/v1/files/<uuid>` URLs) |
| `middleware/error.js` | Central error handler: `ApiError`, ZodError, Multer (413/422), Prisma known errors (P2002→409, P2025→404, P2003→409), upload cleanup on failure |

### Key business rules

- **Report lifecycle**: `PENDING → {UNDER_REVIEW, VALIDATED, REJECTED}`, `UNDER_REVIEW → {VALIDATED, REJECTED}`, `VALIDATED → {ASSIGNED, REJECTED}`, `ASSIGNED → IN_PROGRESS`, `IN_PROGRESS → RESOLVED`. `RESOLVED`/`REJECTED` are terminal. `REJECTED` requires a note. `VALIDATED → ASSIGNED` requires an active intervention; `RESOLVED` requires the latest non-cancelled intervention to be `COMPLETED`.
- **Intervention lifecycle**: `PLANNED → {IN_PROGRESS, COMPLETED, CANCELLED}`, `IN_PROGRESS → {COMPLETED, CANCELLED}`. Creation is only possible from a `VALIDATED` report, for an active `OPERATOR`, and only one active (`PLANNED`/`IN_PROGRESS`) intervention per report exists (DB check + service guard → 409). Starting/completing/cancelling syncs the report: `IN_PROGRESS` → report `IN_PROGRESS`; `COMPLETED` sets `completionDate` and leaves the report `IN_PROGRESS` until an admin resolves; `CANCELLED` returns the report to `VALIDATED` and clears `assignedOperatorId`.
- **Access scoping**: citizens only own reports/notifications/campaign participations; operators only see interventions where `operatorId = user.id` and reports assigned to them (else 404/403); admin-only endpoints: users, objectives/indicators, dashboard statistics, all mutations except operator status/notes and citizen actions.
- **Uploads**: multer memory storage → MIME filter (JPEG/PNG/WEBP) + 5 MB limit → random UUID filename written by the service (via `middleware/upload.js`), reported sizes measured from the actual buffer. Failed requests clean up every file written for that request.
- **Notifications**: created in the service layer after successful DB writes: admins on new report; citizens on report validation, rejection, operator assignment, intervention start/completion/cancellation, report resolution; operator on assignment/reassignment/cancellation; all active citizens on schedule create/update/cancel.

### Data model summary

`roles 1—* users 1—* reports 1—* report_images`; `reports 1—* interventions *—1 users (operator)`; `waste_categories 1—* reports`, `1—* collection_schedules`; `collection_points` standalone geo table; `campaigns 1—* campaign_participants *—1 users`; `environmental_objectives 1—* environmental_indicators`; `notifications *—1 users`. Coordinates are `DECIMAL(10,7)` / `DECIMAL(9,6)`; calendar dates are `DATE` (serialized as `YYYY-MM-DD`); money-like indicator values are `DECIMAL(14,2)` serialized as numbers.

## Web app structure

- App Router with route groups: `src/app/login`, `src/app/(app)/*` (protected by `AppShell` + `AuthProvider` + `RoleGuard`). Sidebar navigation filters items by role (admin sees everything; operator sees Interventions).
- `src/lib/api.ts`: typed fetch wrapper with envelope parsing, automatic Bearer token from `localStorage` (key `waste_token`), 401 → logout, `apiList` returning items + meta, `errorMessage`/`errorDetails` helpers.
- `src/components/MapView.tsx`: Leaflet loaded client-side with OpenStreetMap tiles + attribution; reusable markers for reports and collection points. No API keys.
- `src/components/AuthorizedImage.tsx`: fetches protected `/api/v1/files/...` images with the Authorization header and renders them as object URLs (since `<img>` cannot send headers).
- Charts are dependency-free SVG/CSS components (`src/components/Charts.tsx`), keeping the bundle small and cost-free.
- Tailwind design system in `src/components/ui.tsx` + `Icon.tsx` (inline SVG icons), tables with pagination, search, status badges, modals, toasts.

## Android app structure

- Single-activity Compose app (`MainActivity` → `AppRoot`) with manual navigation state in `ui/navigation/Screen.kt` and a `SessionViewModel`-like auth state backed by `SessionStore`.
- `data/remote`: Retrofit `ApiService` (suspend functions returning `ApiEnvelope<T>`), Gson DTOs, `AuthInterceptor` (adds Bearer token, handles 401 by clearing the session), logging interceptor only in debug.
- `data/local/SessionStore`: `EncryptedSharedPreferences` (AES256-GCM master key in Android Keystore) storing token + cached user.
- `data/repository`: one repository per domain returning a `Resource<T>` (`Loading`/`Success`/`Error`); `ApiExecutor` centralises envelope/HTTP error parsing (including 422 field errors).
- `ui/screens/*`: one package per screen with `ViewModel` (StateFlow UI state, coroutine `viewModelScope.launch`) + Composable screen. Screens: Splash, Login, Register, Home, Create report, Map, My reports, Report detail, Schedules, Sorting guide, Campaigns, Campaign detail, Contributions, Notifications, Profile.
- Reports upload via OkHttp `MultipartBody.Part` (images downscaled/compressed by `PhotoUtils` and kept under 5 MB) with latitude/longitude from `LocationHelper` (FusedLocation-free: Android `LocationManager`/GPS provider + permission flow) or a map-picked point.
- Map: osmdroid `MapView` with OSM tile source, user location marker, nearby collection-point markers (from `GET /collection-points?nearLat=&nearLng=&radiusKm=`), and tap-to-pick location.
- Resource strings, theme (Material 3, green palette), launcher icon (adaptive vector) and network security config for cleartext local dev.

## Repository conventions

- Git branches for features, small commits, no secrets committed (`.env*` ignored except `.env.example`).
- Database changes only through Prisma migrations (`npx prisma migrate dev --name ...`), both dev and test databases migrate from the same `prisma/migrations`.
- API contract (`docs/API.md`) is the single source of truth for web and Android clients.
