# EcoWaste — Waste Management & Sustainable Development Platform

A zero-cost MVP connecting **citizens** (Android app), **field operators** and **administrators** (Next.js web dashboard) through one **Express + Prisma + MySQL** REST API. Mapping uses **OpenStreetMap** only (Leaflet on the web, osmdroid on Android) — no Google Maps, no paid API, no paid hosting.

```
Citizen (Android, Kotlin + Compose)  ─┐
                                      ├─►  REST API /api/v1  ─►  MySQL (Prisma)
Administrator (Next.js web dashboard) ┘        Express 5
Operator (web /interventions page)   ─┘
```

| Folder | What it is | Stack |
|---|---|---|
| `backend/` | REST API, database schema, migrations, seed, automated tests | Node.js, Express 5, Prisma 6, MySQL 8, Zod, JWT, bcrypt, multer |
| `web/` | Administrative dashboard (12+ pages, Leaflet maps) | Next.js 15, React 19, TypeScript, Tailwind CSS, Leaflet |
| `android/` | Citizen mobile application (14 screens) | Kotlin, Jetpack Compose, MVVM, Retrofit, Coroutines, osmdroid, EncryptedSharedPreferences |
| `docs/` | API contract, testing notes, Postman collection | Markdown, JSON |
| `plan.txt` | Original project specification | — |

## Core acceptance workflow

1. Citizen registers and logs in on the Android app.
2. Citizen picks a waste category, attaches 1–3 photos (camera/gallery), records GPS coordinates (or confirms on the OSM map) and submits the report → `PENDING`.
3. Administrator logs into the web dashboard, sees the report, its photos and its location on the map.
4. Administrator validates the report → `VALIDATED`; assigns an intervention to a field operator → `ASSIGNED`.
5. Operator sees the intervention; starts it → `IN_PROGRESS`; adds notes; completes it → `COMPLETED`.
6. Administrator marks the report resolved → `RESOLVED`.
7. Citizen sees `RESOLVED` in "My reports" and receives notifications at every step.
8. Dashboard statistics update immediately.

## Prerequisites

- Node.js 20+ (developed on Node 22) and npm
- MySQL 8 running locally (user `root`, password `root` by default — adjust `backend/.env` if yours differs)
- Android Studio (with Android SDK 37, JDK 17+; developed with Android Studio and its bundled JBR) for the Android app
- No Docker, no paid accounts required

## 1. Backend (API)

```bash
cd backend
npm install                      # also runs prisma generate
cp .env.example .env             # Windows: copy .env.example .env
```

Default `backend/.env` values:

```env
NODE_ENV=development
PORT=5000
DATABASE_URL="mysql://root:root@localhost:3306/waste_platform"
JWT_SECRET="change-this-to-a-long-random-string"
JWT_EXPIRES_IN="7d"
UPLOAD_DIR="./uploads"
MAX_FILE_SIZE_MB=5
CORS_ORIGIN="http://localhost:3000"
RATE_LIMIT_DISABLED=false
```

Create the database and apply migrations, then seed demo data:

```bash
npx prisma migrate dev        # creates waste_platform + applies prisma/migrations
npm run seed                  # idempotent demo data (roles, users, categories, points, schedules, campaigns, objectives, reports)
npm start                     # http://localhost:5000  (API under /api/v1, health at /health and /api/v1/health)
```

Development mode with auto-reload: `npm run dev`.

### Demo accounts (`npm run seed`)

| Role | Email | Password |
|---|---|---|
| ADMIN | `admin@waste.local` | `Admin123!` |
| OPERATOR | `operator@waste.local` | `Operator123!` |
| OPERATOR | `operator2@waste.local` | `Operator123!` |
| CITIZEN | `citizen@waste.local` | `Citizen123!` |
| CITIZEN | `citizen2@waste.local` | `Citizen123!` |

Seed data is anchored around Tunis (≈ 36.80 N, 10.18 E) and includes 6 waste categories, 6 collection points, 6 schedules, 4 campaigns (3 published, 1 draft), 2 objectives with 5 indicators and 6 reports covering every status.

The seed is safe to run repeatedly: roles/users/categories/points are upserted, schedules/campaigns/objectives are only created when missing, and sample reports only when the reports table is empty.

### Backend automated tests

```bash
cd backend
npm test
```

