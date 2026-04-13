/**
 * Middleware factory that validates required body fields.
 *
 * Usage:
 *   router.post('/', validateRequest(['name', 'email']), controller.create);
 *
 * @param {string[]} requiredFields - List of field names that must be present and non-empty.
 * @returns {Function} Express middleware
 */
function validateRequest(requiredFields) {
  return (req, res, next) => {
    const missing = requiredFields.filter(
      (field) => req.body[field] === undefined || req.body[field] === null || req.body[field] === ''
    );

    if (missing.length > 0) {
      return res.status(400).json({
        error: true,
        message: `Missing required fields: ${missing.join(', ')}`,
        status: 400,
      });
    }

    return next();
  };
}

module.exports = validateRequest;
