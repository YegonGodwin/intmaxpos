/**
 * rateLimit.js
 *
 * Tiered rate limiting using express-rate-limit.
 *
 * Three limiters:
 *
 *  1. apiLimiter      — applied to all /api/* routes
 *     500 req / 15 min per (tenantId + IP) pair.
 *     Keying by tenant + IP means one busy tenant cannot starve others,
 *     and one IP under a tenant cannot starve other IPs of the same tenant.
 *
 *  2. authLimiter     — applied to login and PIN-auth routes only
 *     20 req / 15 min per IP (brute-force protection).
 *     Lower ceiling; failures here don't hurt normal cashier operations.
 *
 *  3. sensitiveLimiter — applied to routes that touch billing, plan changes,
 *     or password resets where extra caution is warranted.
 *     30 req / 15 min per IP.
 *
 * All limiters:
 *  - Use standard RFC headers (RateLimit-*) — legacyHeaders disabled.
 *  - Skip rate-limiting when NODE_ENV === 'test'.
 *  - Return JSON error bodies consistent with the rest of the API.
 *
 * When Redis is added (utils/cache.js), swap the store to a RedisStore so
 * limits are shared across PM2 cluster workers rather than per-process.
 */

const rateLimit = require('express-rate-limit');

const IS_TEST = process.env.NODE_ENV === 'test';

// ── 1. General API limiter ────────────────────────────────────────────────────
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,          // 15 minutes
  max:      500,
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  skip:     () => IS_TEST,

  // Key: resolved tenant id (or 'root' for superadmin) + originating IP.
  // This isolates tenants from each other — a misbehaving tenant's cashiers
  // cannot exhaust the quota of a different tenant.
  keyGenerator: (req) => {
    const tenantId = req.tenant?.id || 'root';
    const ip       = req.ip || req.socket?.remoteAddress || 'unknown';
    return `rl:api:${tenantId}:${ip}`;
  },

  handler: (req, res) => {
    res.status(429).json({
      message: 'Too many requests. Please slow down and try again shortly.',
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000)
    });
  }
});

// ── 2. Auth / login limiter (brute-force protection) ─────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      20,
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  skip:     () => IS_TEST,

  // Key by IP only — we don't have a tenant yet at the auth stage
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    return `rl:auth:${ip}`;
  },

  handler: (req, res) => {
    res.status(429).json({
      message: 'Too many login attempts. Try again in 15 minutes.',
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000)
    });
  }
});

// ── 3. Sensitive operations limiter ──────────────────────────────────────────
// Applied to superadmin tenant mutation routes and password-reset endpoints.
const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      30,
  standardHeaders: 'draft-7',
  legacyHeaders:   false,
  skip:     () => IS_TEST,

  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    return `rl:sensitive:${ip}`;
  },

  handler: (req, res) => {
    res.status(429).json({
      message: 'Too many requests on this endpoint. Please wait before retrying.',
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000)
    });
  }
});

module.exports = { apiLimiter, authLimiter, sensitiveLimiter };
