# Waste Platform API Contract — v1

Base URL (local): `http://localhost:5000/api/v1`

All clients (Next.js admin dashboard and Android app) **must** use this contract.
There are no Google Maps / Google services in this project.

## 1. Conventions

### Content type
- JSON endpoints: `Content-Type: application/json`.
- Upload endpoints (marked **multipart**): `Content-Type: multipart/form-data`.
  - Reports: text fields `categoryId`, `description?`, `latitude`, `longitude` + files in field **`images`** (1–3 files, JPEG/PNG/WEBP, max 5 MB each).
  - Categories and campaigns: text fields as in the JSON body + optional file in field **`image`** (JPEG/PNG/WEBP, max 5 MB). `imageUrl` may also be sent as a string.
- Requests with a body larger than 1 MB (JSON) are rejected.

### Success envelope
```json
{ "success": true, "message": "Human readable message", "data": {}, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```
`meta` is present on paginated lists only. `data` is an object or an array depending on the endpoint.

### Error envelope
```json
{ "success": false, "message": "Validation failed", "errors": [ { "field": "email", "message": "Invalid email address" } ] }
```
`errors` is optional (present for validation errors and upload errors).

### Status codes
| Code | Meaning |
|---|---|
| 200 | OK |
| 201 | Created |
| 400 | Bad request / invalid status transition / business rule violation |
| 401 | Missing, invalid or expired token |
| 403 | Authenticated but not allowed (role or ownership) |
| 404 | Resource not found |
| 409 | Conflict (duplicate email, duplicate active intervention, last admin, etc.) |
| 413 | Uploaded file too large |
| 422 | Validation error |
| 429 | Rate limited |
| 500 | Internal error |

### Authentication
- `POST /auth/register` and `POST /auth/login` return a JWT `token` (expires in 7 days).
- Every other `/api/v1/*` endpoint (except `GET /health`) requires:
  `Authorization: Bearer <token>`
- Token payload: `{ sub: <userId>, role: "CITIZEN" | "ADMIN" | "OPERATOR" }`.
- Inactive accounts (`isActive = false`) receive `401` on protected endpoints and `403` on login.

### Roles
- `CITIZEN` — Android app users.
- `ADMIN` — web dashboard administrators / managers.
- `OPERATOR` — field operators using the web dashboard.

### Dates and numbers
- Timestamps (`createdAt`, `updatedAt`, `completionDate`, `joinedAt`): ISO-8601 UTC strings.
- Calendar dates (`collectionDate`, `plannedDate`, `startDate`, `endDate`): strings `YYYY-MM-DD`.
- Times (`startTime`, `endTime`): strings `HH:mm` (24h).
- `latitude` / `longitude`: JSON numbers (decimal degrees).
- Money-like decimal fields are not used. Indicator values (`targetValue`, `currentValue`) are JSON numbers.

### Pagination (paginated endpoints)
Query: `page` (default 1, min 1), `limit` (default 20, min 1, max 100).
Response `meta`: `{ page, limit, total, totalPages }`.

### Image URLs (protected files)
Uploaded files are **not public**. Any `imageUrl` / `images[].url` value returned by the API has the form:
`/api/v1/files/<filename>`
- Fetch it from the backend origin (`http://localhost:5000` locally) **with** `Authorization: Bearer <token>`.
- Unauthenticated requests get `401`.
- Web: `AuthorizedImage` component fetches with the header and renders an object URL.
- Android: OkHttp/Coil request with `Authorization` header (or Retrofit download).
- Images are available to any authenticated user (admin, operator, citizen).

### Roles matrix (summary)
| Resource | CITIZEN | OPERATOR | ADMIN |
|---|---|---|---|
| Own profile | read/update | read/update | read/update |
| Users management | – | – | full |
| Categories | read | read | full |
| Collection points | read active | read all | full |
| Schedules | read | read | full |
| Reports | create, read own | read assigned | read all, update status |
| Interventions | – | read/update own (status, notes) | full |
| Campaigns | read published, join | read published | full + participants |
| Objectives / indicators | – | – | full |
| Notifications | own | own | own |
| Statistics dashboard | – | – | read |
| Statistics citizen | own | own | own |

"–" means the endpoint returns `403` for that role.

---

## 2. Health

