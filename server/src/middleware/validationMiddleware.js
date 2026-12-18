const { ZodError } = require('zod');

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => issue.message)
        .join(', ');
      return res.status(400).json({ message: message || 'Invalid request data.', code: 'VALIDATION_ERROR' });
    }
    req.body = result.data;
    next();
  };
}

module.exports = { validateBody };
