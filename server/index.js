const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
require('dotenv').config();

const sequelize = require('./config/database');
const { tenantMiddleware } = require('./middlewares/tenant');
const { apiLimiter, authLimiter, sensitiveLimiter } = require('./middlewares/rateLimit');
const { checkTrialExpiry } = require('./middlewares/planGuard');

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
const uploadRoutes        = require('./routes/uploadRoutes');
const paymentRoutes       = require('./routes/paymentRoutes');
const shiftRoutes         = require('./routes/shiftRoutes');
const auditRoutes         = require('./routes/auditRoutes');

const app = express();

// ── Core middleware ────────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // If no origin (e.g. mobile apps, curl, Postman, same-origin), allow
    if (!origin) return callback(null, true);

    const allowedPatterns = [
      /^https?:\/\/([\w-]+\.)*intmax\.com(:\d+)?$/,
      /^https?:\/\/([\w-]+\.)*localhost(:\d+)?$/,
      /^https?:\/\/127\.0\.0\.1(:\d+)?$/,
      /^https?:\/\/([\w-]+\.)*vercel\.app$/
    ];

    const isAllowed = allowedPatterns.some(re => re.test(origin));
    if (isAllowed || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Subdomain']
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb', parameterLimit: 1_000_000 }));

// ── Tenant resolution ─────────────────────────────────────────────────────────
// Runs on every request; attaches req.tenant (or null for root/superadmin domain)
app.use(tenantMiddleware);

// ── Rate limiting ─────────────────────────────────────────────────────────────
// Applied after tenant resolution so the API limiter can key by tenantId + IP.
// Auth limiter is re-applied narrowly on login routes for brute-force protection.
app.use('/api/', apiLimiter);

// ── Trial expiry guard ────────────────────────────────────────────────────────
// Blocks requests from tenants whose trial has lapsed.
// Runs on all /api/ routes except auth (so the tenant can still log in to see
// an upgrade prompt) and superadmin routes.
app.use('/api/', (req, res, next) => {
  // Skip the guard for auth and superadmin routes
  if (req.path.startsWith('/auth') || req.path.startsWith('/superadmin')) return next();
  checkTrialExpiry(req, res, next);
});

// ── Superadmin routes (no tenant context required) ────────────────────────────
app.use('/api/superadmin/tenants', sensitiveLimiter, tenantRoutes);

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
app.use('/api/upload',          uploadRoutes);
app.use('/api/payments',        paymentRoutes);
app.use('/api/shifts',          shiftRoutes);
app.use('/api/audit-logs',      auditRoutes);

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  const { isCacheAvailable } = require('./utils/cache');
  res.json({
    message: 'IntMax POS API',
    status:  'ok',
    tenant:  req.tenant ? req.tenant.subdomain : 'root',
    cache:   isCacheAvailable() ? 'redis:connected' : 'redis:unavailable (no-cache mode)'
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

    // Ensure PostgreSQL ENUM type includes superadmin if the table already existed
    try {
      await sequelize.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enum_Users_role') THEN
            ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'superadmin';
          END IF;
        END
        $$;
      `);
    } catch (e) {
      console.warn('Enum check notice:', e.message);
    }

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