### `GET /health`
No auth. Also available at `GET /api/v1/health`.
```json
{ "success": true, "message": "OK", "data": { "status": "ok", "timestamp": "2026-01-01T10:00:00.000Z" } }
```

---

## 3. Authentication

### `POST /auth/register` — public
Body: `{ "firstName": "Amira", "lastName": "Ben Ali", "email": "amira@example.com", "password": "Secret123!", "phone": "+216 20 000 000" }`
- `firstName`, `lastName`: 2–60 chars. `email`: valid, unique (case-insensitive). `password`: min 8 chars. `phone`: optional.
- Always creates a `CITIZEN`. Response `201`:
```json
{ "success": true, "message": "Account created successfully", "data": {
  "token": "<jwt>",
  "user": { "id": 4, "firstName": "Amira", "lastName": "Ben Ali", "email": "amira@example.com", "phone": "+216 20 000 000", "role": "CITIZEN", "isActive": true, "createdAt": "...", "updatedAt": "..." }
} }
```
Errors: `409` email already exists, `422` validation.

### `POST /auth/login` — public
Body: `{ "email": "...", "password": "..." }` → `200 { token, user }`.
Errors: `401` "Invalid email or password", `403` "Account is deactivated".

### `GET /auth/me` — any authenticated role
→ `200 { user }`.

### `POST /auth/logout` — any authenticated role
Stateless; returns `200 { "message": "Logged out successfully" }` (client discards token).

**User object**
```json
{ "id": 1, "firstName": "Amina", "lastName": "Trabelsi", "email": "admin@waste.local", "phone": "+216 70 000 001", "role": "ADMIN", "isActive": true, "createdAt": "...", "updatedAt": "..." }
```

---

## 4. Users

- `GET /users/me` (any) → `{ user }`.
- `PATCH /users/me` (any) body `{ firstName?, lastName?, phone? }` → `{ user }`.
- `GET /users` (**ADMIN**) query `role?`, `search?` (name/email), `isActive?` (`true|false`), `page`, `limit`. Order: `createdAt desc`. → data `User[]`, meta.
- `POST /users` (**ADMIN**) body `{ firstName, lastName, email, password, role, phone?, isActive? }` → `201 { user }`. `409` duplicate email.
- `GET /users/:id` (**ADMIN**) → `{ user }`.
- `PATCH /users/:id` (**ADMIN**) body `{ firstName?, lastName?, email?, phone?, role?, isActive? }` → `{ user }`.
  - `409` if trying to demote/deactivate the last active admin, or if deactivating own account via this endpoint.
  - `409` duplicate email.
- `DELETE /users/:id` (**ADMIN**) → deactivates the user (`isActive=false`) → `200 { user }`. `400` on self; `409` if last active admin.

---

## 5. Waste categories

**Category object**
```json
{ "id": 1, "name": "Plastic", "description": "Plastic bottles, packaging...", "sortingInstructions": "Rinse, empty and flatten...", "imageUrl": "/api/v1/files/ab12.jpg", "isActive": true, "createdAt": "...", "updatedAt": "..." }
```
`imageUrl` may be `null`.

- `GET /categories` (any auth) query `search?`, `includeInactive?` (ADMIN only honours `true`), `page`, `limit`. Order: `name asc`. Inactive categories are hidden from non-admins. → data `Category[]`, meta.
- `GET /categories/:id` (any auth; inactive → `404` for non-admins) → `{ category }`.
- `POST /categories` (**ADMIN**, multipart or JSON) `{ name, description, sortingInstructions, imageUrl?, isActive? }` → `201 { category }`. `409` duplicate name.
- `PATCH /categories/:id` (**ADMIN**, multipart or JSON) any of the above fields (partial) → `{ category }`.
- `DELETE /categories/:id` (**ADMIN**) → if referenced by reports: soft-deactivate (`isActive=false`) and return `{ "deactivated": true, "category": {...} }`; otherwise hard delete and return `{ "deactivated": false }`.

---

## 6. Collection points

**Collection point object**
```json
{ "id": 1, "name": "Centre de collecte Bab Bhar", "description": "Main recycling drop-off", "address": "Avenue Habib Bourguiba, Tunis", "latitude": 36.8002, "longitude": 10.1815, "type": "RECYCLING_CENTER", "isActive": true, "distanceKm": 1.23, "createdAt": "...", "updatedAt": "..." }
```
`type` ∈ `RECYCLING_CENTER | COLLECTION_POINT | DROP_OFF | WASTE_BIN`. `distanceKm` is present only when `nearLat` & `nearLng` are supplied.

