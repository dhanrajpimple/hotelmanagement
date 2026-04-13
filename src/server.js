const app = require('./app');
const { testConnection } = require('./config/db');
const logger = require('./config/logger');

const PORT = process.env.PORT || 3000;

/**
 * Start the Hotel Management System server.
 * Connects to the database first to ensure availability.
 */
testConnection()
  .then(() => {
    logger.info('Database connection established.');
    app.listen(PORT, () => {
      logger.info(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    logger.error('Failed to connect to the database:', err.message);
    process.exit(1);
  });
