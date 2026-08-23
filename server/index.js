const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
require('dotenv').config();

const sequelize = require('./config/database');
const { tenantMiddleware } = require('./middlewares/tenant');

const authRoutes          = require('./routes/authRoutes');
const userRoutes          = require('./routes/userRoutes');
const productRoutes       = require('./routes/productRoutes');
const categoryRoutes      = require('./routes/categoryRoutes');
const saleRoutes          = require('./routes/saleRoutes');
const customerRoutes      = require('./routes/customerRoutes');
const supplierRoutes      = require('./routes/supplierRoutes');
const branchRoutes        = require('./routes/branchRoutes');
const stockTransferRoutes = require('./routes/stockTransferRoutes');
const reportRoutes        = require('./routes/reportRoutes');
const receiptRoutes       = require('./routes/receiptRoutes');
const notificationRoutes  = require('./routes/notificationRoutes');
const tenantRoutes        = require('./routes/tenantRoutes');

const app = express();

// ── Core middleware ────────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // Allow all *.intmax.com subdomains + local dev origins
    const allowed = [
      /^https?:\/\/([\w-]+\.)?intmax\.com$/,
      /^http:\/\/localhost:\d+$/,
      /^http:\/\/127\.0\.0\.1:\d+$/
    ];
    if (!origin || allowed.some(re => re.test(origin))) {
      callback(null, true);
    } else {
      callback(new Error(`CORS: origin ${origin} not allowed`));
    }
  },
  credentials: true
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb', parameterLimit: 1_000_000 }));

// ── Tenant resolution ─────────────────────────────────────────────────────────
// Runs on every request; attaches req.tenant (or null for root/superadmin domain)
app.use(tenantMiddleware);

// ── Superadmin routes (no tenant context required) ────────────────────────────
app.use('/api/superadmin/tenants', tenantRoutes);

// ── Tenant-scoped routes ──────────────────────────────────────────────────────
app.use('/api/auth',            authRoutes);
app.use('/api/users',           userRoutes);
app.use('/api/products',        productRoutes);
app.use('/api/categories',      categoryRoutes);
app.use('/api/sales',           saleRoutes);
app.use('/api/customers',       customerRoutes);
app.use('/api/suppliers',       supplierRoutes);
app.use('/api/branches',        branchRoutes);
app.use('/api/stock-transfers', stockTransferRoutes);
app.use('/api/reports',         reportRoutes);
app.use('/api/receipts',        receiptRoutes);
app.use('/api/notifications',   notificationRoutes);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    message: 'IntMax POS API',
    status:  'ok',
    tenant:  req.tenant ? req.tenant.subdomain : 'root'
  });
});

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error(err.stack);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ message: err.message || 'Internal Server Error' });
});

// ── Start server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('Database connected.');

    await sequelize.sync({ alter: process.env.NODE_ENV !== 'production' });
    console.log('Models synced.');

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT} [${process.env.NODE_ENV}]`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
