const { pool } = require('../config/db');

const VALID_STATUSES = ['available', 'occupied', 'maintenance'];

/**
 * POST /api/rooms
 * Add a new room.
 */
async function createRoom(req, res, next) {
  try {
    const { room_number, type, price_per_night, status } = req.body;

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: true,
        message: `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}.`,
        status: 400,
      });
    }

    const result = await pool.query(
      `INSERT INTO rooms (room_number, type, price_per_night, status)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [room_number, type, price_per_night, status || 'available']
    );

    return res.status(201).json({
      success: true,
      data: result.rows[0],
      message: 'Room created successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/rooms
 * Get all rooms. Supports optional ?status= query filter.
 */
async function getAllRooms(req, res, next) {
  try {
    const { status } = req.query;

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: true,
        message: `Invalid status filter. Allowed values: ${VALID_STATUSES.join(', ')}.`,
        status: 400,
      });
    }

    let query = `SELECT * FROM rooms`;
    const params = [];

    if (status) {
      query += ` WHERE status = $1`;
      params.push(status);
    }

    query += ` ORDER BY room_number ASC`;

    const result = await pool.query(query, params);

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/rooms/:id
 * Update room type, price, or status. Partial update supported.
 */
async function updateRoom(req, res, next) {
  try {
    const { id } = req.params;
    const { type, price_per_night, status } = req.body;

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: true,
        message: `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}.`,
        status: 400,
      });
    }

    const fields = [];
    const values = [];
    let paramIndex = 1;

    if (type !== undefined) { fields.push(`type = $${paramIndex++}`); values.push(type); }
    if (price_per_night !== undefined) { fields.push(`price_per_night = $${paramIndex++}`); values.push(price_per_night); }
    if (status !== undefined) { fields.push(`status = $${paramIndex++}`); values.push(status); }

    if (fields.length === 0) {
      return res.status(400).json({
        error: true,
        message: 'No updatable fields provided.',
        status: 400,
      });
    }

    values.push(id);
    const result = await pool.query(
      `UPDATE rooms SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: true,
        message: `Room with id ${id} not found.`,
        status: 404,
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
      message: 'Room updated successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { createRoom, getAllRooms, updateRoom };
