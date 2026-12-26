/* eslint-disable no-console */
const path = require('path');
const fs = require('fs');

process.env.NODE_ENV = 'test';
require('dotenv').config({ path: path.join(__dirname, '..', '.env.test'), override: true });

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');

const app = require('../src/app');
const prisma = require('../src/config/database');
const env = require('../src/config/environment');

const API = '/api/v1';
const PASSWORD = 'Password123!';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const ctx = {};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const login = async (email, password = PASSWORD) => {
  const res = await request(app).post(`${API}/auth/login`).send({ email, password });
  return res;
};

const tokenFor = async (email) => {
  const res = await login(email);
  assert.equal(res.status, 200, `login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.data.token;
};

const submitReport = (token, overrides = {}) => {
  const data = {
    categoryId: ctx.plastic.id,
    description: 'Overflowing public bin near the school',
    latitude: '36.81',
    longitude: '10.18',
    images: [PNG],
    ...overrides,
  };
  const req = request(app).post(`${API}/reports`).set(bearer(token));
  if (data.categoryId !== undefined) req.field('categoryId', String(data.categoryId));
  if (data.description !== undefined) req.field('description', String(data.description));
  if (data.latitude !== undefined) req.field('latitude', String(data.latitude));
  if (data.longitude !== undefined) req.field('longitude', String(data.longitude));
  (data.images || []).forEach((image, index) => {
    if (Buffer.isBuffer(image)) {
      req.attach('images', image, { filename: `photo-${index}.png`, contentType: 'image/png' });
    } else {
      req.attach('images', image.buffer, { filename: image.filename, contentType: image.contentType });
    }
  });
  return req;
};

const createValidatedReport = async (citizenToken, overrides = {}) => {
  const created = await submitReport(citizenToken, overrides);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data.report.id;
  const validated = await request(app)
    .patch(`${API}/reports/${id}/status`)
    .set(bearer(ctx.adminToken))
    .send({ status: 'VALIDATED' });
  assert.equal(validated.status, 200, JSON.stringify(validated.body));
  return id;
};

const resetDb = async () => {
  fs.rmSync(env.UPLOAD_DIR, { recursive: true, force: true });
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

  await prisma.notification.deleteMany();
  await prisma.campaignParticipant.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.intervention.deleteMany();
  await prisma.reportImage.deleteMany();
  await prisma.report.deleteMany();
  await prisma.collectionSchedule.deleteMany();
  await prisma.environmentalIndicator.deleteMany();
  await prisma.environmentalObjective.deleteMany();
  await prisma.collectionPoint.deleteMany();
  await prisma.wasteCategory.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  const roleIds = {};
  for (const name of ['CITIZEN', 'ADMIN', 'OPERATOR']) {
    const role = await prisma.role.create({ data: { name } });
    roleIds[name] = role.id;
  }
  const hash = await bcrypt.hash(PASSWORD, 4);
  const mkUser = (email, firstName, lastName, role) =>
    prisma.user.create({
      data: { email, firstName, lastName, passwordHash: hash, roleId: roleIds[role] },
    });

  ctx.admin = await mkUser('admin@test.local', 'Amina', 'Admin', 'ADMIN');
  ctx.operator = await mkUser('operator@test.local', 'Karim', 'Operator', 'OPERATOR');
  ctx.operator2 = await mkUser('operator2@test.local', 'Sonia', 'Operator', 'OPERATOR');
  ctx.citizen = await mkUser('citizen@test.local', 'Youssef', 'Citizen', 'CITIZEN');
  ctx.citizen2 = await mkUser('citizen2@test.local', 'Amira', 'Citizen', 'CITIZEN');

  ctx.plastic = await prisma.wasteCategory.create({
    data: { name: 'Plastic', description: 'Plastic waste', sortingInstructions: 'Rinse and flatten.' },
  });
  ctx.glass = await prisma.wasteCategory.create({
    data: { name: 'Glass', description: 'Glass waste', sortingInstructions: 'Rinse, do not break.' },
  });

  ctx.adminToken = await tokenFor(ctx.admin.email);
  ctx.operatorToken = await tokenFor(ctx.operator.email);
  ctx.operator2Token = await tokenFor(ctx.operator2.email);
  ctx.citizenToken = await tokenFor(ctx.citizen.email);
  ctx.citizen2Token = await tokenFor(ctx.citizen2.email);
};

before(() => {
  assert.match(env.DATABASE_URL, /_test/, 'Tests must run against the dedicated *_test database');
});

beforeEach(async () => {
  await resetDb();
});

after(async () => {
  await prisma.$disconnect();
});

// ---------------------------------------------------------------------------
// Health & basics
// ---------------------------------------------------------------------------

test('health endpoint responds with the standard envelope', async () => {
  const res = await request(app).get(`${API}/health`);
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.status, 'ok');

  const root = await request(app).get('/health');
  assert.equal(root.status, 200);
});

test('unknown routes and malformed JSON return consistent error envelopes', async () => {
  const missing = await request(app).get(`${API}/does-not-exist`);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.success, false);
  assert.match(missing.body.message, /Route not found/);

  const malformed = await request(app)
    .post(`${API}/auth/login`)
    .set('Content-Type', 'application/json')
    .send('{"email": ');
  assert.equal(malformed.status, 400);
  assert.equal(malformed.body.success, false);
});

// ---------------------------------------------------------------------------
// Module A — Authentication & users
// ---------------------------------------------------------------------------

test('authentication: register, login, me, logout, validation and duplicates', async () => {
  const registerRes = await request(app).post(`${API}/auth/register`).send({
    firstName: 'Amira',
    lastName: 'Ben Ali',
    email: 'Amira.New@Example.com',
    password: 'StrongPass1!',
    phone: '+216 20 000 000',
  });
  assert.equal(registerRes.status, 201);
  assert.equal(registerRes.body.success, true);
  assert.ok(registerRes.body.data.token);
  assert.equal(registerRes.body.data.user.email, 'amira.new@example.com');
  assert.equal(registerRes.body.data.user.role, 'CITIZEN');
  assert.equal(registerRes.body.data.user.passwordHash, undefined);

  // Self-registration cannot choose a role.
  const forcedRole = await request(app).post(`${API}/auth/register`).send({
    firstName: 'Hacker',
    lastName: 'Person',
    email: 'hacker@example.com',
    password: 'StrongPass1!',
    role: 'ADMIN',
  });
  assert.equal(forcedRole.status, 201);
  assert.equal(forcedRole.body.data.user.role, 'CITIZEN');

  // Duplicate email (case-insensitive) → 409
  const duplicate = await request(app).post(`${API}/auth/register`).send({
    firstName: 'Another',
    lastName: 'Person',
    email: 'AMIRA.NEW@example.com',
    password: 'StrongPass1!',
  });
  assert.equal(duplicate.status, 409);

  // Validation errors → 422 with field errors
  const invalid = await request(app).post(`${API}/auth/register`).send({
    firstName: 'A',
    lastName: '',
    email: 'not-an-email',
    password: 'short',
  });
  assert.equal(invalid.status, 422);
  assert.equal(invalid.body.success, false);
  assert.ok(Array.isArray(invalid.body.errors));
  const fields = invalid.body.errors.map((e) => e.field);
  for (const field of ['firstName', 'lastName', 'email', 'password']) assert.ok(fields.includes(field));

  // Password is hashed in the database
  const dbUser = await prisma.user.findUnique({ where: { email: 'amira.new@example.com' } });
  assert.notEqual(dbUser.passwordHash, 'StrongPass1!');
  assert.match(dbUser.passwordHash, /^\$2[aby]\$/);

  // Login failures
  assert.equal((await login('amira.new@example.com', 'WrongPass1!')).status, 401);
  assert.equal((await login('unknown@example.com')).status, 401);
  assert.equal((await request(app).post(`${API}/auth/login`).send({ email: '', password: '' })).status, 422);

  // Login success (email is normalised to lowercase)
  const loginRes = await login('AMIRA.NEW@example.com', 'StrongPass1!');
  assert.equal(loginRes.status, 200);
  const token = loginRes.body.data.token;

  // /auth/me
  const meRes = await request(app).get(`${API}/auth/me`).set(bearer(token));
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.email, 'amira.new@example.com');

  assert.equal((await request(app).get(`${API}/auth/me`)).status, 401);
  assert.equal((await request(app).get(`${API}/auth/me`).set(bearer('not-a-token'))).status, 401);

  // Logout
  const logoutRes = await request(app).post(`${API}/auth/logout`).set(bearer(token));
  assert.equal(logoutRes.status, 200);

  // Invalid token role claim cannot grant access (role is always read from DB)
  assert.equal((await request(app).get(`${API}/users`).set(bearer(token))).status, 403);
});

test('role-based access control across modules', async () => {
  const asCitizen = (method, url) => request(app)[method](`${API}${url}`).set(bearer(ctx.citizenToken));
  const asOperator = (method, url) => request(app)[method](`${API}${url}`).set(bearer(ctx.operatorToken));
  const asAdmin = (method, url) => request(app)[method](`${API}${url}`).set(bearer(ctx.adminToken));

  // Users management is admin-only
  assert.equal((await asCitizen('get', '/users')).status, 403);
  assert.equal((await asOperator('get', '/users')).status, 403);
  assert.equal((await asAdmin('get', '/users')).status, 200);

  // Dashboard stats are admin-only, citizen stats are personal
  assert.equal((await asCitizen('get', '/statistics/dashboard')).status, 403);
  assert.equal((await asOperator('get', '/statistics/dashboard')).status, 403);
  assert.equal((await asAdmin('get', '/statistics/dashboard')).status, 200);
  assert.equal((await asCitizen('get', '/statistics/citizen')).status, 200);
  assert.equal((await asOperator('get', '/statistics/citizen')).status, 200);

  // Interventions: admin & operator only
  assert.equal((await asCitizen('get', '/interventions')).status, 403);
  assert.equal((await asOperator('get', '/interventions')).status, 200);
  assert.equal((await asAdmin('get', '/interventions')).status, 200);

  // Objectives & indicators: admin only
  assert.equal((await asCitizen('get', '/objectives')).status, 403);
  assert.equal((await asOperator('get', '/objectives')).status, 403);
  assert.equal((await asAdmin('get', '/objectives')).status, 200);
  assert.equal(
    (await asCitizen('post', '/objectives').send({ title: 'Nope', period: '2026' })).status,
    403
  );
  assert.equal((await asCitizen('patch', '/indicators/1').send({ currentValue: 10 })).status, 403);

  // Only citizens can submit reports, only admins can change statuses
  const reportRes = await submitReport(ctx.citizenToken);
  assert.equal(reportRes.status, 201);
  const reportId = reportRes.body.data.report.id;
  assert.equal(
    (await request(app).post(`${API}/reports`).set(bearer(ctx.operatorToken)).field('categoryId', String(ctx.plastic.id))).status,
    403
  );
  assert.equal(
    (await request(app).patch(`${API}/reports/${reportId}/status`).set(bearer(ctx.citizenToken)).send({ status: 'VALIDATED' })).status,
    403
  );
  assert.equal(
    (await request(app).patch(`${API}/reports/${reportId}/status`).set(bearer(ctx.operatorToken)).send({ status: 'VALIDATED' })).status,
    403
  );

  // Mutations on categories/collection points/schedules/campaigns are admin-only
  for (const [method, url, body] of [
    ['post', '/categories', { name: 'X1', description: 'Description', sortingInstructions: 'Instructions' }],
    ['post', '/collection-points', { name: 'P', address: 'Addr', latitude: 36.8, longitude: 10.1, type: 'DROP_OFF' }],
    ['post', '/schedules', { title: 'T', area: 'A', collectionDate: addDays(today(), 1), startTime: '08:00', endTime: '09:00' }],
    ['post', '/campaigns', { title: 'Cam', description: 'Long enough description', startDate: today(), endDate: addDays(today(), 2) }],
  ]) {
    assert.equal((await asCitizen(method, url).send(body)).status, 403, `citizen ${method} ${url}`);
    assert.equal((await asOperator(method, url).send(body)).status, 403, `operator ${method} ${url}`);
  }
  assert.equal((await asOperator('post', '/campaigns/1/join')).status, 403);

  // Unauthenticated requests are rejected
  assert.equal((await request(app).get(`${API}/categories`)).status, 401);
  assert.equal((await request(app).get(`${API}/reports`)).status, 401);

  // Deactivated accounts lose access immediately
  await prisma.user.update({ where: { id: ctx.citizen2.id }, data: { isActive: false } });
  assert.equal((await login(ctx.citizen2.email)).status, 403);
  assert.equal((await request(app).get(`${API}/auth/me`).set(bearer(ctx.citizen2Token))).status, 401);
});

test('user management: profile, creation, updates, last-admin and self-protection rules', async () => {
  // Own profile
  const meRes = await request(app)
    .patch(`${API}/users/me`)
    .set(bearer(ctx.citizenToken))
    .send({ firstName: 'Youssef Updated', phone: '+216 99 999 999', role: 'ADMIN', isActive: false });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.data.user.firstName, 'Youssef Updated');
  assert.equal(meRes.body.data.user.phone, '+216 99 999 999');
  assert.equal(meRes.body.data.user.role, 'CITIZEN');

  const getMe = await request(app).get(`${API}/users/me`).set(bearer(ctx.citizenToken));
  assert.equal(getMe.body.data.user.firstName, 'Youssef Updated');

  // Admin creates an operator
  const created = await request(app).post(`${API}/users`).set(bearer(ctx.adminToken)).send({
    firstName: 'New',
    lastName: 'Operator',
    email: 'new.operator@test.local',
    password: 'OperatorPass1!',
    role: 'OPERATOR',
    phone: '+216 70 000 000',
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.user.role, 'OPERATOR');
  const newOperatorId = created.body.data.user.id;

  const duplicate = await request(app).post(`${API}/users`).set(bearer(ctx.adminToken)).send({
    firstName: 'Dup',
    lastName: 'Operator',
    email: 'new.operator@test.local',
    password: 'OperatorPass1!',
    role: 'OPERATOR',
  });
  assert.equal(duplicate.status, 409);

  // New operator can log in
  const newLogin = await login('new.operator@test.local', 'OperatorPass1!');
  assert.equal(newLogin.status, 200);

  // Update user details and role
  const updated = await request(app)
    .patch(`${API}/users/${newOperatorId}`)
    .set(bearer(ctx.adminToken))
    .send({ lastName: 'Supervisor', role: 'ADMIN', isActive: true });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.user.lastName, 'Supervisor');
  assert.equal(updated.body.data.user.role, 'ADMIN');

  // Self-deactivation / demotion rules
  const selfDeactivate = await request(app)
    .patch(`${API}/users/${ctx.admin.id}`)
    .set(bearer(ctx.adminToken))
    .send({ isActive: false });
  assert.equal(selfDeactivate.status, 409);

  const selfDelete = await request(app).delete(`${API}/users/${ctx.admin.id}`).set(bearer(ctx.adminToken));
  assert.equal(selfDelete.status, 400);

  // There are two active admins now; deactivating the other one is allowed
  const deactivateOtherAdmin = await request(app)
    .delete(`${API}/users/${newOperatorId}`)
    .set(bearer(ctx.adminToken));
  assert.equal(deactivateOtherAdmin.status, 200);
  assert.equal(deactivateOtherAdmin.body.data.user.isActive, false);

  // Now ctx.admin is the last active admin: demotion must be refused
  const demoteLastAdmin = await request(app)
    .patch(`${API}/users/${ctx.admin.id}`)
    .set(bearer(ctx.adminToken))
    .send({ role: 'CITIZEN' });
  assert.equal(demoteLastAdmin.status, 409);
  assert.match(demoteLastAdmin.body.message, /last active administrator/i);

  // Listing + filters + pagination
  const listAll = await request(app).get(`${API}/users?limit=2&page=1`).set(bearer(ctx.adminToken));
  assert.equal(listAll.status, 200);
  assert.equal(listAll.body.data.length, 2);
  assert.equal(listAll.body.meta.limit, 2);
  assert.equal(listAll.body.meta.total, 6);

  const operators = await request(app).get(`${API}/users?role=OPERATOR`).set(bearer(ctx.adminToken));
  assert.equal(operators.body.data.every((u) => u.role === 'OPERATOR'), true);
  assert.equal(operators.body.meta.total, 2);

  const search = await request(app).get(`${API}/users?search=amira`).set(bearer(ctx.adminToken));
  assert.equal(search.body.meta.total, 1);
  assert.equal(search.body.data[0].email, ctx.citizen2.email);

  const activeFilter = await request(app).get(`${API}/users?isActive=false`).set(bearer(ctx.adminToken));
  assert.equal(activeFilter.body.meta.total, 1);

  // GET by id & not found
  assert.equal((await request(app).get(`${API}/users/${ctx.operator.id}`).set(bearer(ctx.adminToken))).status, 200);
  assert.equal((await request(app).get(`${API}/users/99999`).set(bearer(ctx.adminToken))).status, 404);
});

// ---------------------------------------------------------------------------
// Module E — Waste categories
// ---------------------------------------------------------------------------

test('waste categories: CRUD, image upload, protected file access and deactivation', async () => {
  const list = await request(app).get(`${API}/categories`).set(bearer(ctx.citizenToken));
  assert.equal(list.status, 200);
  assert.equal(list.body.meta.total, 2);

  // Create (multipart with image)
  const createRes = await request(app)
    .post(`${API}/categories`)
    .set(bearer(ctx.adminToken))
    .field('name', 'Metal')
    .field('description', 'Metal cans and lids')
    .field('sortingInstructions', 'Rinse cans and flatten them.')
    .attach('image', PNG, { filename: 'metal.png', contentType: 'image/png' });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
  const metal = createRes.body.data.category;
  assert.equal(metal.name, 'Metal');
  assert.equal(metal.isActive, true);
  assert.match(metal.imageUrl, /^\/api\/v1\/files\/[0-9a-f-]{36}\.png$/);

  // Protected image access
  assert.equal((await request(app).get(metal.imageUrl)).status, 401);
  const imageRes = await request(app).get(metal.imageUrl).set(bearer(ctx.citizenToken));
  assert.equal(imageRes.status, 200);
  assert.match(imageRes.headers['content-type'], /image\/png/);

  // Duplicate name
  const duplicate = await request(app)
    .post(`${API}/categories`)
    .set(bearer(ctx.adminToken))
    .send({ name: 'Metal', description: 'Duplicate category', sortingInstructions: 'No instructions' });
  assert.equal(duplicate.status, 409);

  // Validation — unsupported file type
  const badFile = await request(app)
    .post(`${API}/categories`)
    .set(bearer(ctx.adminToken))
    .field('name', 'Text file')
    .field('description', 'Bad upload')
    .field('sortingInstructions', 'Should fail')
    .attach('image', Buffer.from('not an image'), { filename: 'note.txt', contentType: 'text/plain' });
  assert.equal(badFile.status, 422);

  // Validation — missing fields
  const invalid = await request(app).post(`${API}/categories`).set(bearer(ctx.adminToken)).send({ name: 'A' });
  assert.equal(invalid.status, 422);

  // Update
  const updateRes = await request(app)
    .patch(`${API}/categories/${metal.id}`)
    .set(bearer(ctx.adminToken))
    .send({ description: 'Updated metal description', isActive: false });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.body.data.category.description, 'Updated metal description');
  assert.equal(updateRes.body.data.category.isActive, false);

  // Inactive categories are hidden from citizens but visible to admins with includeInactive
  const citizenList = await request(app).get(`${API}/categories`).set(bearer(ctx.citizenToken));
  assert.equal(citizenList.body.data.some((c) => c.id === metal.id), false);
  const citizenListFlag = await request(app)
    .get(`${API}/categories?includeInactive=true`)
    .set(bearer(ctx.citizenToken));
  assert.equal(citizenListFlag.body.data.some((c) => c.id === metal.id), false);
  const adminList = await request(app)
    .get(`${API}/categories?includeInactive=true&limit=100`)
    .set(bearer(ctx.adminToken));
  assert.equal(adminList.body.data.some((c) => c.id === metal.id), true);
  assert.equal((await request(app).get(`${API}/categories/${metal.id}`).set(bearer(ctx.citizenToken))).status, 404);
  assert.equal((await request(app).get(`${API}/categories/${metal.id}`).set(bearer(ctx.adminToken))).status, 200);

  // Deleting an unused category removes it
  const deleteUnused = await request(app).delete(`${API}/categories/${metal.id}`).set(bearer(ctx.adminToken));
  assert.equal(deleteUnused.status, 200);
  assert.equal(deleteUnused.body.data.deactivated, false);

  // Deleting a category referenced by a report only deactivates it
  ctx.plastic = await prisma.wasteCategory.update({ where: { id: ctx.plastic.id }, data: { isActive: true } });
  const reportRes = await submitReport(ctx.citizenToken);
  assert.equal(reportRes.status, 201);
  const deleteUsed = await request(app).delete(`${API}/categories/${ctx.plastic.id}`).set(bearer(ctx.adminToken));
  assert.equal(deleteUsed.status, 200);
  assert.equal(deleteUsed.body.data.deactivated, true);
  assert.equal(deleteUsed.body.data.category.isActive, false);

  // Search works
  const searched = await request(app).get(`${API}/categories?search=Glass`).set(bearer(ctx.citizenToken));
  assert.equal(searched.body.meta.total, 1);
  assert.equal(searched.body.data[0].name, 'Glass');

  // Max file size is enforced (413)
  const bigPng = Buffer.alloc(5 * 1024 * 1024 + 10, 1);
  const tooBig = await request(app)
    .post(`${API}/categories`)
    .set(bearer(ctx.adminToken))
    .field('name', 'Too big')
    .field('description', 'Too big image')
    .field('sortingInstructions', 'Should fail')
    .attach('image', bigPng, { filename: 'big.png', contentType: 'image/png' });
  assert.equal(tooBig.status, 413);
  assert.match(tooBig.body.message, /too large/i);
});

// ---------------------------------------------------------------------------
// Module C — Collection points
// ---------------------------------------------------------------------------

test('collection points: CRUD, nearby search (Haversine), filters and status', async () => {
  const points = [
    { name: 'Near Point', address: 'Centre Ville, Tunis', latitude: 36.8065, longitude: 10.1815, type: 'COLLECTION_POINT' },
    { name: 'Medium Point', address: 'El Menzah, Tunis', latitude: 36.839, longitude: 10.163, type: 'RECYCLING_CENTER' },
    { name: 'Far Point', address: 'La Marsa', latitude: 36.8782, longitude: 10.3247, type: 'DROP_OFF' },
  ];
  const created = [];
  for (const p of points) {
    const res = await request(app).post(`${API}/collection-points`).set(bearer(ctx.adminToken)).send(p);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    created.push(res.body.data.collectionPoint);
  }
  assert.equal(created[0].latitude, 36.8065);
  assert.equal(created[0].type, 'COLLECTION_POINT');

  // Validation
  const badLat = await request(app).post(`${API}/collection-points`).set(bearer(ctx.adminToken)).send({
    name: 'Invalid', address: 'Somewhere', latitude: 100, longitude: 10, type: 'DROP_OFF',
  });
  assert.equal(badLat.status, 422);
  const badType = await request(app).post(`${API}/collection-points`).set(bearer(ctx.adminToken)).send({
    name: 'Invalid type', address: 'Somewhere', latitude: 36.8, longitude: 10.1, type: 'AIRPORT',
  });
  assert.equal(badType.status, 422);

  // Nearby search: sorted by distance, radius filter applied
  const near = await request(app)
    .get(`${API}/collection-points?nearLat=36.8065&nearLng=10.1815&radiusKm=6`)
    .set(bearer(ctx.citizenToken));
  assert.equal(near.status, 200);
  assert.equal(near.body.meta.total, 2);
  assert.equal(near.body.data[0].name, 'Near Point');
  assert.equal(near.body.data[0].distanceKm, 0);
  assert.equal(near.body.data[1].name, 'Medium Point');
  assert.ok(near.body.data[1].distanceKm > 3 && near.body.data[1].distanceKm < 4.5);
  assert.ok(near.body.data.every((p) => p.distanceKm <= 6));

  // Radius 60 km includes the far point, still sorted
  const wide = await request(app)
    .get(`${API}/collection-points?nearLat=36.8065&nearLng=10.1815&radiusKm=60`)
    .set(bearer(ctx.citizenToken));
  assert.equal(wide.body.meta.total, 3);
  const distances = wide.body.data.map((p) => p.distanceKm);
  assert.deepEqual(distances, [...distances].sort((a, b) => a - b));

  // Both coordinates required together
  assert.equal(
    (await request(app).get(`${API}/collection-points?nearLat=36.8`).set(bearer(ctx.citizenToken))).status,
    422
  );

  // Filters: type, search, pagination (alphabetical when no coordinates)
  const byType = await request(app).get(`${API}/collection-points?type=RECYCLING_CENTER`).set(bearer(ctx.citizenToken));
  assert.equal(byType.body.meta.total, 1);
  const bySearch = await request(app).get(`${API}/collection-points?search=Marsa`).set(bearer(ctx.citizenToken));
  assert.equal(bySearch.body.meta.total, 1);
  const paged = await request(app).get(`${API}/collection-points?limit=2&page=2`).set(bearer(ctx.citizenToken));
  assert.equal(paged.body.data.length, 1);
  assert.equal(paged.body.meta.totalPages, 2);

  // Admin deactivates a point
  const deactivate = await request(app)
    .patch(`${API}/collection-points/${created[2].id}`)
    .set(bearer(ctx.adminToken))
    .send({ isActive: false });
  assert.equal(deactivate.status, 200);
  assert.equal(deactivate.body.data.collectionPoint.isActive, false);

  const citizenActive = await request(app).get(`${API}/collection-points?limit=100`).set(bearer(ctx.citizenToken));
  assert.equal(citizenActive.body.meta.total, 2);
  const citizenAllFlag = await request(app).get(`${API}/collection-points?active=all`).set(bearer(ctx.citizenToken));
  assert.equal(citizenAllFlag.body.meta.total, 2);
  const adminInactive = await request(app).get(`${API}/collection-points?active=false`).set(bearer(ctx.adminToken));
  assert.equal(adminInactive.body.meta.total, 1);
  const adminAll = await request(app).get(`${API}/collection-points?active=all`).set(bearer(ctx.adminToken));
  assert.equal(adminAll.body.meta.total, 3);
  assert.equal((await request(app).get(`${API}/collection-points/${created[2].id}`).set(bearer(ctx.citizenToken))).status, 404);
  assert.equal((await request(app).get(`${API}/collection-points/${created[2].id}`).set(bearer(ctx.adminToken))).status, 200);

  // Update
  const updated = await request(app)
    .patch(`${API}/collection-points/${created[0].id}`)
    .set(bearer(ctx.adminToken))
    .send({ name: 'Near Point Renamed', latitude: 36.81 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.collectionPoint.name, 'Near Point Renamed');
  assert.equal(updated.body.data.collectionPoint.latitude, 36.81);

  // Duplicate name → 409
  const duplicate = await request(app).post(`${API}/collection-points`).set(bearer(ctx.adminToken)).send({
    name: 'Near Point Renamed', address: 'Elsewhere', latitude: 36.5, longitude: 10.1, type: 'DROP_OFF',
  });
  assert.equal(duplicate.status, 409);

  // Delete
  const removed = await request(app).delete(`${API}/collection-points/${created[2].id}`).set(bearer(ctx.adminToken));
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.deleted, true);
  assert.equal((await request(app).delete(`${API}/collection-points/${created[2].id}`).set(bearer(ctx.adminToken))).status, 404);
});

// ---------------------------------------------------------------------------
// Module D — Collection schedules
// ---------------------------------------------------------------------------

test('collection schedules: CRUD, cancellation and citizen notifications', async () => {
  const future = addDays(today(), 2);
  const createRes = await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
    title: 'Organic waste collection — Centre Ville',
    area: 'Centre Ville',
    collectionDate: future,
    startTime: '07:00',
    endTime: '11:00',
    wasteCategoryId: ctx.plastic.id,
    notes: 'Leave bins outside before 07:00.',
  });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
  const schedule = createRes.body.data.schedule;
  assert.equal(schedule.collectionDate, future);
  assert.equal(schedule.startTime, '07:00');
  assert.equal(schedule.status, 'SCHEDULED');
  assert.equal(schedule.wasteCategory.name, 'Plastic');

  // Citizens are notified of the new schedule
  let notifications = await request(app).get(`${API}/notifications`).set(bearer(ctx.citizenToken));
  const createdNote = notifications.body.data.find((n) => n.title === 'New collection schedule');
  assert.ok(createdNote, 'citizen should be notified about the new schedule');
  assert.equal(createdNote.type, 'SCHEDULE');
  assert.match(createdNote.message, /Organic waste collection/);
  assert.equal(notifications.body.meta.unreadCount, 1);

  // Validation: end before start, invalid date, invalid time, unknown category
  const badTime = await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
    title: 'Bad time', area: 'Centre Ville', collectionDate: future, startTime: '11:00', endTime: '07:00',
  });
  assert.equal(badTime.status, 422);
  assert.ok(badTime.body.errors.some((e) => e.field === 'endTime'));

  assert.equal(
    (await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
      title: 'Bad date', area: 'Centre Ville', collectionDate: '2026-02-31', startTime: '08:00', endTime: '09:00',
    })).status,
    422
  );
  assert.equal(
    (await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
      title: 'Bad time format', area: 'Centre Ville', collectionDate: future, startTime: '8:00', endTime: '25:00',
    })).status,
    422
  );
  assert.equal(
    (await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
      title: 'Unknown category', area: 'Centre Ville', collectionDate: future, startTime: '08:00', endTime: '09:00', wasteCategoryId: 9999,
    })).status,
    400
  );

  // Past + cancelled schedules for filter tests
  const past = await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
    title: 'Past collection', area: 'El Menzah', collectionDate: addDays(today(), -2), startTime: '08:00', endTime: '09:00',
  });
  assert.equal(past.status, 201);
  const futureTwo = await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
    title: 'Plastic collection — El Menzah', area: 'El Menzah', collectionDate: addDays(today(), 5), startTime: '09:00', endTime: '12:00',
  });
  assert.equal(futureTwo.status, 201);

  // Upcoming filter
  const upcoming = await request(app).get(`${API}/schedules?upcoming=true`).set(bearer(ctx.citizenToken));
  assert.equal(upcoming.status, 200);
  assert.equal(upcoming.body.meta.total, 2);
  assert.ok(upcoming.body.data.every((s) => s.status === 'SCHEDULED' && s.collectionDate >= today()));
  assert.ok(upcoming.body.data[0].collectionDate <= upcoming.body.data[1].collectionDate);

  // Filters
  const byArea = await request(app).get(`${API}/schedules?area=El Menzah`).set(bearer(ctx.citizenToken));
  assert.equal(byArea.body.meta.total, 2);
  const bySearch = await request(app).get(`${API}/schedules?search=Organic`).set(bearer(ctx.citizenToken));
  assert.equal(bySearch.body.meta.total, 1);
  const byCategory = await request(app).get(`${API}/schedules?categoryId=${ctx.plastic.id}`).set(bearer(ctx.citizenToken));
  assert.equal(byCategory.body.meta.total, 1);
  const range = await request(app).get(`${API}/schedules?from=${addDays(today(), 1)}&to=${addDays(today(), 3)}`).set(bearer(ctx.citizenToken));
  assert.equal(range.body.meta.total, 1);
  assert.equal(range.body.meta.totalPages, 1);

  // Update → citizens notified
  const updateRes = await request(app).patch(`${API}/schedules/${schedule.id}`).set(bearer(ctx.adminToken)).send({
    startTime: '06:30', notes: 'Updated time',
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.body.data.schedule.startTime, '06:30');
  notifications = await request(app).get(`${API}/notifications?limit=50`).set(bearer(ctx.citizenToken));
  const updatedNote = notifications.body.data.find((n) => n.title === 'Collection schedule updated');
  assert.ok(updatedNote);
  assert.match(updatedNote.message, /06:30/);

  // Update with endTime before startTime → 422
  assert.equal(
    (await request(app).patch(`${API}/schedules/${schedule.id}`).set(bearer(ctx.adminToken)).send({ endTime: '06:00' })).status,
    422
  );

  // Cancel via DELETE
  const cancelled = await request(app).delete(`${API}/schedules/${schedule.id}`).set(bearer(ctx.adminToken));
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.data.schedule.status, 'CANCELLED');
  notifications = await request(app).get(`${API}/notifications?limit=50`).set(bearer(ctx.citizenToken));
  const cancelNote = notifications.body.data.find((n) => n.title === 'Collection schedule cancelled');
  assert.ok(cancelNote);
  assert.match(cancelNote.message, /cancelled/);

  // Upcoming excludes the cancelled schedule; all still shows it
  const upcomingAfter = await request(app).get(`${API}/schedules?upcoming=true`).set(bearer(ctx.citizenToken));
  assert.equal(upcomingAfter.body.meta.total, 1);
  const cancelledList = await request(app).get(`${API}/schedules?status=CANCELLED`).set(bearer(ctx.citizenToken));
  assert.equal(cancelledList.body.meta.total, 1);

  // Operators can read schedules but not modify them
  assert.equal((await request(app).get(`${API}/schedules`).set(bearer(ctx.operatorToken))).status, 200);
  assert.equal((await request(app).delete(`${API}/schedules/${schedule.id}`).set(bearer(ctx.operatorToken))).status, 403);
});

// ---------------------------------------------------------------------------
// Module B — Reports
// ---------------------------------------------------------------------------

test('report submission: multipart upload, validation, protected photos and role scoping', async () => {
  const res = await submitReport(ctx.citizenToken, {
    description: 'Overflowing bin near the school',
    latitude: '36.81',
    longitude: '10.18',
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const report = res.body.data.report;
  assert.equal(report.status, 'PENDING');
  assert.equal(report.latitude, 36.81);
  assert.equal(report.longitude, 10.18);
  assert.equal(report.description, 'Overflowing bin near the school');
  assert.equal(report.category.name, 'Plastic');
  assert.equal(report.citizen.id, ctx.citizen.id);
  assert.equal(report.assignedOperatorId, null);
  assert.equal(report.assignedOperator, null);
  assert.equal(report.intervention, null);
  assert.equal(report.images.length, 1);
  assert.match(report.images[0].url, /^\/api\/v1\/files\/[0-9a-f-]{36}\.png$/);
  assert.equal(report.images[0].mimeType, 'image/png');
  assert.ok(report.images[0].sizeBytes > 0);

  // Photo is protected by auth
  assert.equal((await request(app).get(report.images[0].url)).status, 401);
  assert.equal((await request(app).get(report.images[0].url).set(bearer(ctx.citizenToken))).status, 200);
  assert.equal((await request(app).get(report.images[0].url).set(bearer(ctx.adminToken))).status, 200);
  assert.equal((await request(app).get(`${API}/files/../../.env`).set(bearer(ctx.adminToken))).status, 404);

  // Admin is notified of the new report
  const adminNotes = await request(app).get(`${API}/notifications`).set(bearer(ctx.adminToken));
  assert.ok(adminNotes.body.data.some((n) => n.title === `New waste report #${report.id}`));
  // Operator is not notified for this report
  const operatorNotes = await request(app).get(`${API}/notifications`).set(bearer(ctx.operatorToken));
  assert.equal(operatorNotes.body.meta.total, 0);

  // Ownership scoping
  const own = await request(app).get(`${API}/reports`).set(bearer(ctx.citizenToken));
  assert.equal(own.body.meta.total, 1);
  const other = await request(app).get(`${API}/reports`).set(bearer(ctx.citizen2Token));
  assert.equal(other.body.meta.total, 0);
  assert.equal((await request(app).get(`${API}/reports/${report.id}`).set(bearer(ctx.citizen2Token))).status, 404);
  assert.equal((await request(app).get(`${API}/reports/${report.id}`).set(bearer(ctx.operatorToken))).status, 404);
  const operatorList = await request(app).get(`${API}/reports`).set(bearer(ctx.operatorToken));
  assert.equal(operatorList.body.meta.total, 0);
  const adminList = await request(app).get(`${API}/reports`).set(bearer(ctx.adminToken));
  assert.equal(adminList.body.meta.total, 1);

  // Validation errors
  const noImages = await submitReport(ctx.citizenToken, { images: [] });
  assert.equal(noImages.status, 422);
  assert.equal(noImages.body.errors[0].field, 'images');

  const fourImages = await submitReport(ctx.citizenToken, { images: [PNG, PNG, PNG, PNG] });
  assert.equal(fourImages.status, 422);

  const badType = await submitReport(ctx.citizenToken, {
    images: [{ buffer: Buffer.from('hello'), filename: 'note.txt', contentType: 'text/plain' }],
  });
  assert.equal(badType.status, 422);

  const missingCategory = await submitReport(ctx.citizenToken, { categoryId: undefined });
  assert.equal(missingCategory.status, 422);

  const badLat = await submitReport(ctx.citizenToken, { latitude: '95' });
  assert.equal(badLat.status, 422);

  const unknownCategory = await submitReport(ctx.citizenToken, { categoryId: 99999 });
  assert.equal(unknownCategory.status, 400);

  const inactiveCategory = await prisma.wasteCategory.create({
    data: { name: 'Old', description: 'Old category', sortingInstructions: 'None', isActive: false },
  });
  assert.equal((await submitReport(ctx.citizenToken, { categoryId: inactiveCategory.id })).status, 400);

  // Oversized image → 413
  const tooBig = await submitReport(ctx.citizenToken, { images: [Buffer.alloc(5 * 1024 * 1024 + 10, 1)] });
  assert.equal(tooBig.status, 413);
  assert.match(tooBig.body.message, /too large/i);

  // Failed uploads must not leave files behind
  const stored = fs.readdirSync(env.UPLOAD_DIR);
  assert.equal(stored.length, 1, `only the successful report image should remain, found ${stored.length}`);

  // Admin list filters, search and pagination
  const second = await submitReport(ctx.citizen2Token, { categoryId: ctx.glass.id, description: 'Broken glass in the park', latitude: '36.84', longitude: '10.16' });
  assert.equal(second.status, 201);

  const byGlass = await request(app).get(`${API}/reports?categoryId=${ctx.glass.id}`).set(bearer(ctx.adminToken));
  assert.equal(byGlass.body.meta.total, 1);
  assert.equal(byGlass.body.data[0].category.name, 'Glass');

  const byStatus = await request(app).get(`${API}/reports?status=RESOLVED`).set(bearer(ctx.adminToken));
  assert.equal(byStatus.body.meta.total, 0);

  const bySearch = await request(app).get(`${API}/reports?search=Amira`).set(bearer(ctx.adminToken));
  assert.equal(bySearch.body.meta.total, 1);
  assert.equal(bySearch.body.data[0].citizen.firstName, 'Amira');

  const byText = await request(app).get(`${API}/reports?search=overflowing`).set(bearer(ctx.adminToken));
  assert.equal(byText.body.meta.total, 1);

  const byId = await request(app).get(`${API}/reports?search=${report.id}`).set(bearer(ctx.adminToken));
  assert.equal(byId.body.data.some((r) => r.id === report.id), true);

  const none = await request(app).get(`${API}/reports?search=zzzzz`).set(bearer(ctx.adminToken));
  assert.equal(none.body.meta.total, 0);

  const paged = await request(app).get(`${API}/reports?limit=1&page=1`).set(bearer(ctx.adminToken));
  assert.equal(paged.body.data.length, 1);
  assert.equal(paged.body.meta.total, 2);
  assert.equal(paged.body.meta.totalPages, 2);

  const todayStr = today();
  const byDate = await request(app).get(`${API}/reports?from=${todayStr}&to=${todayStr}`).set(bearer(ctx.adminToken));
  assert.equal(byDate.body.meta.total, 2);
  const oldDate = await request(app).get(`${API}/reports?to=2020-01-01`).set(bearer(ctx.adminToken));
  assert.equal(oldDate.body.meta.total, 0);
});

