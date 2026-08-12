const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const sequelize = require('./config/database');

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

const app = express();

// Middlewares
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
// Increase body size limits to accept larger payloads (base64 images, PDFs, etc.)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb', parameterLimit: 1000000 }));

// Routes
app.use('/api/auth',           authRoutes);
app.use('/api/users',          userRoutes);
app.use('/api/products',       productRoutes);
app.use('/api/categories',     categoryRoutes);
app.use('/api/sales',          saleRoutes);
app.use('/api/customers',      customerRoutes);
app.use('/api/suppliers',      supplierRoutes);
app.use('/api/branches',       branchRoutes);
app.use('/api/stock-transfers',stockTransferRoutes);
app.use('/api/reports',        reportRoutes);
app.use('/api/receipts',       receiptRoutes);
app.use('/api/notifications',  notificationRoutes);

// Health check
app.get('/', (req, res) => {
  res.json({ message: 'IntMax POS API', status: 'ok' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error'
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('Database connected.');

    // Use alter:true in dev only — use migrations in production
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
