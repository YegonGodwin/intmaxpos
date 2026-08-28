/**
 * utils/cache.js
 *
 * Redis-backed cache utility using ioredis.
 *
 * DESIGN PRINCIPLES
 * ─────────────────
 *  1. Graceful degradation — if Redis is unavailable (misconfigured URL, down
 *     server, no REDIS_URL env var), all cache operations silently become no-ops
 *     and the application falls through to the database. Redis is a performance
 *     layer, NOT a required dependency.
 *
 *  2. Tenant-scoped keys — cache keys are always prefixed with the tenant ID so
 *     data from one tenant is never accidentally served to another.
 *
 *  3. Pattern invalidation — reports, catalogs and summaries can be flushed in
 *     one call using a glob pattern (e.g. `tenant:abc123:reports:*`).
 *     Note: KEYS is O(N) and should only be used for invalidation, not hot paths.
 *
 *  4. TTLs are the primary safety net — even if an invalidation call is missed,
 *     stale data will expire automatically within the configured TTL.
 *
 * CACHE KEY CONVENTION
 * ────────────────────
 *  tenant:{tenantId}:{resource}:{params...}
 *
 *  Examples:
 *    tenant:uuid:reports:summary:2024-01-01:2024-01-31:branchId
 *    tenant:uuid:reports:top-products:5
 *    tenant:uuid:reports:payment-breakdown:2024-01-01:2024-01-31
 *
 * ENV VARS
 * ────────
 *  REDIS_URL     Redis connection string  e.g. redis://localhost:6379
 *                Defaults to redis://127.0.0.1:6379 if not set.
 *  CACHE_TTL     Default TTL in seconds.  Default: 120 (2 minutes for reports)
 */

const Redis = require('ioredis');

// ── Redis client (lazy singleton) ─────────────────────────────────────────────

let client = null;
let redisAvailable = false;

function getClient() {
  if (client) return client;

  const url = process.env.REDIS_URL;
  if (!url) {
    // Redis not configured — all operations will be no-ops
    return null;
  }

  client = new Redis(url, {
    // Retry briefly on connection failure; stop trying after 3 attempts so
    // a missing Redis does not hang the process indefinitely on startup.
    maxRetriesPerRequest: 1,
    retryStrategy(times) {
      if (times > 3) {
        console.warn('[cache] Redis unavailable after 3 retries — disabling cache layer.');
        redisAvailable = false;
        return null; // Stop retrying
      }
      return Math.min(times * 200, 1000); // exponential back-off up to 1s
    },
    lazyConnect: true
  });

  client.on('connect', () => {
    redisAvailable = true;
    console.info('[cache] Redis connected.');
  });

  client.on('error', (err) => {
    if (redisAvailable) {
      console.warn('[cache] Redis error — falling back to no-cache mode:', err.message);
    }
    redisAvailable = false;
  });

  // Attempt connection in background; failures are handled by the error listener
  client.connect().catch(() => {});

  return client;
}

// ── Public API ────────────────────────────────────────────────────────────────

const DEFAULT_TTL = parseInt(process.env.CACHE_TTL || '120', 10); // seconds

/**
 * Retrieve a cached value.
 * @param {string} key
 * @returns {Promise<any|null>} Parsed JSON value, or null on miss / Redis down.
 */
async function getCache(key) {
  const redis = getClient();
  if (!redis || !redisAvailable) return null;

  try {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('[cache] getCache error:', err.message);
    return null;
  }
}

/**
 * Store a value with a TTL.
 * @param {string} key
 * @param {any}    value   Must be JSON-serialisable.
 * @param {number} [ttl]   TTL in seconds. Defaults to CACHE_TTL env var or 120s.
 */
async function setCache(key, value, ttl = DEFAULT_TTL) {
  const redis = getClient();
  if (!redis || !redisAvailable) return;

  try {
    await redis.setex(key, ttl, JSON.stringify(value));
  } catch (err) {
    console.warn('[cache] setCache error:', err.message);
  }
}

/**
 * Delete a single key.
 * @param {string} key
 */
async function deleteCache(key) {
  const redis = getClient();
  if (!redis || !redisAvailable) return;

  try {
    await redis.del(key);
  } catch (err) {
    console.warn('[cache] deleteCache error:', err.message);
  }
}

/**
 * Delete all keys matching a glob pattern.
 *
 * Use for cache invalidation on write operations (e.g. invalidate all report
 * caches for a tenant when a new sale is processed).
 *
 * CAUTION: KEYS is O(N) across the entire keyspace. Use only for admin /
 * write-path invalidation, never on hot read paths. For very large Redis
 * instances, replace with SCAN-based iteration.
 *
 * @param {string} pattern  e.g. "tenant:abc123:reports:*"
 */
async function invalidateCache(pattern) {
  const redis = getClient();
  if (!redis || !redisAvailable) return;

  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (err) {
    console.warn('[cache] invalidateCache error:', err.message);
  }
}

/**
 * Build a namespaced cache key for tenant-scoped resources.
 * @param {string} tenantId
 * @param {...string} segments  Key segments to join with ':'
 * @returns {string}
 */
function cacheKey(tenantId, ...segments) {
  return `tenant:${tenantId}:${segments.join(':')}`;
}

/**
 * Returns true when Redis is connected and available.
 * Use in health-check endpoints.
 */
function isCacheAvailable() {
  return redisAvailable;
}

module.exports = {
  getCache,
  setCache,
  deleteCache,
  invalidateCache,
  cacheKey,
  isCacheAvailable
};