// ---------------------------------------------------------------------------
// End-to-end acceptance workflow (section 13 of the plan)
// ---------------------------------------------------------------------------

test('acceptance workflow: register → report → validate → assign → operator completes → resolved → stats', async () => {
  // 1-2. Citizen registers and logs in
  const registerRes = await request(app).post(`${API}/auth/register`).send({
    firstName: 'Nour', lastName: 'Mansouri', email: 'nour@example.com', password: 'CitizenPass1!',
  });
  assert.equal(registerRes.status, 201);
  const citizenToken = registerRes.body.data.token;
  const citizenId = registerRes.body.data.user.id;

  // 3-6. Citizen creates a report with a photo and GPS coordinates
  const reportRes = await submitReport(citizenToken, {
    description: 'Plastic bottles dumped near the football field',
    latitude: '36.82',
    longitude: '10.19',
  });
  assert.equal(reportRes.status, 201);
  const reportId = reportRes.body.data.report.id;

  // 7. Administrator logs in
  const adminLogin = await login(ctx.admin.email);
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.data.token;
  const adminAuth = bearer(adminToken);

  // 8-9. Admin sees the report, its photo and location
  const pendingList = await request(app).get(`${API}/reports?status=PENDING`).set(adminAuth);
  const listed = pendingList.body.data.find((r) => r.id === reportId);
  assert.ok(listed);
  assert.equal(listed.latitude, 36.82);
  assert.equal((await request(app).get(listed.images[0].url).set(adminAuth)).status, 200);

  // Invalid transition before validation is refused
  assert.equal(
    (await request(app).patch(`${API}/reports/${reportId}/status`).set(adminAuth).send({ status: 'RESOLVED' })).status,
    400
  );
  assert.equal(
    (await request(app).patch(`${API}/reports/${reportId}/status`).set(adminAuth).send({ status: 'PENDING' })).status,
    400
  );

  // 10. Admin validates the report
  const validated = await request(app).patch(`${API}/reports/${reportId}/status`).set(adminAuth).send({ status: 'VALIDATED' });
  assert.equal(validated.status, 200, JSON.stringify(validated.body));
  assert.equal(validated.body.data.report.status, 'VALIDATED');

  // 11. Admin assigns an intervention to a field operator
  const plannedDate = addDays(today(), 1);
  const interventionRes = await request(app).post(`${API}/interventions`).set(adminAuth).send({
    reportId, operatorId: ctx.operator.id, plannedDate, notes: 'Bring a truck and bags.',
  });
  assert.equal(interventionRes.status, 201, JSON.stringify(interventionRes.body));
  const intervention = interventionRes.body.data.intervention;
  assert.equal(intervention.status, 'PLANNED');
  assert.equal(intervention.plannedDate, plannedDate);
  assert.equal(intervention.operator.id, ctx.operator.id);
  assert.equal(intervention.report.id, reportId);
  assert.equal(intervention.report.status, 'ASSIGNED');

  const afterAssign = await request(app).get(`${API}/reports/${reportId}`).set(adminAuth);
  assert.equal(afterAssign.body.data.report.status, 'ASSIGNED');
  assert.equal(afterAssign.body.data.report.assignedOperatorId, ctx.operator.id);
  assert.equal(afterAssign.body.data.report.intervention.id, intervention.id);
  assert.equal(afterAssign.body.data.report.intervention.status, 'PLANNED');

  // Operator was notified and sees the assigned report
  const opNotes = await request(app).get(`${API}/notifications`).set(bearer(ctx.operatorToken));
  assert.ok(opNotes.body.data.some((n) => n.title === 'New intervention assigned'));
  const opReports = await request(app).get(`${API}/reports`).set(bearer(ctx.operatorToken));
  assert.equal(opReports.body.meta.total, 1);
  assert.equal(opReports.body.data[0].id, reportId);
  const opInterventions = await request(app).get(`${API}/interventions`).set(bearer(ctx.operatorToken));
  assert.equal(opInterventions.body.meta.total, 1);

  // Other operator cannot see or edit this intervention
  assert.equal((await request(app).get(`${API}/interventions/${intervention.id}`).set(bearer(ctx.operator2Token))).status, 403);
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}/status`).set(bearer(ctx.operator2Token)).send({ status: 'IN_PROGRESS' })).status,
    403
  );
  // Operator cannot change planning fields (admin-only endpoint)
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}`).set(bearer(ctx.operatorToken)).send({ plannedDate })).status,
    403
  );
  // Operator cannot cancel
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}/status`).set(bearer(ctx.operatorToken)).send({ status: 'CANCELLED' })).status,
    403
  );

  // 12. Operator starts the intervention
  const started = await request(app)
    .patch(`${API}/interventions/${intervention.id}/status`)
    .set(bearer(ctx.operatorToken))
    .send({ status: 'IN_PROGRESS', notes: 'On site, collecting the bottles.' });
  assert.equal(started.status, 200, JSON.stringify(started.body));
  assert.equal(started.body.data.intervention.status, 'IN_PROGRESS');
  assert.match(started.body.data.intervention.notes, /On site, collecting the bottles\./);
  assert.equal(started.body.data.intervention.report.status, 'IN_PROGRESS');

  // Admin cannot resolve before completion
  const earlyResolve = await request(app).patch(`${API}/reports/${reportId}/status`).set(adminAuth).send({ status: 'RESOLVED' });
  assert.equal(earlyResolve.status, 400);
  assert.match(earlyResolve.body.message, /completed before resolving/i);

  // Operator adds a note and completes the intervention
  const noteRes = await request(app)
    .patch(`${API}/interventions/${intervention.id}/notes`)
    .set(bearer(ctx.operatorToken))
    .send({ notes: 'All bottles removed and area cleaned.' });
  assert.equal(noteRes.status, 200);
  assert.match(noteRes.body.data.intervention.notes, /On site, collecting the bottles\./);
  assert.match(noteRes.body.data.intervention.notes, /All bottles removed and area cleaned\./);

  const completed = await request(app)
    .patch(`${API}/interventions/${intervention.id}/status`)
    .set(bearer(ctx.operatorToken))
    .send({ status: 'COMPLETED', notes: 'Work finished.' });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.data.intervention.status, 'COMPLETED');
  assert.ok(completed.body.data.intervention.completionDate);
  assert.equal(completed.body.data.intervention.report.status, 'IN_PROGRESS'); // admin still has to resolve

  // Completed interventions are terminal
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}/status`).set(bearer(ctx.operatorToken)).send({ status: 'IN_PROGRESS' })).status,
    400
  );

  // 13. Admin marks the report as resolved
  const resolved = await request(app)
    .patch(`${API}/reports/${reportId}/status`)
    .set(adminAuth)
    .send({ status: 'RESOLVED', note: 'Verified on site by the municipal team.' });
  assert.equal(resolved.status, 200, JSON.stringify(resolved.body));
  assert.equal(resolved.body.data.report.status, 'RESOLVED');
  assert.equal(resolved.body.data.report.adminNote, 'Verified on site by the municipal team.');
  assert.equal(resolved.body.data.report.intervention.status, 'COMPLETED');

  // Terminal state: no further transitions
  assert.equal(
    (await request(app).patch(`${API}/reports/${reportId}/status`).set(adminAuth).send({ status: 'PENDING' })).status,
    400
  );

  // 14. Citizen sees the resolved report and notifications
  const citizenReport = await request(app).get(`${API}/reports/${reportId}`).set(bearer(citizenToken));
  assert.equal(citizenReport.status, 200);
  assert.equal(citizenReport.body.data.report.status, 'RESOLVED');
  assert.equal(citizenReport.body.data.report.intervention.status, 'COMPLETED');
  assert.match(citizenReport.body.data.report.intervention.notes, /Work finished/);

  const notes = await request(app).get(`${API}/notifications?limit=50`).set(bearer(citizenToken));
  const titles = notes.body.data.map((n) => n.title);
  for (const expected of ['Report validated', 'Operator assigned', 'Intervention started', 'Intervention completed', 'Report resolved']) {
    assert.ok(titles.includes(expected), `missing notification: ${expected} (got ${titles.join(', ')})`);
  }
  assert.equal(notes.body.meta.unreadCount, titles.length);

  const myStats = await request(app).get(`${API}/statistics/citizen`).set(bearer(citizenToken));
  assert.equal(myStats.status, 200);
  assert.equal(myStats.body.data.reportsSubmitted, 1);
  assert.equal(myStats.body.data.reportsResolved, 1);
  assert.equal(myStats.body.data.validatedReports, 1);
  assert.equal(myStats.body.data.reportsPending, 0);
  assert.equal(myStats.body.data.reportsInProgress, 0);
  assert.equal(myStats.body.data.reportsRejected, 0);
  assert.equal(myStats.body.data.campaignsJoined, 0);
  assert.equal(myStats.body.data.notificationsUnread, titles.length);
  assert.deepEqual(
    myStats.body.data.contributions.map((c) => c.label),
    ['Reports submitted', 'Reports validated', 'Reports resolved', 'Campaigns joined']
  );
  assert.equal(myStats.body.data.reportsRecycledTons, undefined); // never claims recycled quantities

  // 15. Dashboard reflects the updated statistics
  const dash = await request(app).get(`${API}/statistics/dashboard`).set(adminAuth);
  assert.equal(dash.status, 200);
  const stats = dash.body.data;
  assert.equal(stats.reports.total, 1);
  assert.equal(stats.reports.resolved, 1);
  assert.equal(stats.reports.pending, 0);
  assert.equal(stats.interventions.total, 1);
  assert.equal(stats.interventions.completed, 1);
  assert.equal(stats.users.citizens, 3); // 2 seeded + Nour
  assert.equal(stats.users.operators, 2);
  assert.equal(stats.users.admins, 1);
  assert.equal(stats.categories.total, 2);
  assert.equal(stats.collectionPoints.total, 0);
  assert.equal(stats.campaigns.total, 0);
  assert.equal(stats.reportsLast7Days.length, 7);
  assert.equal(stats.reportsLast7Days[6].date, today());
  assert.equal(stats.reportsLast7Days[6].count, 1);
  assert.deepEqual(stats.reportsByStatus, [{ status: 'RESOLVED', count: 1 }]);
  assert.deepEqual(stats.reportsByCategory[0], { categoryId: ctx.plastic.id, categoryName: 'Plastic', count: 1 });
  assert.ok(Array.isArray(stats.indicators));

  // Unread badge decreases when the citizen reads notifications
  const firstNote = notes.body.data[0];
  const markOne = await request(app).patch(`${API}/notifications/${firstNote.id}/read`).set(bearer(citizenToken));
  assert.equal(markOne.status, 200);
  assert.equal(markOne.body.data.notification.isRead, true);
  const readAll = await request(app).post(`${API}/notifications/read-all`).set(bearer(citizenToken));
  assert.equal(readAll.status, 200);
  assert.equal(readAll.body.data.updated, titles.length - 1);
  const afterRead = await request(app).get(`${API}/notifications`).set(bearer(citizenToken));
  assert.equal(afterRead.body.meta.unreadCount, 0);
  assert.equal((await request(app).get(`${API}/statistics/citizen`).set(bearer(citizenToken))).body.data.notificationsUnread, 0);

  // Citizen id matches the registered user (keeps the test honest)
  assert.ok(citizenId > 0);
});