- `GET /collection-points` (any auth) query: `search?` (name/address/description), `type?`, `active?` (`true` default; `false` or `all` for ADMIN only), `nearLat?`, `nearLng?`, `radiusKm?` (default 10, max 100), `page`, `limit`.
  - Citizens always receive only active points.
  - When `nearLat` & `nearLng` are supplied: `distanceKm` computed (Haversine), results filtered to `distanceKm <= radiusKm`, sorted by distance ascending, then paginated. Both coordinates must be supplied together.
  - Otherwise sorted by `name asc`.
  - → data `CollectionPoint[]`, meta.
- `GET /collection-points/:id` (any auth; inactive only for ADMIN) → `{ collectionPoint }`.
- `POST /collection-points` (**ADMIN**) `{ name, description?, address, latitude, longitude, type, isActive? }` → `201 { collectionPoint }`.
  - `latitude` ∈ [-90, 90], `longitude` ∈ [-180, 180].
- `PATCH /collection-points/:id` (**ADMIN**) partial → `{ collectionPoint }`.
- `DELETE /collection-points/:id` (**ADMIN**) → `200 { "deleted": true }` (or `{ "deactivated": true }` if it cannot be removed; MVP hard-deletes).

---

## 7. Collection schedules

**Schedule object**
```json
{ "id": 1, "title": "Organic waste collection — Centre Ville", "area": "Centre Ville", "collectionDate": "2026-12-28", "startTime": "07:00", "endTime": "11:00",
  "wasteCategoryId": 4, "wasteCategory": { "id": 4, "name": "Organic waste" },
  "notes": "Leave bins outside before 07:00", "status": "SCHEDULED", "createdAt": "...", "updatedAt": "..." }
```
`status` ∈ `SCHEDULED | CANCELLED`. `wasteCategory` may be `null`.

- `GET /schedules` (any auth) query `from?` (`YYYY-MM-DD`), `to?`, `area?` (contains), `categoryId?`, `status?`, `upcoming?` (`true` → `collectionDate >= today` and `status = SCHEDULED`), `search?` (title/area/notes), `page`, `limit`. Order: `collectionDate asc, startTime asc`. → data `Schedule[]`, meta.
- `GET /schedules/:id` (any auth) → `{ schedule }`.
- `POST /schedules` (**ADMIN**) `{ title, area, collectionDate, startTime, endTime, wasteCategoryId?, notes? }` → `201 { schedule }`.
  - `collectionDate` must be a valid date; `startTime < endTime`; category if given must exist and be active.
  - Side effect: notification (`type: "SCHEDULE"`) to every active citizen: title `"New collection schedule"`, message `"<title> — <area> on <collectionDate> from <startTime> to <endTime>"`.
- `PATCH /schedules/:id` (**ADMIN**) partial → `{ schedule }`. Side effect: notification to active citizens `"Collection schedule updated"` (unless only internal/no-op? always on successful update of a SCHEDULED schedule including cancellation via status).
- `DELETE /schedules/:id` (**ADMIN**) → cancels the schedule (`status = CANCELLED`) → `200 { schedule }`. Notification to active citizens `"Collection schedule cancelled"`.

---

## 8. Waste reports

**Report list object**
```json
{ "id": 12, "description": "Overflowing bin near the school", "latitude": 36.81, "longitude": 10.18,
  "status": "PENDING", "adminNote": null,
  "categoryId": 1, "category": { "id": 1, "name": "Plastic" },
  "citizenId": 3, "citizen": { "id": 3, "firstName": "Youssef", "lastName": "Gharbi", "email": "citizen@waste.local" },
  "assignedOperatorId": null, "assignedOperator": null,
  "images": [ { "id": 1, "url": "/api/v1/files/5c9f.png", "mimeType": "image/png", "sizeBytes": 1234 } ],
  "createdAt": "...", "updatedAt": "..." }
```
`status` ∈ `PENDING | UNDER_REVIEW | VALIDATED | ASSIGNED | IN_PROGRESS | RESOLVED | REJECTED`.
The detail object (`GET /reports/:id`) additionally contains:
`"intervention": { "id": 3, "status": "PLANNED", "plannedDate": "2026-12-30", "operator": { "id": 2, "firstName": "...", "lastName": "..." }, "notes": null, "completionDate": null } | null`
(the latest non-cancelled intervention of the report, or `null`).

