require('dotenv').config();
const fs = require('fs');

const path = require('path');
const { pool } = require('./config/db');
const logger = require('./config/logger');

/**
 * Setup script to run schema.sql using the 'pg' driver.
 * This avoids the need for 'psql' to be installed in the system PATH.
 */
async function setup() {
  try {
    const schemaPath = path.join(__dirname, 'sql/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');

    logger.info('Connecting to the database...');
    const client = await pool.connect();

    try {
      logger.info('Executing schema.sql...');
      await client.query(sql);
      logger.info('Database setup completed successfully.');
    } finally {
      client.release();
    }
  } catch (err) {
    logger.error('Error during database setup:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

setup();
