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
const makeRoom = (overrides = {}) => ({
  room_number: `R${Date.now()}`,
  type: 'single',
  price_per_night: 100.00,
  ...overrides,
});

// ─────────────────────────────────────────────────────────────
// POST /api/rooms
// ─────────────────────────────────────────────────────────────
describe('POST /api/rooms', () => {
  it('creates a room and returns 201', async () => {
    const payload = makeRoom();
    const res = await request(app).post('/api/rooms').send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.room_number).toBe(payload.room_number);
    expect(res.body.data.status).toBe('available');
  });

  it('returns 400 when room_number is missing', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .send({ type: 'single', price_per_night: 100 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 400 when type is missing', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .send({ room_number: 'R001', price_per_night: 100 });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 400 when price_per_night is missing', async () => {
    const res = await request(app)
      .post('/api/rooms')
      .send({ room_number: 'R001', type: 'single' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 409 on duplicate room_number', async () => {
    const payload = makeRoom({ room_number: 'DUPLICATE' });
    await request(app).post('/api/rooms').send(payload);
    const res = await request(app).post('/api/rooms').send(payload);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/rooms
// ─────────────────────────────────────────────────────────────
describe('GET /api/rooms', () => {
  it('returns all rooms without filter', async () => {
    await request(app).post('/api/rooms').send(makeRoom({ room_number: 'A1' }));
    await request(app).post('/api/rooms').send(makeRoom({ room_number: 'A2' }));

    const res = await request(app).get('/api/rooms');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
  });

  it('filters rooms by ?status=available', async () => {
    // Create one room and manually put another in maintenance
    const r1 = await request(app).post('/api/rooms').send(makeRoom({ room_number: 'B1' }));
    const r2 = await request(app).post('/api/rooms').send(makeRoom({ room_number: 'B2' }));

    await request(app)
      .put(`/api/rooms/${r2.body.data.id}`)
      .send({ status: 'maintenance' });

    const res = await request(app).get('/api/rooms?status=available');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].room_number).toBe('B1');
  });

  it('returns 400 for an invalid status filter', async () => {
    const res = await request(app).get('/api/rooms?status=invalid');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// PUT /api/rooms/:id
// ─────────────────────────────────────────────────────────────
describe('PUT /api/rooms/:id', () => {
  it('updates room status to maintenance', async () => {
    const created = await request(app).post('/api/rooms').send(makeRoom({ room_number: 'C1' }));
    const { id } = created.body.data;

    const res = await request(app)
      .put(`/api/rooms/${id}`)
      .send({ status: 'maintenance' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('maintenance');
  });

  it('rejects invalid status value', async () => {
    const created = await request(app).post('/api/rooms').send(makeRoom({ room_number: 'C2' }));
    const { id } = created.body.data;

    const res = await request(app)
      .put(`/api/rooms/${id}`)
      .send({ status: 'broken' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 404 for a non-existent room', async () => {
    const res = await request(app).put('/api/rooms/99999').send({ type: 'suite' });
    expect(res.status).toBe(404);
  });
});