Report images are always required: **1 to 3 files** in `images` (JPEG/PNG/WEBP, ≤ 5 MB each). At least one image is required.

**Allowed status transitions (admin, `PATCH /reports/:id/status`)**
| From | To |
|---|---|
| `PENDING` | `UNDER_REVIEW`, `VALIDATED`, `REJECTED` |
| `UNDER_REVIEW` | `VALIDATED`, `REJECTED` |
| `VALIDATED` | `ASSIGNED` (only when an active intervention/operator is assigned; normally set automatically by creating an intervention), `REJECTED` |
| `ASSIGNED` | `IN_PROGRESS` (normally set automatically when the operator starts the intervention) |
| `IN_PROGRESS` | `RESOLVED` (only when the related intervention is `COMPLETED`; use `PATCH /interventions/:id/status`) |
| `RESOLVED` | — terminal |
| `REJECTED` | — terminal |

Any other transition → `400` with message `Invalid status transition from X to Y`.
`REJECTED` requires a non-empty `note` (`422`). The note is stored in `adminNote` (if `note` given on other transitions, it replaces `adminNote` when non-empty).

### Endpoints
- `POST /reports` (**CITIZEN** only, **multipart**) fields `categoryId`, `description?` (≤ 1000 chars), `latitude`, `longitude`, files `images` (1–3) → `201 { report }` with `status: "PENDING"`, `assignedOperatorId: null`.
  - Category must exist and be active (`400` otherwise).
  - `413` if a file is > 5 MB (`{ "message": "Image too large (max 5 MB)" }`); `422` if no image / too many images / unsupported type.
  - Side effect: notification to active admins (type `REPORT`): `"New waste report #<id>"`.
- `GET /reports` (any auth) query: `status?`, `categoryId?`, `search?` (description, id, citizen name/email), `from?`, `to?` (`YYYY-MM-DD`, on `createdAt`), `page`, `limit`.
  - ADMIN: all reports. OPERATOR: only reports where `assignedOperatorId = me` or an intervention of the report is assigned to me. CITIZEN: only own reports.
  - Order `createdAt desc`. → data `Report[]` (list objects, `intervention` omitted), meta.
- `GET /reports/:id` (ADMIN; owning CITIZEN; assigned OPERATOR; otherwise `403` / `404`) → `{ report }` (detail with `intervention`).
- `PATCH /reports/:id/status` (**ADMIN**) body `{ "status": "VALIDATED", "note": "Confirmed on site" }` → `200 { report }` (detail).
  - Notifications to the report's citizen: `type: "REPORT"`:
    - `VALIDATED` → title `"Report validated"`, message `"Your report #<id> has been validated."`
    - `REJECTED` → `"Report rejected"`, message `"Your report #<id> was rejected: <note>"`
    - `UNDER_REVIEW` → `"Report under review"`, message `"Your report #<id> is being reviewed."`
    - `IN_PROGRESS` → `"Intervention started"`, message `"Work on report #<id> has started."`
    - `RESOLVED` → `"Report resolved"`, message `"Your report #<id> has been resolved. Thank you for your contribution."`

---

## 9. Interventions

**Intervention object**
```json
{ "id": 3, "reportId": 12, "operatorId": 2,
  "operator": { "id": 2, "firstName": "Karim", "lastName": "Mansour", "email": "operator@waste.local" },
  "report": { "id": 12, "status": "ASSIGNED", "description": "...", "latitude": 36.81, "longitude": 10.18, "category": { "id": 1, "name": "Plastic" }, "citizen": { "id": 3, "firstName": "Youssef", "lastName": "Gharbi" }, "images": [ { "id": 1, "url": "/api/v1/files/x.png", "mimeType": "image/png", "sizeBytes": 1234 } ] },
  "plannedDate": "2026-12-30", "status": "PLANNED", "notes": null, "completionDate": null, "createdAt": "...", "updatedAt": "..." }
```
`status` ∈ `PLANNED | IN_PROGRESS | COMPLETED | CANCELLED`.

