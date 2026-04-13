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

// ── Seed helpers ──────────────────────────────────────────────

async function createCustomer(overrides = {}) {
  const res = await request(app).post('/api/customers').send({
    name: 'Test Guest',
    email: `guest_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`,
    phone: '9999999999',
    ...overrides,
  });
  return res.body.data;
}

async function createRoom(overrides = {}) {
  const res = await request(app).post('/api/rooms').send({
    room_number: `R${Date.now()}_${Math.random().toString(36).slice(2)}`,
    type: 'double',
    price_per_night: 200.00,
    ...overrides,
  });
  return res.body.data;
}

/**
 * Return date strings offset from today.
 * offset=0 → today, offset=1 → tomorrow, etc.
 */
function dateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

// ─────────────────────────────────────────────────────────────
// POST /api/bookings — creation
// ─────────────────────────────────────────────────────────────
describe('POST /api/bookings — create booking', () => {
  it('creates a booking and returns 201 with correct total_amount', async () => {
    const customer = await createCustomer();
    const room = await createRoom({ price_per_night: 150 });

    const checkIn  = dateOffset(1);
    const checkOut = dateOffset(4); // 3 nights

    const res = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    checkIn,
      check_out:   checkOut,
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(parseFloat(res.body.data.total_amount)).toBe(450.00); // 150 × 3
    expect(res.body.data.status).toBe('confirmed');
  });

  it('returns 400 for a check_in date in the past', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const res = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(-1), // yesterday
      check_out:   dateOffset(2),
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
    expect(res.body.message).toMatch(/past/i);
  });

  it('returns 400 when check_out equals check_in', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();
    const same     = dateOffset(1);

    const res = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:  same,
      check_out: same,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 400 when check_out is before check_in', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const res = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(5),
      check_out:   dateOffset(2),
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });

  it('returns 409 for exact same-room same-dates double booking', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();
    const payload  = {
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(2),
      check_out:   dateOffset(5),
    };

    const first = await request(app).post('/api/bookings').send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post('/api/bookings').send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error).toBe(true);
    expect(second.body.message).toMatch(/not available/i);
  });

  it('returns 409 for overlapping dates (check_in of B is inside A)', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    // Booking A: days 2–6
    const a = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(2),
      check_out:   dateOffset(6),
    });
    expect(a.status).toBe(201);

    // Booking B: days 4–8 — check_in of B (day 4) is inside A (2–6)
    const b = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(4),
      check_out:   dateOffset(8),
    });
    expect(b.status).toBe(409);
  });

  it('allows booking the same room after original booking is cancelled', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();
    const payload  = {
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(2),
      check_out:   dateOffset(5),
    };

    const firstRes = await request(app).post('/api/bookings').send(payload);
    expect(firstRes.status).toBe(201);
    const bookingId = firstRes.body.data.id;

    // Cancel first booking
    const cancelRes = await request(app).delete(`/api/bookings/${bookingId}`);
    expect(cancelRes.status).toBe(200);

    // Same dates should now be bookable again
    const secondRes = await request(app).post('/api/bookings').send(payload);
    expect(secondRes.status).toBe(201);
  });

  it('allows booking the same room for non-overlapping dates', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    // Booking A: days 1–3
    const a = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    expect(a.status).toBe(201);

    // Booking B: days 3–6 — check_in of B exactly equals check_out of A (no overlap)
    const b = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(3),
      check_out:   dateOffset(6),
    });
    expect(b.status).toBe(201);
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post('/api/bookings').send({
      customer_id: 1,
      room_id: 1,
      // missing check_in and check_out
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/bookings/:id/checkin
// ─────────────────────────────────────────────────────────────
describe('PATCH /api/bookings/:id/checkin', () => {
  it('changes status to checked_in and room to occupied', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    const bookingId = bookingRes.body.data.id;

    const res = await request(app).patch(`/api/bookings/${bookingId}/checkin`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('checked_in');

    // Verify room is now occupied
    const roomRes = await request(app).get(`/api/rooms`);
    const updatedRoom = roomRes.body.data.find(r => r.id === room.id);
    expect(updatedRoom.status).toBe('occupied');
  });

  it('rejects check-in on an already checked-in booking', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    const bookingId = bookingRes.body.data.id;

    await request(app).patch(`/api/bookings/${bookingId}/checkin`);

    // Second check-in attempt
    const res = await request(app).patch(`/api/bookings/${bookingId}/checkin`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
    expect(res.body.message).toMatch(/checked_in/i);
  });

  it('returns 404 for a non-existent booking', async () => {
    const res = await request(app).patch('/api/bookings/99999/checkin');
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// PATCH /api/bookings/:id/checkout
// ─────────────────────────────────────────────────────────────
describe('PATCH /api/bookings/:id/checkout', () => {
  it('changes status to checked_out and room back to available', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    const bookingId = bookingRes.body.data.id;

    await request(app).patch(`/api/bookings/${bookingId}/checkin`);

    const res = await request(app).patch(`/api/bookings/${bookingId}/checkout`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('checked_out');

    // Room should be available again
    const roomRes = await request(app).get('/api/rooms');
    const updatedRoom = roomRes.body.data.find(r => r.id === room.id);
    expect(updatedRoom.status).toBe('available');
  });

  it('rejects check-out on a confirmed (not checked-in) booking', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    const bookingId = bookingRes.body.data.id;

    // Attempt checkout without checking in first
    const res = await request(app).patch(`/api/bookings/${bookingId}/checkout`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
    expect(res.body.message).toMatch(/confirmed/i);
  });

  it('returns 404 for a non-existent booking', async () => {
    const res = await request(app).patch('/api/bookings/99999/checkout');
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// DELETE /api/bookings/:id — cancel
// ─────────────────────────────────────────────────────────────
describe('DELETE /api/bookings/:id — cancel', () => {
  it('cancels a confirmed booking and room becomes available', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(2),
      check_out:   dateOffset(5),
    });
    const bookingId = bookingRes.body.data.id;

    const res = await request(app).delete(`/api/bookings/${bookingId}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('rejects cancellation of a checked-in booking', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });
    const bookingId = bookingRes.body.data.id;

    await request(app).patch(`/api/bookings/${bookingId}/checkin`);

    const res = await request(app).delete(`/api/bookings/${bookingId}`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe(true);
    expect(res.body.message).toMatch(/checked_in/i);
  });

  it('rejects cancellation of an already cancelled booking', async () => {
    const customer = await createCustomer();
    const room     = await createRoom();

    const bookingRes = await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(2),
      check_out:   dateOffset(5),
    });
    const bookingId = bookingRes.body.data.id;

    await request(app).delete(`/api/bookings/${bookingId}`);

    const res = await request(app).delete(`/api/bookings/${bookingId}`);
    expect(res.status).toBe(409);
  });

  it('returns 404 for a non-existent booking', async () => {
    const res = await request(app).delete('/api/bookings/99999');
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/bookings
// ─────────────────────────────────────────────────────────────
describe('GET /api/bookings', () => {
  it('returns bookings with customer name, email, and room number from JOIN', async () => {
    const customer = await createCustomer({ name: 'JOIN Test', email: `join_${Date.now()}@example.com` });
    const room     = await createRoom({ room_number: `JOIN${Date.now()}` });

    await request(app).post('/api/bookings').send({
      customer_id: customer.id,
      room_id:     room.id,
      check_in:    dateOffset(1),
      check_out:   dateOffset(3),
    });

    const res = await request(app).get('/api/bookings');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);

    const booking = res.body.data[0];
    expect(booking).toHaveProperty('customer_name');
    expect(booking).toHaveProperty('customer_email');
    expect(booking).toHaveProperty('room_number');
    expect(booking).toHaveProperty('room_type');
    expect(booking.customer_name).toBe('JOIN Test');
    expect(booking.room_number).toBe(room.room_number);
  });
});
