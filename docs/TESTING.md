# Testing guide

## Automated backend tests

From `backend/`:

```bash
npm test
```

- `scripts/migrate-test.js` loads `.env.test` and runs `prisma migrate reset --force --skip-seed --skip-generate` against `waste_platform_test` (never the dev DB).
- `tests/api.test.js` runs with Node's built-in test runner + Supertest against the Express app in-process (no server port needed, rate limiting disabled).
- Current suite: **14 tests, all passing** (~11 s).

| # | Test | What it proves |
|---|---|---|
| 1 | Health endpoint | `/api/v1/health` and `/health` return the standard envelope |
| 2 | Unknown routes / malformed JSON | consistent 404/400 error envelopes |
| 3 | Authentication | register (role forced to CITIZEN), duplicate email 409, validation 422, bcrypt hash in DB, login, `/auth/me`, 401s, logout, role read from DB |
| 4 | Role-based access control | cross-module 401/403 matrix, deactivated account locked out immediately |
| 5 | User management | own profile, admin create/update, last-admin & self-protection rules, filters, pagination |
| 6 | Waste categories | CRUD, multipart image, protected file access (401 without token), type/size validation, 413, inactive hidden from citizens, delete → deactivate when referenced |
| 7 | Collection points | CRUD, Haversine nearby search sorted by distance, radius filter, filters, activation rules |
| 8 | Schedules | CRUD, time/date validation, upcoming filter, cancel via DELETE, citizen notifications on create/update/cancel |
| 9 | Report submission | multipart 1–3 images, GPS, protected photo URLs, path traversal blocked, role scoping, validation errors, upload cleanup, filters/search/date/pagination |
| 10 | Acceptance workflow | register → login → report → validate → assign → start → note → complete → resolve → citizen notifications → citizen stats → dashboard stats → mark notifications read |
| 11 | Rejection, cancel & reassign | rejection note required, operator validation, plan edit/reassign, cancel returns report to VALIDATED, status sync, filters, citizen stats |
| 12 | Campaigns | CRUD, draft visibility, image upload, join / duplicate join, future/expired campaigns refused, participants pagination, dashboard campaign counters, deactivate |
| 13 | Objectives & indicators | create with nested indicators, validation, update, add/update/delete indicator, dashboard `progressPercent`, cascade delete |
| 14 | Notifications | privacy (other user gets 404), unread filter, mark one/all read, pagination, delete |

Manual smoke checks run during delivery on the seeded dev database:

- `GET /api/v1/statistics/dashboard` with the seeded admin: 6 reports (1 pending, 1 validated, 1 assigned, 1 in progress, 1 resolved, 1 rejected), 3 interventions, 4 campaigns (3 active), 6 categories, 5 users.
- `npm run seed` executed twice leaves counts unchanged (idempotent).

## Postman / curl

1. Start backend (`cd backend && npm start`, port 5000).
2. Import `docs/postman_collection.json` into Postman (or use curl below). Collection variables: `baseUrl = http://localhost:5000/api/v1`.
3. Run requests in order: **Auth → Login admin / Login operator / Login citizen** capture tokens automatically; **Reports → Submit** (attach 1–3 images to the `images` field) captures `reportId`; then admin **Validate**, **Create intervention** (captures `interventionId`), operator **Start**, **Complete**, admin **Resolve**, citizen **My reports** / **Citizen stats**, admin **Dashboard stats**.
4. New to Postman/Bruno? The same flow with `curl` (Git Bash / WSL):

```bash
BASE=http://localhost:5000/api/v1
ADMIN=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@waste.local","password":"Admin123!"}' | jq -r .data.token)
OP=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"operator@waste.local","password":"Operator123!"}' | jq -r .data.token)
CIT=$(curl -s -X POST $BASE/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"citizen@waste.local","password":"Citizen123!"}' | jq -r .data.token)

# Citizen submits report with photo + GPS
REPORT=$(curl -s -X POST $BASE/reports -H "Authorization: Bearer $CIT" \
  -F categoryId=1 -F latitude=36.81 -F longitude=10.18 \
  -F description="Overflowing bin near school" -F images=@photo.jpg)
RID=$(echo "$REPORT" | jq -r .data.report.id)

# Admin validates and assigns an operator (user id 2 = operator@waste.local)
curl -s -X PATCH $BASE/reports/$RID/status -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' -d '{"status":"VALIDATED"}'
IV=$(curl -s -X POST $BASE/interventions -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' \
  -d "{\"reportId\":$RID,\"operatorId\":2,\"plannedDate\":\"$(date -d tomorrow +%F 2>/dev/null || date -v+1d +%F)\"}")
IID=$(echo "$IV" | jq -r .data.intervention.id)

# Operator starts and completes
curl -s -X PATCH $BASE/interventions/$IID/status -H "Authorization: Bearer $OP" \
  -H 'Content-Type: application/json' -d '{"status":"IN_PROGRESS","notes":"On site"}'
curl -s -X PATCH $BASE/interventions/$IID/status -H "Authorization: Bearer $OP" \
  -H 'Content-Type: application/json' -d '{"status":"COMPLETED","notes":"Area cleaned"}'

# Admin resolves; citizen and admin check results
curl -s -X PATCH $BASE/reports/$RID/status -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' -d '{"status":"RESOLVED"}'
curl -s $BASE/reports/$RID -H "Authorization: Bearer $CIT"
curl -s $BASE/statistics/dashboard -H "Authorization: Bearer $ADMIN"
```

## Automated web build check

```bash
cd web && npm run typecheck && npm run build
```

## Android checks

```bash
cd android
gradlew.bat testDebugUnitTest      # validation helpers unit tests
gradlew.bat assembleDebug          # produces app/build/outputs/apk/debug/app-debug.apk
```

Install the APK on an emulator with `adb install -r app/build/outputs/apk/debug/app-debug.apk` while the backend runs on the host (`http://10.0.2.2:5000/api/v1/` from the emulator). Manual device checks: register → login → submit report with camera photo and GPS → see it in My reports → admin/operator process it on the web → citizen sees status and notifications.

## Known intentional limits

- JWT logout is stateless (the client drops the token); deactivating a user invalidates access immediately because the user is re-loaded from the DB on each request.
- Deleting a category referenced by reports deactivates it (HTTP 200 with `deactivated: true`) so historical reports keep their category. Collection points are hard-deleted (MVP behaviour, as documented in the API contract).
- Campaign DELETE is a soft deactivate (`DEACTIVATED`); cancelled interventions stay in history and are hidden from the report's `intervention` field, which shows only the latest non-cancelled one.