**Allowed status transitions (`PATCH /interventions/:id/status`)**
| From | To | Who |
|---|---|---|
| `PLANNED` | `IN_PROGRESS` | ADMIN or assigned OPERATOR |
| `PLANNED` | `CANCELLED` | ADMIN only |
| `IN_PROGRESS` | `COMPLETED` | ADMIN or assigned OPERATOR |
| `IN_PROGRESS` | `CANCELLED` | ADMIN only |
Any other → `400`. Operators cannot modify interventions that are not assigned to them (`403`).

Side effects:
- `IN_PROGRESS` → report.status = `IN_PROGRESS`; notify citizen `"Intervention started"`.
- `COMPLETED` → `completionDate = now`; report stays `IN_PROGRESS` (the admin marks the report `RESOLVED` afterwards); notify citizen `"Intervention completed"` / `"The intervention for report #<id> is complete and awaiting final validation."`.
- `CANCELLED` → report.status = `VALIDATED`, report.assignedOperatorId = null; notify citizen `"Intervention cancelled"`; notify operator `"Intervention cancelled"`.
- `note`/`notes` supplied with the status change is appended to `notes` as a new line.

### Endpoints
- `GET /interventions` (ADMIN, OPERATOR) query `status?`, `operatorId?` (ADMIN only; ignored for operators), `reportId?`, `search?` (report id, operator name, notes), `page`, `limit`. Order `createdAt desc`. OPERATOR sees only own. → data `Intervention[]`, meta.
- `GET /interventions/:id` (ADMIN or assigned OPERATOR) → `{ intervention }`.
- `POST /interventions` (**ADMIN**) `{ reportId, operatorId, plannedDate, notes? }` → `201 { intervention }`.
  - Report must exist and be `VALIDATED` (`400` `"Report must be VALIDATED before assigning an intervention"`).
  - Operator must exist, be active and have role `OPERATOR` (`400` `"Assigned user is not an active field operator"`).
  - No existing `PLANNED` / `IN_PROGRESS` intervention for the report (`409` `"Report already has an active intervention"`).
  - Side effect: report.status = `ASSIGNED`, report.assignedOperatorId = operatorId. Notify operator (`"New intervention assigned"`, `"Report #<id> — planned for <plannedDate>"`) and citizen (`"Operator assigned"`, `"A field operator has been assigned to report #<id>."`).
- `PATCH /interventions/:id` (**ADMIN**) partial `{ operatorId?, plannedDate?, notes? }` → `{ intervention }`.
  - Not allowed if intervention is `COMPLETED` or `CANCELLED` (`400`).
  - Changing `operatorId` requires another active operator and updates `report.assignedOperatorId`; notifies the new operator. Notifies citizen when operator or plannedDate changes.
- `PATCH /interventions/:id/notes` (**ADMIN** or assigned **OPERATOR**) `{ notes }` (non-empty, ≤ 2000 chars) → appends the text as a new line to `notes` → `200 { intervention }`. Not allowed if `CANCELLED` (`400`).
- `PATCH /interventions/:id/status` (**ADMIN** or assigned **OPERATOR**) `{ status, notes? }` → `{ intervention }` (with updated `report`).
- `DELETE /interventions/:id` (**ADMIN**) → cancels only if `PLANNED` or `IN_PROGRESS` (same effects as `CANCELLED`); `400` otherwise. Returns `200 { intervention }`.

---

## 10. Awareness campaigns

**Campaign object**
```json
{ "id": 1, "title": "Clean Beach Day", "description": "Join us...", "startDate": "2026-12-20", "endDate": "2027-01-15",
  "imageUrl": "/api/v1/files/camp.jpg", "status": "PUBLISHED", "participantsCount": 12, "joined": false,
  "createdBy": { "id": 1, "firstName": "Amina", "lastName": "Trabelsi" }, "createdAt": "...", "updatedAt": "..." }
```
- `status` ∈ `DRAFT | PUBLISHED | DEACTIVATED`. `joined` is `true` when the current user participates. `participantsCount` is the number of participants.
- `startDate <= endDate` required.

