const { pool } = require('../config/db');

/**
 * POST /api/customers
 * Create a new customer.
 */
async function createCustomer(req, res, next) {
  try {
    const { name, email, phone } = req.body;

    const result = await pool.query(
      `INSERT INTO customers (name, email, phone)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, email, phone || null]
    );

    return res.status(201).json({
      success: true,
      data: result.rows[0],
      message: 'Customer created successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/customers
 * Retrieve all customers ordered by creation date descending.
 */
async function getAllCustomers(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT * FROM customers ORDER BY created_at DESC`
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
 * GET /api/customers/:id
 * Retrieve a single customer by primary key.
 */
async function getCustomerById(req, res, next) {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT * FROM customers WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: true,
        message: `Customer with id ${id} not found.`,
        status: 404,
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/customers/:id
 * Partial update — only supplied fields are changed.
 * Builds the SET clause dynamically to avoid overwriting untouched columns.
 */
async function updateCustomer(req, res, next) {
  try {
    const { id } = req.params;
    const { name, email, phone } = req.body;

    // Build dynamic SET clause from provided fields only
    const fields = [];
    const values = [];
    let paramIndex = 1;

    if (name !== undefined) { fields.push(`name = $${paramIndex++}`); values.push(name); }
    if (email !== undefined) { fields.push(`email = $${paramIndex++}`); values.push(email); }
    if (phone !== undefined) { fields.push(`phone = $${paramIndex++}`); values.push(phone); }

    if (fields.length === 0) {
      return res.status(400).json({
        error: true,
        message: 'No updatable fields provided.',
        status: 400,
      });
    }

    values.push(id); // last param for WHERE id = $N
    const result = await pool.query(
      `UPDATE customers SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: true,
        message: `Customer with id ${id} not found.`,
        status: 404,
      });
    }

    return res.status(200).json({
      success: true,
      data: result.rows[0],
      message: 'Customer updated successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/customers/:id
 * Hard-delete a customer. Cascades to bookings via FK.
 */
async function deleteCustomer(req, res, next) {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `DELETE FROM customers WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: true,
        message: `Customer with id ${id} not found.`,
        status: 404,
      });
    }

    return res.status(200).json({
      success: true,
      data: { id: result.rows[0].id },
      message: 'Customer deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createCustomer,
  getAllCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
};