test('report rejection, cancellation/reassignment of interventions and filtering', async () => {
  // Rejection requires a note
  const report1 = await submitReport(ctx.citizenToken);
  const id1 = report1.body.data.report.id;

  const noNote = await request(app).patch(`${API}/reports/${id1}/status`).set(bearer(ctx.adminToken)).send({ status: 'REJECTED' });
  assert.equal(noNote.status, 422);
  assert.equal(noNote.body.errors[0].field, 'note');

  const underReview = await request(app).patch(`${API}/reports/${id1}/status`).set(bearer(ctx.adminToken)).send({ status: 'UNDER_REVIEW' });
  assert.equal(underReview.body.data.report.status, 'UNDER_REVIEW');

  const rejected = await request(app)
    .patch(`${API}/reports/${id1}/status`)
    .set(bearer(ctx.adminToken))
    .send({ status: 'REJECTED', note: 'Photo does not show waste in a public area.' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.body.data.report.status, 'REJECTED');
  assert.equal(rejected.body.data.report.adminNote, 'Photo does not show waste in a public area.');

  const rejectNote = (await request(app).get(`${API}/notifications`).set(bearer(ctx.citizenToken))).body.data.find(
    (n) => n.title === 'Report rejected'
  );
  assert.ok(rejectNote);
  assert.match(rejectNote.message, /Photo does not show waste/);

  let myStats = await request(app).get(`${API}/statistics/citizen`).set(bearer(ctx.citizenToken));
  assert.equal(myStats.body.data.reportsRejected, 1);
  assert.equal(myStats.body.data.validatedReports, 0);

  // Rejected is terminal
  assert.equal(
    (await request(app).patch(`${API}/reports/${id1}/status`).set(bearer(ctx.adminToken)).send({ status: 'UNDER_REVIEW' })).status,
    400
  );

  // Intervention must be created for a VALIDATED report
  const invalidCreate = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: id1, operatorId: ctx.operator.id, plannedDate: addDays(today(), 1),
  });
  assert.equal(invalidCreate.status, 400);

  // Validation flow for a second report
  const id2 = await createValidatedReport(ctx.citizenToken);

  // Invalid operator (citizen / inactive / unknown)
  const badOperator = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: id2, operatorId: ctx.citizen.id, plannedDate: addDays(today(), 1),
  });
  assert.equal(badOperator.status, 400);
  assert.match(badOperator.body.message, /not an active field operator/);

  const unknownReport = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: 99999, operatorId: ctx.operator.id, plannedDate: addDays(today(), 1),
  });
  assert.equal(unknownReport.status, 404);

  const badDate = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: id2, operatorId: ctx.operator.id, plannedDate: '31-12-2026',
  });
  assert.equal(badDate.status, 422);

  // Create intervention → ASSIGNED
  const created = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: id2, operatorId: ctx.operator.id, plannedDate: addDays(today(), 2), notes: 'Initial plan.',
  });
  assert.equal(created.status, 201);
  const intervention = created.body.data.intervention;

  // Editing the plan (date + notes) and reassigning to operator2
  const edited = await request(app).patch(`${API}/interventions/${intervention.id}`).set(bearer(ctx.adminToken)).send({
    operatorId: ctx.operator2.id, plannedDate: addDays(today(), 3), notes: 'Reassigned plan.',
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.intervention.operatorId, ctx.operator2.id);
  assert.equal(edited.body.data.intervention.plannedDate, addDays(today(), 3));
  assert.equal(edited.body.data.intervention.notes, 'Reassigned plan.');

  let detail = await request(app).get(`${API}/reports/${id2}`).set(bearer(ctx.adminToken));
  assert.equal(detail.body.data.report.assignedOperatorId, ctx.operator2.id);
  const op2Notes = await request(app).get(`${API}/notifications`).set(bearer(ctx.operator2Token));
  assert.ok(op2Notes.body.data.some((n) => n.title === 'Intervention reassigned'));

  // The previously assigned operator no longer sees the report/intervention
  assert.equal((await request(app).get(`${API}/reports/${id2}`).set(bearer(ctx.operatorToken))).status, 404);
  assert.equal((await request(app).get(`${API}/interventions/${intervention.id}`).set(bearer(ctx.operatorToken))).status, 403);
  assert.equal((await request(app).get(`${API}/interventions`).set(bearer(ctx.operatorToken))).body.meta.total, 0);

  // Admin cancels the planned intervention → report returns to VALIDATED, operator notified
  const cancel = await request(app).delete(`${API}/interventions/${intervention.id}`).set(bearer(ctx.adminToken));
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.data.intervention.status, 'CANCELLED');
  detail = await request(app).get(`${API}/reports/${id2}`).set(bearer(ctx.adminToken));
  assert.equal(detail.body.data.report.status, 'VALIDATED');
  assert.equal(detail.body.data.report.assignedOperatorId, null);
  assert.equal(detail.body.data.report.intervention, null); // cancelled intervention is hidden

  // Notes cannot be added to a cancelled intervention; cancelling again is refused
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}/notes`).set(bearer(ctx.adminToken)).send({ notes: 'Late note' })).status,
    400
  );
  assert.equal(
    (await request(app).delete(`${API}/interventions/${intervention.id}`).set(bearer(ctx.adminToken))).status,
    400
  );
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}/status`).set(bearer(ctx.adminToken)).send({ status: 'IN_PROGRESS' })).status,
    400
  );
  // Completed/cancelled interventions cannot be edited
  assert.equal(
    (await request(app).patch(`${API}/interventions/${intervention.id}`).set(bearer(ctx.adminToken)).send({ plannedDate: addDays(today(), 5) })).status,
    400
  );

  // Admin explicitly sets ASSIGNED without an active intervention → 400
  const assignWithout = await request(app).patch(`${API}/reports/${id2}/status`).set(bearer(ctx.adminToken)).send({ status: 'ASSIGNED' });
  assert.equal(assignWithout.status, 400);

  // Reassign to the first operator → new intervention
  const reassigned = await request(app).post(`${API}/interventions`).set(bearer(ctx.adminToken)).send({
    reportId: id2, operatorId: ctx.operator.id, plannedDate: addDays(today(), 1),
  });
  assert.equal(reassigned.status, 201);
  const intervention2 = reassigned.body.data.intervention;

  // Admin status changes on the report: ASSIGNED → IN_PROGRESS (syncs PLANNED intervention)
  const inProgressByAdmin = await request(app).patch(`${API}/reports/${id2}/status`).set(bearer(ctx.adminToken)).send({ status: 'IN_PROGRESS' });
  assert.equal(inProgressByAdmin.status, 200);
  assert.equal(inProgressByAdmin.body.data.report.status, 'IN_PROGRESS');
  assert.equal(inProgressByAdmin.body.data.report.intervention.status, 'IN_PROGRESS');

  // Admin can also complete the intervention itself
  const completedByAdmin = await request(app).patch(`${API}/interventions/${intervention2.id}/status`).set(bearer(ctx.adminToken)).send({ status: 'COMPLETED' });
  assert.equal(completedByAdmin.status, 200);
  assert.equal(completedByAdmin.body.data.intervention.status, 'COMPLETED');

  // Filtering interventions
  const completedList = await request(app).get(`${API}/interventions?status=COMPLETED`).set(bearer(ctx.adminToken));
  assert.equal(completedList.body.meta.total, 1);
  assert.equal(completedList.body.data[0].id, intervention2.id);
  const cancelledList = await request(app).get(`${API}/interventions?status=CANCELLED`).set(bearer(ctx.adminToken));
  assert.equal(cancelledList.body.meta.total, 1);
  const byReport = await request(app).get(`${API}/interventions?reportId=${id2}`).set(bearer(ctx.adminToken));
  assert.equal(byReport.body.meta.total, 2);
  const op2FilterIgnored = await request(app).get(`${API}/interventions?operatorId=${ctx.operator2.id}`).set(bearer(ctx.operatorToken));
  assert.equal(op2FilterIgnored.body.meta.total, 1);
  const search = await request(app).get(`${API}/interventions?search=Reassigned`).set(bearer(ctx.adminToken));
  assert.equal(search.body.meta.total, 1);
  const adminFiltered = await request(app).get(`${API}/interventions?operatorId=${ctx.operator.id}`).set(bearer(ctx.adminToken));
  assert.equal(adminFiltered.body.meta.total, 1);

  // Resolve the report
  const resolved = await request(app).patch(`${API}/reports/${id2}/status`).set(bearer(ctx.adminToken)).send({ status: 'RESOLVED' });
  assert.equal(resolved.status, 200);

  myStats = await request(app).get(`${API}/statistics/citizen`).set(bearer(ctx.citizenToken));
  assert.equal(myStats.body.data.reportsSubmitted, 2);
  assert.equal(myStats.body.data.reportsRejected, 1);
  assert.equal(myStats.body.data.reportsResolved, 1);
  assert.equal(myStats.body.data.validatedReports, 1);
});

