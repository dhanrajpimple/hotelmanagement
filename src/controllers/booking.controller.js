const { pool } = require('../config/db');

/**
 * POST /api/bookings
 * Create a booking with full SERIALIZABLE transaction to prevent concurrent double-bookings.
 *
 * Why SERIALIZABLE and not READ COMMITTED?
 * With READ COMMITTED (Postgres default), two concurrent POST /bookings requests can BOTH
 * run the overlap SELECT, both see zero conflicts, and both proceed to INSERT — resulting in
 * a double booking. SERIALIZABLE detects this phantom-read anomaly and forces one of the
 * transactions to abort with a serialization failure (SQLSTATE 40001), which we catch and
 * convert into a 409 response. The client (or a retry layer) can then re-attempt.
 */
async function createBooking(req, res, next) {
  const client = await pool.connect();
  try {
    const { customer_id, room_id, check_in, check_out } = req.body;

    // --- Application-level date validation ---

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const checkInDate = new Date(check_in);
    const checkOutDate = new Date(check_out);

    if (checkInDate < today) {
      return res.status(400).json({
        error: true,
        message: 'check_in date cannot be in the past.',
        status: 400,
      });
    }

    if (checkOutDate <= checkInDate) {
      return res.status(400).json({
        error: true,
        message: 'check_out must be strictly after check_in.',
        status: 400,
      });
    }

    // --- Serializable transaction block ---
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL SERIALIZABLE');

    // 1. Overlap check — exclude cancelled/checked_out bookings.
    //    Overlap condition: existing.check_in < new.check_out AND existing.check_out > new.check_in
    const overlapResult = await client.query(
      `SELECT id FROM bookings
       WHERE room_id = $1
         AND status NOT IN ('cancelled', 'checked_out')
         AND check_in  < $3
         AND check_out > $2`,
      [room_id, check_in, check_out]
    );

    if (overlapResult.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: true,
        message: 'Room is not available for the selected dates.',
        status: 409,
      });
    }

    // 2. Fetch room price to compute total_amount inside the transaction.
    //    Doing this inside the transaction ensures we read a consistent price even if
    //    another request updates it concurrently.
    const roomResult = await client.query(
      `SELECT price_per_night, status FROM rooms WHERE id = $1 FOR UPDATE`,
      [room_id]
    );

    if (roomResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: true,
        message: `Room with id ${room_id} not found.`,
        status: 404,
      });
    }

    const { price_per_night } = roomResult.rows[0];

    // 3. Calculate number of nights and total amount.
    const nights = Math.round(
      (checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const totalAmount = (parseFloat(price_per_night) * nights).toFixed(2);

    // 4. Insert the booking. Room status stays 'available' until actual check-in.
    const bookingResult = await client.query(
      `INSERT INTO bookings (customer_id, room_id, check_in, check_out, total_amount)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [customer_id, room_id, check_in, check_out, totalAmount]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      data: bookingResult.rows[0],
      message: 'Booking created successfully.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});

    // PostgreSQL serialization failure — two concurrent transactions conflicted.
    // SQLSTATE 40001 = serialization_failure
    if (err.code === '40001') {
      return res.status(409).json({
        error: true,
        message: 'Room is not available for the selected dates.',
        status: 409,
      });
    }

    return next(err);
  } finally {
    client.release();
  }
}

/**
 * GET /api/bookings
 * Retrieve all bookings joined with customer and room data.
 */
async function getAllBookings(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT
         b.id,
         b.check_in,
         b.check_out,
         b.status,
         b.total_amount,
         b.created_at,
         c.id   AS customer_id,
         c.name AS customer_name,
         c.email AS customer_email,
         r.id          AS room_id,
         r.room_number,
         r.type        AS room_type,
         r.price_per_night
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN rooms     r ON r.id = b.room_id
       ORDER BY b.created_at DESC`
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/bookings/:id
 * Cancel a booking. Only 'confirmed' bookings may be cancelled.
 * Sets room status back to 'available'.
 */
async function cancelBooking(req, res, next) {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: true,
        message: `Booking with id ${id} not found.`,
        status: 404,
      });
    }

    const booking = bookingResult.rows[0];

    if (['checked_in', 'checked_out', 'cancelled'].includes(booking.status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: true,
        message: `Cannot cancel a booking with status '${booking.status}'.`,
        status: 409,
      });
    }

    // Mark booking cancelled
    await client.query(
      `UPDATE bookings SET status = 'cancelled' WHERE id = $1`,
      [id]
    );

    // Return room to available pool
    await client.query(
      `UPDATE rooms SET status = 'available' WHERE id = $1`,
      [booking.room_id]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      data: { id: booking.id },
      message: 'Booking cancelled successfully.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * PATCH /api/bookings/:id/checkin
 * Check in a guest. Only allowed when booking status is 'confirmed'.
 * Sets room status to 'occupied'.
 */
async function checkIn(req, res, next) {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: true,
        message: `Booking with id ${id} not found.`,
        status: 404,
      });
    }

    const booking = bookingResult.rows[0];

    if (booking.status !== 'confirmed') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: true,
        message: `Cannot check in — booking status is '${booking.status}'. Only 'confirmed' bookings can be checked in.`,
        status: 409,
      });
    }

    const updatedBooking = await client.query(
      `UPDATE bookings SET status = 'checked_in' WHERE id = $1 RETURNING *`,
      [id]
    );

    await client.query(
      `UPDATE rooms SET status = 'occupied' WHERE id = $1`,
      [booking.room_id]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      data: updatedBooking.rows[0],
      message: 'Check-in successful.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
}

/**
 * PATCH /api/bookings/:id/checkout
 * Check out a guest. Only allowed when booking status is 'checked_in'.
 * Sets room status back to 'available'.
 */
async function checkOut(req, res, next) {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: true,
        message: `Booking with id ${id} not found.`,
        status: 404,
      });
    }

    const booking = bookingResult.rows[0];

    if (booking.status !== 'checked_in') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: true,
        message: `Cannot check out — booking status is '${booking.status}'. Only 'checked_in' bookings can be checked out.`,
        status: 409,
      });
    }

    const updatedBooking = await client.query(
      `UPDATE bookings SET status = 'checked_out' WHERE id = $1 RETURNING *`,
      [id]
    );

    await client.query(
      `UPDATE rooms SET status = 'available' WHERE id = $1`,
      [booking.room_id]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      success: true,
      data: updatedBooking.rows[0],
      message: 'Check-out successful.',
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  createBooking,
  getAllBookings,
  cancelBooking,
  checkIn,
  checkOut,
};
