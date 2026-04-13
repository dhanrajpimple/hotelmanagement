require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../../src/config/db');

/**
 * Load and execute the schema SQL file against the test DB.
 * This drops and recreates all tables, giving each suite a clean slate.
 */
async function resetSchema() {
  const schemaPath = path.join(__dirname, '../../src/sql/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(sql);
}

/**
 * Truncate all tables in reverse FK dependency order.
 * Called between individual tests (not suites) where full schema reset is too slow.
 */
async function cleanDb() {
  await pool.query('TRUNCATE TABLE bookings, rooms, customers RESTART IDENTITY CASCADE');
}

/**
 * Close the pg pool after all tests complete to allow Jest to exit cleanly.
 */
async function closePool() {
  await pool.end();
}

module.exports = { resetSchema, cleanDb, closePool };
