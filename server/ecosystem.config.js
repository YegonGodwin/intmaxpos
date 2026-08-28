/**
 * ecosystem.config.js  —  PM2 process manager configuration
 *
 * USAGE
 * ─────
 *  Development (single process, with file-watch restart):
 *    pm2 start ecosystem.config.js --env development
 *
 *  Production (cluster mode, one worker per CPU):
 *    pm2 start ecosystem.config.js --env production
 *
 *  Save the process list so it auto-restarts on server reboot:
 *    pm2 save
 *    pm2 startup   ← follow the printed command
 *
 *  Graceful reload (zero-downtime deploy):
 *    pm2 reload intmax-pos
 *
 *  Monitoring dashboard:
 *    pm2 monit
 *
 * CLUSTER NOTES
 * ─────────────
 *  - `instances: 'max'` spawns one worker per logical CPU core.
 *    Tune down (e.g. instances: 2) on memory-constrained servers.
 *
 *  - Each worker maintains its own in-process LRU tenant cache and its own
 *    Sequelize pool.  Total DB connections = instances × DB_POOL_MAX.
 *    Adjust DB_POOL_MAX accordingly (e.g. 4 cores × pool 5 = 20 total conns).
 *
 *  - Rate-limit state is per-process in this config.  For exact cross-worker
 *    enforcement, add a Redis store to middlewares/rateLimit.js (ioredis is
 *    already installed).
 *
 *  - Redis report cache IS shared across workers because it is external —
 *    no extra config needed.
 *
 * MEMORY RESTART
 * ──────────────
 *  `max_memory_restart: '400M'` automatically restarts a worker that leaks
 *  memory past 400 MB.  Adjust to roughly 80% of your server's RAM divided
 *  by the number of workers.
 */

module.exports = {
  apps: [
    {
      // ── Application identity ──────────────────────────────────────────────
      name:   'intmax-pos',
      script: './index.js',
      cwd:    __dirname,

      // ── Cluster mode ──────────────────────────────────────────────────────
      instances:  'max',   // one per CPU core
      exec_mode:  'cluster',

      // ── Memory safety net ─────────────────────────────────────────────────
      max_memory_restart: '400M',

      // ── Crash recovery ────────────────────────────────────────────────────
      // Exponential back-off: wait 100ms, 200ms, 400ms… up to 5s between restarts
      min_uptime:    '5s',  // must stay up 5s to be considered "started"
      max_restarts:  10,
      restart_delay: 100,   // ms — base of exponential back-off

      // ── Log config ────────────────────────────────────────────────────────
      error_file:     './logs/pm2-error.log',
      out_file:       './logs/pm2-out.log',
      log_date_format:'YYYY-MM-DD HH:mm:ss Z',
      merge_logs:     true,  // combine worker logs into one file

      // ── Graceful shutdown ─────────────────────────────────────────────────
      // Give in-flight requests up to 10s to complete before killing the worker
      kill_timeout: 10000,

      // ── Node.js flags ─────────────────────────────────────────────────────
      // Increase heap for report-heavy tenants; adjust if you see OOM kills
      node_args: '--max-old-space-size=512',

      // ── Environment profiles ──────────────────────────────────────────────
      env: {
        // Default / development: single instance, file watch
        NODE_ENV:    'development',
        PORT:        5000,
        instances:   1,
        exec_mode:   'fork',
        watch:       false  // set to true to enable file-watch in dev
      },
      env_production: {
        NODE_ENV: 'production',
        PORT:     5000,
        // instances and exec_mode above apply in production
      }
    }
  ]
};
