/**
 * config/database.js
 *
 * Sequelize connection with environment-driven pool configuration.
 *
 * Pool sizing guide:
 *  - For a single-process deployment: DB_POOL_MAX = 10–20 is typical.
 *  - For PM2 cluster mode (N workers): each worker gets its own pool, so
 *    effective total connections = N × DB_POOL_MAX.
 *    Set DB_POOL_MAX to (postgres max_connections / N) with headroom for
 *    background tasks. A safe formula: Math.floor(100 / numCPUs) - 2.
 *  - If using PgBouncer in transaction mode, DB_POOL_MAX can be raised
 *    significantly because PgBouncer multiplexes connections server-side.
 *
 * Environment variables (all optional — safe defaults shown):
 *
 *   DB_POOL_MAX       Max connections in pool                 default: 10
 *   DB_POOL_MIN       Min idle connections                    default: 2
 *   DB_POOL_ACQUIRE   Ms to wait for a free connection        default: 15000
 *   DB_POOL_IDLE      Ms before an idle connection is released default: 10000
 *   DB_POOL_EVICT     Ms interval for idle-connection sweep   default: 1000
 */

const { Sequelize } = require('sequelize');
require('dotenv').config();

const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    // Keep TCP connections alive — prevents mid-idle drops on managed DBs
    // (e.g. Railway, Supabase, Render which close idle sockets after ~5 min)
    keepAlive: true
  },
  pool: {
    max:     parseInt(process.env.DB_POOL_MAX     || '10',  10),
    min:     parseInt(process.env.DB_POOL_MIN     || '2',   10),
    acquire: parseInt(process.env.DB_POOL_ACQUIRE || '15000', 10),
    idle:    parseInt(process.env.DB_POOL_IDLE    || '10000', 10),
    evict:   parseInt(process.env.DB_POOL_EVICT   || '1000',  10)
  }
});

module.exports = sequelize;
