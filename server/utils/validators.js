const Joi = require('joi');

const authSchemas = {
  register: Joi.object({
    username: Joi.string().alphanum().min(3).max(30).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    role: Joi.string().valid('admin', 'manager', 'cashier')
  }),
  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  })
};

const productSchemas = {
  create: Joi.object({
    name: Joi.string().required(),
    sku: Joi.string().required(),
    price: Joi.number().positive().required(),
    costPrice: Joi.number().positive(),
    stockQuantity: Joi.number().integer().min(0),
    minStockLevel: Joi.number().integer().min(0),
    categoryId: Joi.string().uuid().required()
  }),
  update: Joi.object({
    name: Joi.string(),
    sku: Joi.string(),
    price: Joi.number().positive(),
    costPrice: Joi.number().positive(),
    stockQuantity: Joi.number().integer().min(0),
    minStockLevel: Joi.number().integer().min(0),
    categoryId: Joi.string().uuid()
  })
};

const saleSchemas = {
  create: Joi.object({
    paymentMethod: Joi.string().valid('cash', 'card', 'm-pesa', 'other').required(),
    items: Joi.array().items(
      Joi.object({
        productId: Joi.string().uuid().required(),
        quantity: Joi.number().integer().positive().required()
      })
    ).min(1).required()
  })
};

module.exports = {
  authSchemas,
  productSchemas,
  saleSchemas
};