// ---------------------------------------------------------------------------
// Module G — Awareness campaigns
// ---------------------------------------------------------------------------

test('campaigns: CRUD, visibility, participation and active-period rules', async () => {
  const t = today();
  const published = await request(app).post(`${API}/campaigns`).set(bearer(ctx.adminToken)).send({
    title: 'Clean Beach Day',
    description: 'Join volunteers for a morning of beach cleaning in La Marsa.',
    startDate: addDays(t, -1), endDate: addDays(t, 5), status: 'PUBLISHED',
  });
  assert.equal(published.status, 201, JSON.stringify(published.body));
  const camp = published.body.data.campaign;
  assert.equal(camp.status, 'PUBLISHED');
  assert.equal(camp.participantsCount, 0);
  assert.equal(camp.joined, false);
  assert.equal(camp.createdBy.id, ctx.admin.id);

  const draft = await request(app)
    .post(`${API}/campaigns`)
    .set(bearer(ctx.adminToken))
    .field('title', 'School Recycling Challenge')
    .field('description', 'A friendly competition between local schools.')
    .field('startDate', addDays(t, 10))
    .field('endDate', addDays(t, 20))
    .attach('image', PNG, { filename: 'school.png', contentType: 'image/png' });
  assert.equal(draft.status, 201, JSON.stringify(draft.body));
  assert.equal(draft.body.data.campaign.status, 'DRAFT');
  assert.match(draft.body.data.campaign.imageUrl, /^\/api\/v1\/files\//);
  assert.equal((await request(app).get(draft.body.data.campaign.imageUrl).set(bearer(ctx.adminToken))).status, 200);

  // Validation
  assert.equal(
    (await request(app).post(`${API}/campaigns`).set(bearer(ctx.adminToken)).send({
      title: 'Bad dates', description: 'Description long enough', startDate: addDays(t, 5), endDate: addDays(t, 1),
    })).status,
    422
  );
  assert.equal(
    (await request(app).post(`${API}/campaigns`).set(bearer(ctx.adminToken)).send({ title: 'No desc' })).status,
    422
  );

  // Visibility
  const citizenList = await request(app).get(`${API}/campaigns`).set(bearer(ctx.citizenToken));
  assert.equal(citizenList.body.meta.total, 1);
  assert.equal(citizenList.body.data[0].id, camp.id);
  const citizenFilter = await request(app).get(`${API}/campaigns?status=DRAFT`).set(bearer(ctx.citizenToken));
  assert.equal(citizenFilter.body.data.every((c) => c.status === 'PUBLISHED'), true);
  assert.equal((await request(app).get(`${API}/campaigns/${draft.body.data.campaign.id}`).set(bearer(ctx.citizenToken))).status, 404);

  const adminAll = await request(app).get(`${API}/campaigns`).set(bearer(ctx.adminToken));
  assert.equal(adminAll.body.meta.total, 2);
  const adminDrafts = await request(app).get(`${API}/campaigns?status=DRAFT`).set(bearer(ctx.adminToken));
  assert.equal(adminDrafts.body.meta.total, 1);
  const adminSearch = await request(app).get(`${API}/campaigns?search=Beach`).set(bearer(ctx.adminToken));
  assert.equal(adminSearch.body.meta.total, 1);

  // Join campaign
  const join = await request(app).post(`${API}/campaigns/${camp.id}/join`).set(bearer(ctx.citizenToken));
  assert.equal(join.status, 200);
  assert.deepEqual(join.body.data, { joined: true, alreadyJoined: false, participantsCount: 1 });

  const joinAgain = await request(app).post(`${API}/campaigns/${camp.id}/join`).set(bearer(ctx.citizenToken));
  assert.equal(joinAgain.status, 200);
  assert.deepEqual(joinAgain.body.data, { joined: true, alreadyJoined: true, participantsCount: 1 });

  await request(app).post(`${API}/campaigns/${camp.id}/join`).set(bearer(ctx.citizen2Token));
  const citizenDetail = await request(app).get(`${API}/campaigns/${camp.id}`).set(bearer(ctx.citizenToken));
  assert.equal(citizenDetail.status, 200);
  assert.equal(citizenDetail.body.data.campaign.participantsCount, 2);
  assert.equal(citizenDetail.body.data.campaign.joined, true);
  assert.equal(citizenDetail.body.data.campaign.participants, undefined);

  const otherDetail = await request(app).get(`${API}/campaigns/${camp.id}`).set(bearer(ctx.operatorToken));
  assert.equal(otherDetail.body.data.campaign.joined, false);

  const adminDetail = await request(app).get(`${API}/campaigns/${camp.id}`).set(bearer(ctx.adminToken));
  assert.equal(adminDetail.body.data.campaign.participants.length, 2);
  assert.ok(adminDetail.body.data.campaign.participants.every((p) => p.email && p.joinedAt));

  const participants = await request(app).get(`${API}/campaigns/${camp.id}/participants?limit=1`).set(bearer(ctx.adminToken));
  assert.equal(participants.status, 200);
  assert.equal(participants.body.data.length, 1);
  assert.equal(participants.body.meta.total, 2);
  assert.equal(participants.body.meta.totalPages, 2);

  // Draft cannot be joined
  assert.equal((await request(app).post(`${API}/campaigns/${draft.body.data.campaign.id}/join`).set(bearer(ctx.citizenToken))).status, 404);

  // Future & expired campaigns cannot be joined
  const future = await prisma.campaign.create({
    data: { title: 'Future campaign', description: 'Starts later on.', startDate: new Date(`${addDays(t, 5)}T00:00:00.000Z`), endDate: new Date(`${addDays(t, 10)}T00:00:00.000Z`), status: 'PUBLISHED' },
  });
  const expired = await prisma.campaign.create({
    data: { title: 'Expired campaign', description: 'Already finished.', startDate: new Date(`${addDays(t, -10)}T00:00:00.000Z`), endDate: new Date(`${addDays(t, -5)}T00:00:00.000Z`), status: 'PUBLISHED' },
  });
  const futureJoin = await request(app).post(`${API}/campaigns/${future.id}/join`).set(bearer(ctx.citizenToken));
  assert.equal(futureJoin.status, 400);
  assert.match(futureJoin.body.message, /not active/);
  assert.equal((await request(app).post(`${API}/campaigns/${expired.id}/join`).set(bearer(ctx.citizenToken))).status, 400);

  // Dashboard campaign counters
  let dash = await request(app).get(`${API}/statistics/dashboard`).set(bearer(ctx.adminToken));
  assert.equal(dash.body.data.campaigns.total, 4);
  assert.equal(dash.body.data.campaigns.published, 3);
  assert.equal(dash.body.data.campaigns.draft, 1);
  assert.equal(dash.body.data.campaigns.active, 1); // only Clean Beach Day is inside its date range
  assert.equal(dash.body.data.campaigns.participations, 2);

  // Publish draft → citizens see it
  const publish = await request(app).patch(`${API}/campaigns/${draft.body.data.campaign.id}`).set(bearer(ctx.adminToken)).send({ status: 'PUBLISHED' });
  assert.equal(publish.status, 200);
  assert.equal(publish.body.data.campaign.status, 'PUBLISHED');
  // camp (still published at this point) + newly published draft + future + expired
  const afterPublishList = await request(app).get(`${API}/campaigns?limit=50`).set(bearer(ctx.citizenToken));
  assert.equal(afterPublishList.body.meta.total, 4);
  assert.ok(afterPublishList.body.data.some((c) => c.id === draft.body.data.campaign.id));

  // Update title/description/dates with validation
  const badUpdate = await request(app).patch(`${API}/campaigns/${camp.id}`).set(bearer(ctx.adminToken)).send({ endDate: addDays(t, -5) });
  assert.equal(badUpdate.status, 422);
  const goodUpdate = await request(app).patch(`${API}/campaigns/${camp.id}`).set(bearer(ctx.adminToken)).send({ title: 'Clean Beach Day — La Marsa', endDate: addDays(t, 7) });
  assert.equal(goodUpdate.status, 200);
  assert.equal(goodUpdate.body.data.campaign.title, 'Clean Beach Day — La Marsa');

  // Deactivate via DELETE → hidden from citizens
  const deactivated = await request(app).delete(`${API}/campaigns/${camp.id}`).set(bearer(ctx.adminToken));
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.data.campaign.status, 'DEACTIVATED');
  assert.equal((await request(app).get(`${API}/campaigns/${camp.id}`).set(bearer(ctx.citizenToken))).status, 404);
  assert.equal((await request(app).post(`${API}/campaigns/${camp.id}/join`).set(bearer(ctx.citizenToken))).status, 404);
  assert.equal((await request(app).post(`${API}/campaigns/${camp.id}/join`).set(bearer(ctx.citizenToken))).status, 404);

  // Campaign stats appear in citizen statistics
  const stats = await request(app).get(`${API}/statistics/citizen`).set(bearer(ctx.citizenToken));
  assert.equal(stats.body.data.campaignsJoined, 1);
  assert.equal(stats.body.data.contributions.find((c) => c.label === 'Campaigns joined').value, 1);
});