`npm test` resets the dedicated test database `waste_platform_test` (from `.env.test`, overriding `DATABASE_URL`), applies migrations, and runs `tests/api.test.js` with Node's built-in test runner + Supertest. 14 end-to-end tests cover health/envelope, auth, RBAC, users, categories (uploads, protected files, 413), collection points (Haversine nearby sort), schedules + notifications, report submission, the full acceptance workflow, rejection/cancellation/reassignment, campaigns, objectives/indicators/dashboard and notifications. Tests never touch the development database.

### Security notes

- Passwords hashed with bcrypt; JWT (role re-read from DB on every request, deactivated users rejected immediately).
- Role-based guards on every route (`ADMIN`, `OPERATOR`, `CITIZEN`); citizens only see their own reports/notifications; operators only their own interventions.
- Uploaded photos live outside any static folder and are served only through `GET /api/v1/files/:filename` with a valid Bearer token, random UUID filenames.
- Images: JPEG/PNG/WEBP only, max 5 MB each, max 3 per report; files are cleaned up when validation fails.
- Zod validation on params/query/body, Helmet, CORS allow-list, rate limiting on `/api/v1` and `/api/v1/auth`.
- Environment secrets stay in git-ignored `.env` files.

## 2. Web dashboard (Next.js)

```bash
cd web
npm install
# web/.env.local:  NEXT_PUBLIC_API_URL=http://localhost:5000/api/v1
npm run dev                     # http://localhost:3000
```

Production check: `npm run build && npm start`. Sign in with the admin account (`admin@waste.local` / `Admin123!`); operators can sign in with `operator@waste.local` / `Operator123!` to process their interventions.

Pages (sidebar navigation): Dashboard, Reports, Report details, Reports map (Leaflet/OSM), Collection points (table + map), Collection schedules, Interventions, Waste categories, Awareness campaigns, Objectives & indicators, Users, plus the login page. All maps use OpenStreetMap tiles with the required attribution; no tile key or paid service is needed.

## 3. Android application

Open `android/` in Android Studio and run the `app` configuration on an emulator, or build from the command line:

```bash
cd android
./gradlew assembleDebug          # Windows: gradlew.bat assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

The debug build points to `http://10.0.2.2:5000/api/v1/` (Android emulator loopback to the host). For a physical device on the same Wi-Fi, change `API_BASE_URL` in `android/app/build.gradle.kts` to `http://<PC-LAN-IP>:5000/api/v1/`, allow port 5000 through the firewall, and make sure the backend listens on all interfaces (`http://0.0.0.0:5000`). Cleartext HTTP is allowed only for local development (`network_security_config`).

Screens: Splash, Login, Register, Home, Create report (category, camera/gallery up to 3 photos, GPS/map position, description), Map & nearby collection points (osmdroid), My reports, Report details, Schedules, Sorting guide, Campaigns + details, My contributions, Notifications, Profile.

Mobile architecture: MVVM (`ui/screens/*/ViewModel`), repository layer (`data/repository`), Retrofit + Gson (`data/remote`), Kotlin Coroutines/StateFlow, Material 3 Compose UI, tokens stored in `EncryptedSharedPreferences`. Maps use osmdroid with OpenStreetMap tiles and a single consistent user agent; no Google Play Services dependency.

## Documentation

- [`docs/API.md`](docs/API.md) — full REST contract (envelope, auth, every endpoint, validation rules, status transition maps, statistics definitions, seed accounts, acceptance workflow mapping).
- [`docs/TESTING.md`](docs/TESTING.md) — how to test manually with Postman/curl, automated test summary and verification checklist.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — component architecture, database design, request flow and key design decisions.
- [`docs/postman_collection.json`](docs/postman_collection.json) — importable Postman collection that exercises the full acceptance flow.
- [`android/README.md`](android/README.md) and [`backend/README.md`](backend/README.md) — component-specific setup notes.
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/` — database design and migrations.

## Limits & honest data

Environmental indicators are managed manually by administrators (target vs. measured values). The platform never derives "tons recycled" or "pollution reduced" from submitted reports; statistics only aggregate factual records (reports, interventions, campaigns, accounts). OpenStreetMap public tile servers are used respectfully (standard tile URLs, attribution, low request volume); the map components are isolated so a different OSM-based tile provider can be substituted later.