### Endpoints
- `GET /campaigns` (any auth) query `status?` (ADMIN only; non-admins always get `PUBLISHED`), `search?` (title/description), `page`, `limit`. Order `startDate desc`. → data `Campaign[]`, meta.
- `GET /campaigns/:id` (any auth; non-admins get `404` unless `PUBLISHED`) → `{ campaign }`. ADMIN response also includes `participants: [{ userId, firstName, lastName, email, joinedAt }]`.
- `POST /campaigns` (**ADMIN**, multipart or JSON) `{ title, description, startDate, endDate, imageUrl?, status? }` → `201 { campaign }`. `status` default `DRAFT`.
- `PATCH /campaigns/:id` (**ADMIN**, multipart or JSON) partial (includes `status` to publish/deactivate) → `{ campaign }`.
- `DELETE /campaigns/:id` (**ADMIN**) → sets status `DEACTIVATED` → `200 { campaign }`.
- `POST /campaigns/:id/join` (**CITIZEN**) → `200 { "joined": true, "alreadyJoined": false, "participantsCount": 13 }`.
  - `404` campaign not found / not PUBLISHED. `400` if today is outside `[startDate, endDate]` (`"Campaign is not active"`).
  - Idempotent: joining twice returns `200 { joined: true, alreadyJoined: true, participantsCount }`.
- `GET /campaigns/:id/participants` (**ADMIN**) → data `[{ userId, firstName, lastName, email, joinedAt }]`, meta.

---

## 11. Environmental objectives & indicators (ODD)

**Indicator object**
```json
{ "id": 1, "objectiveId": 1, "name": "Validated reports", "description": "Number of reports validated by the team", "unit": "reports", "targetValue": 500, "currentValue": 120, "period": "2026", "createdAt": "...", "updatedAt": "..." }
```
**Objective object**
```json
{ "id": 1, "title": "Improve waste collection", "description": "ODD 11 — sustainable cities", "period": "2026", "startDate": "2026-01-01", "endDate": "2026-12-31", "indicators": [ Indicator... ], "createdAt": "...", "updatedAt": "..." }
```
`startDate`/`endDate` optional (`null`).

### Endpoints (all **ADMIN**)
- `GET /objectives` → data `Objective[]` (with `indicators`), ordered `createdAt desc`. Not paginated.
- `POST /objectives` `{ title, description?, period, startDate?, endDate?, indicators?: [{ name, description?, unit?, targetValue, currentValue?, period? }] }` → `201 { objective }`.
- `GET /objectives/:id` → `{ objective }`.
- `PATCH /objectives/:id` partial `{ title?, description?, period?, startDate?, endDate? }` → `{ objective }`.
- `DELETE /objectives/:id` → deletes objective and its indicators → `200 { "deleted": true }`.
- `POST /objectives/:objectiveId/indicators` `{ name, description?, unit?, targetValue, currentValue?, period? }` → `201 { indicator }` (`period` defaults to the objective period).
- `PATCH /indicators/:id` partial `{ name?, description?, unit?, targetValue?, currentValue?, period? }` → `200 { indicator }`.
- `DELETE /indicators/:id` → `200 { "deleted": true }`.

---

## 12. Notifications

**Notification object**
```json
{ "id": 5, "title": "Report validated", "message": "Your report #12 has been validated.", "type": "REPORT", "isRead": false, "createdAt": "..." }
```
`type` ∈ `REPORT | INTERVENTION | SCHEDULE | CAMPAIGN | SYSTEM`.

- `GET /notifications` (any auth) query `unread?` (`true` → only unread), `page`, `limit`. Own notifications only, order `createdAt desc`. `meta` additionally contains `unreadCount` (total unread for the user).
- `PATCH /notifications/:id/read` (own) → `200 { notification }` (`404` if not own / missing).
- `POST /notifications/read-all` (own) → `200 { "updated": 4 }`.
- `DELETE /notifications/:id` (own) → `200 { "deleted": true }`.

---

## 13. Statistics

