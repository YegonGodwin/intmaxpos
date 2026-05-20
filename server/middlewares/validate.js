const Joi = require('joi');

const validate = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body, {
      abortEarly: false, // Include all errors, not just the first one
      allowUnknown: true, // Allow fields not in schema (like timestamps)
      stripUnknown: true  // Remove unknown fields from req.body
    });

    if (error) {
      const errorMessage = error.details.map((details) => details.message).join(', ');
      return res.status(400).json({ message: errorMessage });
    }

    next();
  };
};

module.exports = validate;
