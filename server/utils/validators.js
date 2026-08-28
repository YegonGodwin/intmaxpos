const Joi = require('joi');

// Opening-stock distribution entries (per-branch allocation of stock)
const stockAllocationSchema = Joi.object({
  branchId: Joi.string().uuid().required(),
  quantity: Joi.number().integer().min(0).required()
});

const authSchemas = {
  register: Joi.object({
    username: Joi.string().trim().min(3).max(50).required(),
    email: Joi.string().trim().lowercase().email().required(),
    password: Joi.string().min(6).required(),
    role: Joi.string().valid('superadmin', 'admin', 'manager', 'cashier')
  }),
  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required()
  })
};

const productSchemas = {
  create: Joi.object({
    name: Joi.string().required(),
    sku: Joi.string().required(),
    barcode: Joi.string().trim().max(64).allow('', null),
    barcodeType: Joi.string().valid('manufacturer_gtin', 'internal').allow(null),
    price: Joi.number().positive().required(),
    costPrice: Joi.number().positive(),
    stockQuantity: Joi.number().integer().min(0),
    // Optional explicit distribution of the opening stock across branches.
    // When present it takes precedence over stockQuantity + branchId.
    stockAllocations: Joi.array().items(stockAllocationSchema).allow(null),
    minStockLevel: Joi.number().integer().min(0),
    categoryId: Joi.string().uuid().allow('', null),
    branchId: Joi.string().uuid().allow(null),
    unit: Joi.string(),
    description: Joi.string().allow(''),
    image: Joi.string().allow('', null)
  }),
  update: Joi.object({
    name: Joi.string(),
    sku: Joi.string(),
    barcode: Joi.string().trim().max(64).allow('', null),
    barcodeType: Joi.string().valid('manufacturer_gtin', 'internal').allow(null),
    price: Joi.number().positive(),
    costPrice: Joi.number().positive(),
    stockQuantity: Joi.number().integer().min(0),
    // When present on update, this REPLACES the whole per-branch distribution
    // for the product (absolute quantities, not deltas).
    stockAllocations: Joi.array().items(stockAllocationSchema).allow(null),
    minStockLevel: Joi.number().integer().min(0),
    categoryId: Joi.string().uuid().allow('', null),
    branchId: Joi.string().uuid().allow(null),
    unit: Joi.string(),
    description: Joi.string().allow(''),
    image: Joi.string().allow('', null)
  })
};

const saleSchemas = {
  create: Joi.object({
    idempotencyKey: Joi.string().trim().max(128).optional().allow(null, ''),
    branchId: Joi.string().uuid().optional().allow(null, ''),
    paymentMethod: Joi.string().valid('cash', 'card', 'm-pesa', 'credit', 'other').required(),
    customerId: Joi.string().uuid().optional().allow(null, ''),
    amountTendered: Joi.number().min(0).allow(null),
    notes: Joi.string().allow('', null),
    discountType: Joi.string().valid('percentage', 'fixed').allow(null),
    discountValue: Joi.number().min(0).when('discountType', {
      is: 'percentage',
      then: Joi.number().min(0).max(100),
      otherwise: Joi.number().min(0)
    }).allow(null),
    taxRate: Joi.number().min(0).max(1).optional().allow(null),
    taxAmount: Joi.number().min(0).optional().allow(null),
    items: Joi.array().items(
      Joi.object({
        productId: Joi.string().uuid().required(),
        quantity: Joi.number().integer().positive().required(),
        unitBarcode: Joi.string().trim().allow('', null)
      })
    ).min(1).required()
  })
};

const customerSchemas = {
  create: Joi.object({
    name: Joi.string().required(),
    email: Joi.string().email().allow('', null),
    phone: Joi.string().allow('', null)
  }),
  update: Joi.object({
    name: Joi.string(),
    email: Joi.string(),
    phone: Joi.string()
  })
};

const supplierSchemas = {
  create: Joi.object({
    name: Joi.string().required(),
    contact: Joi.string().allow('', null),
    email: Joi.string().allow('', null),
    phone: Joi.string().allow('', null),
    category: Joi.string().allow('', null)
  }),
  purchaseOrder: Joi.object({
    supplierId: Joi.string().uuid().required(),
    expectedAt: Joi.date(),
    notes: Joi.string().allow('', null),
    items: Joi.array().items(
      Joi.object({
        productName: Joi.string().required(),
        sku: Joi.string().allow('', null),
        quantity: Joi.number().integer().positive().required(),
        unitCost: Joi.number().positive().required()
      })
    ).min(1).required()
  })
};

const stockTransferSchemas = {
  create: Joi.object({
    fromBranch: Joi.string().required(),
    toBranch: Joi.string().required(),
    notes: Joi.string().allow('', null),
    items: Joi.array().items(
      Joi.object({
        productName: Joi.string().required(),
        sku: Joi.string().allow('', null),
        quantity: Joi.number().integer().positive().required()
      })
    ).min(1).required()
  })
};

const paymentSchemas = {
  // STK Push request. When saleId is supplied the amount defaults to the
  // sale's outstanding balance; standalone payments must state an amount.
  stkPush: Joi.object({
    saleId: Joi.string().uuid().allow(null),
    amount: Joi.number().precision(2).positive().max(1_000_000).when('saleId', {
      is: Joi.exist(),
      then: Joi.optional(),
      otherwise: Joi.required()
    }),
    phoneNumber: Joi.string().trim()
      .pattern(/^[+0-9][0-9\s()+-]{8,19}$/)
      .required()
  })
};

module.exports = {
  authSchemas,
  productSchemas,
  saleSchemas,
  customerSchemas,
  supplierSchemas,
  stockTransferSchemas,
  paymentSchemas
};
