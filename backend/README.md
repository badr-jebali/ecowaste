# EcoWaste Backend API

Express 5 + Prisma 6 + MySQL 8 REST API. Full endpoint contract: [`../docs/API.md`](../docs/API.md).

## Quick start

```bash
npm install
copy .env.example .env        # edit DATABASE_URL / JWT_SECRET if needed
npx prisma migrate dev        # creates the database and applies migrations
npm run seed                  # idempotent demo data
npm start                     # http://localhost:5000/api/v1
```

## Scripts

| Script | Purpose |
|---|---|
| `npm start` | Run the API server (`src/server.js`) |
| `npm run dev` | Same with nodemon auto-reload |
| `npm run seed` | Idempotent demo data (`prisma/seed.js`) |
| `npm test` | Reset `waste_platform_test` via `.env.test`, then run `tests/api.test.js` |
| `npm run prisma:migrate` | `prisma migrate dev` |
| `npm run prisma:deploy` | `prisma migrate deploy` (apply committed migrations) |
| `npm run prisma:generate` | Regenerate the Prisma client |

## Structure

```
src/
  config/        environment.js (env + upload dir), database.js (Prisma singleton)
  middleware/    auth.js (JWT + role guard), validate.js (Zod), upload.js (multer + file helpers), error.js
  validators/    schemas.js — every Zod schema used by the routes
  services/      business logic (auth, users, categories, collectionPoints, schedules, reports,
                 interventions, campaigns, objectives, notifications, statistics)
  controllers/   HTTP layer: read req.validated, call service, sendSuccess
  routes/        one router per resource, mounted in routes/index.js under /api/v1
  utils/         ApiError, response helpers, geo (Haversine), dates, serializers (DTO mapping)
prisma/
  schema.prisma  13 tables: roles, users, waste_categories, reports, report_images, interventions,
                 collection_points, collection_schedules, campaigns, campaign_participants,
                 environmental_objectives, environmental_indicators, notifications
  migrations/    SQL migrations (baseline: 20261226205924_init)
  seed.js        idempotent seed (demo accounts below)
scripts/
  migrate-test.js  resets the dedicated test DB from .env.test
tests/
  api.test.js      14 integration tests (node:test + supertest)
uploads/           runtime image storage (git-ignored); served only via GET /api/v1/files/:name
```

## Conventions

- Envelope: `{ success, message, data, meta? }`; errors `{ success: false, message, errors?: [{ field, message }] }`.
- JSON is camelCase; Prisma maps columns to snake_case tables/fields.
- Dates: `YYYY-MM-DD` for calendar dates (returned as date-only strings), ISO-8601 for timestamps.
- Uploads: `multipart/form-data`, field `image` (categories/campaigns) or `images` (reports, 1–3 files), JPEG/PNG/WEBP ≤ 5 MB each. Stored with random UUID names; original names are truncated to 255 chars.
- Auth: `Authorization: Bearer <jwt>`; role is re-read from the database on every request, deactivated accounts are rejected.
- Errors: 400 business rule, 401 unauthenticated, 403 forbidden role, 404 missing/not owned, 409 conflict, 413 file too large, 422 Zod validation.

## Demo accounts

`admin@waste.local / Admin123!` (ADMIN), `operator@waste.local / Operator123!` (OPERATOR), `operator2@waste.local / Operator123!` (OPERATOR), `citizen@waste.local / Citizen123!` (CITIZEN), `citizen2@waste.local / Citizen123!` (CITIZEN).

## Environment variables

See `.env.example` (dev) and `.env.test` (tests, `UPLOAD_DIR=./uploads-test`, `RATE_LIMIT_DISABLED=true`). Never commit real `.env` files.
