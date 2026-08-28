/**
 * tenantCache.js
 *
 * In-process LRU cache for resolved Tenant records.
 *
 * Problem it solves:
 *   tenantMiddleware runs on every single request and was hitting Postgres
 *   with a findOne() each time. With many tenants and high request rates this
 *   adds unnecessary DB load and latency to every route.
 *
 * Design:
 *   - LRU with a 5-minute TTL: stale after a plan/status change propagates
 *     within 5 min, which is acceptable for POS traffic patterns.
 *   - Max 500 entries — one per subdomain. Even at 500 tenants the memory
 *     footprint is a few MB at most (tenant rows are small).
 *   - invalidateTenantCache() is called by the tenant admin controller
 *     whenever a tenant's isActive or plan fields change so the cache
 *     evicts immediately rather than waiting for TTL.
 *
 * Note: this is a single-process cache. In a PM2 cluster each worker
 * maintains its own cache. That is acceptable — worst case a newly
 * deactivated tenant is still cached in some workers for up to 5 min.
 * For stricter enforcement use Redis (see utils/cache.js for Redis layer).
 */

const { LRUCache } = require('lru-cache');

const TENANT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TENANT_CACHE_MAX    = 500;

const cache = new LRUCache({
  max:  TENANT_CACHE_MAX,
  ttl:  TENANT_CACHE_TTL_MS,
  // Return stale value while a background re-fetch is in progress
  allowStale: false
});

/**
 * Retrieve a cached Tenant by subdomain. Returns null on cache miss.
 * @param {string} subdomain
 * @returns {object|null}
 */
function getTenantFromCache(subdomain) {
  return cache.get(subdomain) ?? null;
}

/**
 * Store a Tenant record in the cache keyed by subdomain.
 * @param {string} subdomain
 * @param {object} tenant  — Sequelize model instance or plain object
 */
function setTenantInCache(subdomain, tenant) {
  cache.set(subdomain, tenant);
}

/**
 * Evict a single tenant from the cache. Call this whenever a tenant's
 * isActive, plan, or subdomain changes so the next request fetches fresh data.
 * @param {string} subdomain
 */
function invalidateTenantCache(subdomain) {
  cache.delete(subdomain);
}

/**
 * Flush the entire tenant cache. Use with caution (e.g. mass-deactivation event).
 */
function clearTenantCache() {
  cache.clear();
}

/** Expose cache size for health-check / metrics endpoints. */
function tenantCacheSize() {
  return cache.size;
}

module.exports = {
  getTenantFromCache,
  setTenantInCache,
  invalidateTenantCache,
  clearTenantCache,
  tenantCacheSize
};