### `GET /statistics/dashboard` (**ADMIN**)
```json
{ "success": true, "message": "OK", "data": {
  "reports": { "total": 10, "pending": 2, "underReview": 0, "validated": 1, "assigned": 1, "inProgress": 1, "resolved": 4, "rejected": 1 },
  "collectionPoints": { "total": 6, "active": 6 },
  "interventions": { "total": 5, "planned": 1, "inProgress": 1, "completed": 3, "cancelled": 0 },
  "campaigns": { "total": 3, "active": 1, "published": 2, "draft": 1, "deactivated": 0, "participations": 4 },
  "users": { "citizens": 5, "operators": 2, "admins": 1 },
  "categories": { "total": 6, "active": 6 },
  "reportsByCategory": [ { "categoryId": 1, "categoryName": "Plastic", "count": 3 } ],
  "reportsByStatus": [ { "status": "PENDING", "count": 2 } ],
  "reportsLast7Days": [ { "date": "2026-12-20", "count": 1 } ],
  "indicators": [ { "id": 1, "name": "Validated reports", "unit": "reports", "targetValue": 500, "currentValue": 120, "progressPercent": 24, "period": "2026", "objectiveId": 1, "objectiveTitle": "Improve waste collection" } ]
} }
```
- `campaigns.active` = PUBLISHED campaigns where `startDate <= today <= endDate`.
- `reportsLast7Days` always contains 7 entries ending today, zero-filled.
- `progressPercent` = `min(100, round(currentValue / targetValue * 100))` (0 when targetValue ≤ 0).

### `GET /statistics/citizen` (any authenticated user; own data)
```json
{ "success": true, "message": "OK", "data": {
  "reportsSubmitted": 4, "reportsResolved": 1, "reportsPending": 1, "reportsInProgress": 1, "reportsRejected": 0, "validatedReports": 2,
  "campaignsJoined": 1, "notificationsUnread": 3,
  "contributions": [ { "label": "Reports submitted", "value": 4 }, { "label": "Reports validated", "value": 2 }, { "label": "Reports resolved", "value": 1 }, { "label": "Campaigns joined", "value": 1 } ]
} }
```
- Count definitions for the authenticated user's reports:
  - `reportsPending` = `PENDING` + `UNDER_REVIEW`
  - `reportsInProgress` = `ASSIGNED` + `IN_PROGRESS`
  - `validatedReports` = `VALIDATED` + `ASSIGNED` + `IN_PROGRESS` + `RESOLVED`
  - `reportsResolved` = `RESOLVED`, `reportsRejected` = `REJECTED`
  - `reportsSubmitted` = all of the user's reports
- `reportsByStatus` only lists statuses with a non-zero count (ordered `PENDING → RESOLVED → REJECTED`); `reportsByCategory` lists every category (zero-filled).
- `progressPercent` is capped at 100.
- No endpoint claims recycled quantities or pollution reductions: the platform only aggregates factual report, intervention, campaign and account records.

---

## 14. Demo / seed accounts (created by `npm run seed` in `backend/`)

| Role | Email | Password |
|---|---|---|
| ADMIN | `admin@waste.local` | `Admin123!` |
| OPERATOR | `operator@waste.local` | `Operator123!` |
| OPERATOR | `operator2@waste.local` | `Operator123!` |
| CITIZEN | `citizen@waste.local` | `Citizen123!` |
| CITIZEN | `citizen2@waste.local` | `Citizen123!` |

Seed data is anchored around Tunis, Tunisia (lat ≈ 36.80, lng ≈ 10.18).

---

## 15. Acceptance workflow mapped to API calls

| Step | Call |
|---|---|
| 1. Citizen registers | `POST /auth/register` |
| 2. Citizen logs in | `POST /auth/login` |
| 3. Citizen creates report | `POST /reports` (multipart) |
| 4. Photo uploaded | `images` part → `images[].url` |
| 5. GPS coordinates recorded | `latitude`, `longitude` |
| 6. Saved in MySQL | `status = PENDING` via Prisma |
| 7. Admin logs in | `POST /auth/login` (web) |
| 8. Admin sees report | `GET /reports?status=PENDING` |
| 9. Admin views photo & location | `GET /api/v1/files/:name` + Leaflet map |
| 10. Admin validates | `PATCH /reports/:id/status { status: "VALIDATED" }` |
| 11. Admin assigns intervention | `POST /interventions { reportId, operatorId, plannedDate }` → report `ASSIGNED` |
| 12. Operator updates intervention | `PATCH /interventions/:id/status { status: "IN_PROGRESS" }` then `COMPLETED` |
| 13. Admin resolves report | `PATCH /reports/:id/status { status: "RESOLVED" }` |
| 14. Citizen sees status | `GET /reports/:id` → `RESOLVED`, notifications in `GET /notifications` |
| 15. Dashboard updated | `GET /statistics/dashboard` |