// ---------------------------------------------------------------------------
// Module H — Environmental objectives, indicators and statistics
// ---------------------------------------------------------------------------

test('objectives, indicators and dashboard statistics', async () => {
  const t = today();
  const createRes = await request(app).post(`${API}/objectives`).set(bearer(ctx.adminToken)).send({
    title: 'Improve waste collection',
    description: 'Sustainable cities objective.',
    period: '2026',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    indicators: [
      { name: 'Validated reports', unit: 'reports', targetValue: 500, currentValue: 120 },
      { name: 'Campaign participants', unit: 'citizens', targetValue: 400 },
    ],
  });
  assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
  const objective = createRes.body.data.objective;
  assert.equal(objective.title, 'Improve waste collection');
  assert.equal(objective.startDate, '2026-01-01');
  assert.equal(objective.indicators.length, 2);
  assert.equal(objective.indicators[0].targetValue, 500);
  assert.equal(objective.indicators[1].currentValue, 0);
  assert.equal(objective.indicators[1].period, '2026');
  assert.equal(typeof objective.indicators[0].targetValue, 'number');

  // Validation
  assert.equal(
    (await request(app).post(`${API}/objectives`).set(bearer(ctx.adminToken)).send({
      title: 'Bad', period: '2026', startDate: '2026-12-31', endDate: '2026-01-01',
    })).status,
    422
  );
  assert.equal(
    (await request(app).post(`${API}/objectives`).set(bearer(ctx.adminToken)).send({
      title: 'Zero target', period: '2026', indicators: [{ name: 'Zero', targetValue: 0 }],
    })).status,
    422
  );
  assert.equal((await request(app).get(`${API}/objectives/99999`).set(bearer(ctx.adminToken))).status, 404);

  // Read / list / update
  const list = await request(app).get(`${API}/objectives`).set(bearer(ctx.adminToken));
  assert.equal(list.body.data.length, 1);
  const updated = await request(app).patch(`${API}/objectives/${objective.id}`).set(bearer(ctx.adminToken)).send({ description: 'Updated description' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.objective.description, 'Updated description');
  assert.equal(updated.body.data.objective.indicators.length, 2);

  // Add indicator
  const addRes = await request(app).post(`${API}/objectives/${objective.id}/indicators`).set(bearer(ctx.adminToken)).send({
    name: 'Resolved reports', description: 'Resolved after intervention', unit: 'reports', targetValue: 250, currentValue: 25,
  });
  assert.equal(addRes.status, 201);
  const indicator = addRes.body.data.indicator;
  assert.equal(indicator.objectiveId, objective.id);
  assert.equal(indicator.period, '2026');
  assert.equal((await request(app).post(`${API}/objectives/99999/indicators`).set(bearer(ctx.adminToken)).send({ name: 'Unknown indicator', targetValue: 1 })).status, 404);

  // Update indicator
  const patchIndicator = await request(app).patch(`${API}/indicators/${indicator.id}`).set(bearer(ctx.adminToken)).send({ currentValue: 50 });
  assert.equal(patchIndicator.status, 200);
  assert.equal(patchIndicator.body.data.indicator.currentValue, 50);
  assert.equal(
    (await request(app).patch(`${API}/indicators/${indicator.id}`).set(bearer(ctx.adminToken)).send({ currentValue: -5 })).status,
    422
  );

  // Dashboard reflects indicators and progress percentages
  const dash = await request(app).get(`${API}/statistics/dashboard`).set(bearer(ctx.adminToken));
  const indStats = dash.body.data.indicators;
  assert.equal(indStats.length, 3);
  const reportIndicator = indStats.find((i) => i.id === indicator.id);
  assert.equal(reportIndicator.progressPercent, 20); // 50 / 250
  assert.equal(reportIndicator.objectiveTitle, 'Improve waste collection');
  assert.equal(indStats.find((i) => i.name === 'Validated reports').progressPercent, 24);

  // Delete indicator
  const delIndicator = await request(app).delete(`${API}/indicators/${indicator.id}`).set(bearer(ctx.adminToken));
  assert.equal(delIndicator.status, 200);
  assert.equal(delIndicator.body.data.deleted, true);
  assert.equal((await request(app).delete(`${API}/indicators/${indicator.id}`).set(bearer(ctx.adminToken))).status, 404);

  // Delete objective (cascades indicators)
  const delObjective = await request(app).delete(`${API}/objectives/${objective.id}`).set(bearer(ctx.adminToken));
  assert.equal(delObjective.status, 200);
  assert.equal(delObjective.body.data.deleted, true);
  assert.equal((await request(app).get(`${API}/objectives/${objective.id}`).set(bearer(ctx.adminToken))).status, 404);
  const dashAfter = await request(app).get(`${API}/statistics/dashboard`).set(bearer(ctx.adminToken));
  assert.equal(dashAfter.body.data.indicators.length, 0);

  // Dashboard empty-state sanity
  const empty = dashAfter.body.data;
  assert.equal(empty.reports.total, 0);
  assert.equal(empty.reportsLast7Days.length, 7);
  assert.equal(empty.reportsByCategory.length, 2);
  assert.ok(empty.reportsByCategory.every((c) => c.count === 0));
  assert.deepEqual(empty.reportsByStatus, []);
  assert.ok(t);
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

test('notifications are private, support filters, mark-as-read and deletion', async () => {
  // Generate a schedule notification for both citizens
  const created = await request(app).post(`${API}/schedules`).set(bearer(ctx.adminToken)).send({
    title: 'Paper collection', area: 'Centre Ville', collectionDate: addDays(today(), 1), startTime: '08:00', endTime: '10:00',
  });
  assert.equal(created.status, 201);

  const list = await request(app).get(`${API}/notifications`).set(bearer(ctx.citizenToken));
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.meta.unreadCount, 1);
  assert.equal(list.body.meta.total, 1);
  const noteId = list.body.data[0].id;

  // Only the owner can read/modify/delete a notification
  assert.equal((await request(app).patch(`${API}/notifications/${noteId}/read`).set(bearer(ctx.citizen2Token))).status, 404);
  assert.equal((await request(app).delete(`${API}/notifications/${noteId}`).set(bearer(ctx.citizen2Token))).status, 404);

  // Mark as read
  const read = await request(app).patch(`${API}/notifications/${noteId}/read`).set(bearer(ctx.citizenToken));
  assert.equal(read.status, 200);
  assert.equal(read.body.data.notification.isRead, true);
  const unreadList = await request(app).get(`${API}/notifications?unread=true`).set(bearer(ctx.citizenToken));
  assert.equal(unreadList.body.meta.total, 0);
  assert.equal(unreadList.body.meta.unreadCount, 0);

  // Second notification + pagination + mark-all-read
  const update = await request(app).patch(`${API}/schedules/${created.body.data.schedule.id}`).set(bearer(ctx.adminToken)).send({ startTime: '07:30' });
  assert.equal(update.status, 200);

  const all = await request(app).get(`${API}/notifications?limit=1&page=1`).set(bearer(ctx.citizenToken));
  assert.equal(all.body.meta.total, 2);
  assert.equal(all.body.meta.totalPages, 2);
  assert.equal(all.body.meta.unreadCount, 1);
  assert.equal(all.body.data.length, 1);

  const readAll = await request(app).post(`${API}/notifications/read-all`).set(bearer(ctx.citizenToken));
  assert.equal(readAll.status, 200);
  assert.equal(readAll.body.data.updated, 1);

  // Delete a notification
  const removed = await request(app).delete(`${API}/notifications/${noteId}`).set(bearer(ctx.citizenToken));
  assert.equal(removed.status, 200);
  assert.equal(removed.body.data.deleted, true);
  const remaining = await request(app).get(`${API}/notifications`).set(bearer(ctx.citizenToken));
  assert.equal(remaining.body.meta.total, 1);
});
