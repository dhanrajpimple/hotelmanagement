process.env.NODE_ENV = 'test';

const request = require('supertest');
const app = require('../src/app');
const { resetSchema, cleanDb, closePool } = require('./helpers/setup');

beforeAll(async () => {
  await resetSchema();
});

beforeEach(async () => {
  await cleanDb();
});

afterAll(async () => {
  await closePool();
});

// ── Helpers ───────────────────────────────────────────────────
const validCustomer = () => ({
  name: 'Alice Smith',
  email: `alice_${Date.now()}@example.com`,
  phone: '9876543210',
});

// ─────────────────────────────────────────────────────────────
// POST /api/customers
// ─────────────────────────────────────────────────────────────
describe('POST /api/customers', () => {
  it('creates a customer and returns 201', async () => {
    const payload = validCustomer();
    const res = await request(app).post('/api/customers').send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ name: payload.name, email: payload.email });
    expect(res.body.data.id).toBeDefined();
  });

  it('returns 400 when name is missing', async () => {
    const res = await request(app)
      .post('/api/customers')
      .send({ email: 'no-name@example.com' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
    expect(res.body.message).toMatch(/name/i);
  });

  it('returns 400 when email is missing', async () => {
    const res = await request(app)
      .post('/api/customers')
      .send({ name: 'Bob' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 409 on duplicate email', async () => {
    const payload = validCustomer();
    await request(app).post('/api/customers').send(payload);

    const res = await request(app).post('/api/customers').send(payload);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/customers
// ─────────────────────────────────────────────────────────────
describe('GET /api/customers', () => {
  it('returns an array', async () => {
    await request(app).post('/api/customers').send(validCustomer());
    const res = await request(app).get('/api/customers');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/customers/:id
// ─────────────────────────────────────────────────────────────
describe('GET /api/customers/:id', () => {
  it('returns 200 with the correct customer', async () => {
    const created = await request(app).post('/api/customers').send(validCustomer());
    const { id } = created.body.data;

    const res = await request(app).get(`/api/customers/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(id);
  });

  it('returns 404 for a non-existent id', async () => {
    const res = await request(app).get('/api/customers/99999');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// PUT /api/customers/:id
// ─────────────────────────────────────────────────────────────
describe('PUT /api/customers/:id', () => {
  it('updates customer name and returns updated record', async () => {
    const created = await request(app).post('/api/customers').send(validCustomer());
    const { id } = created.body.data;

    const res = await request(app)
      .put(`/api/customers/${id}`)
      .send({ name: 'Updated Name' });

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Updated Name');
  });

  it('returns 404 for non-existent customer', async () => {
    const res = await request(app)
      .put('/api/customers/99999')
      .send({ name: 'Ghost' });

    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/customers/:id
// ─────────────────────────────────────────────────────────────
describe('DELETE /api/customers/:id', () => {
  it('deletes customer and subsequent GET returns 404', async () => {
    const created = await request(app).post('/api/customers').send(validCustomer());
    const { id } = created.body.data;

    const deleteRes = await request(app).delete(`/api/customers/${id}`);
    expect(deleteRes.status).toBe(200);

    const getRes = await request(app).get(`/api/customers/${id}`);
    expect(getRes.status).toBe(404);
  });
});
