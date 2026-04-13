/**
 * Simple logger that suppresses output in production to avoid leaking internals.
 * In test/dev environments it falls through to console methods.
 */
const isProd = process.env.NODE_ENV === 'production';

const logger = {
  info: (...args) => { if (!isProd) console.info('[INFO]', ...args); },
  warn: (...args) => { if (!isProd) console.warn('[WARN]', ...args); },
  error: (...args) => console.error('[ERROR]', ...args), // always log real errors
  debug: (...args) => { if (process.env.NODE_ENV === 'development') console.debug('[DEBUG]', ...args); },
};

module.exports = logger;
