const { Tenant } = require('../models');
const {
  getTenantFromCache,
  setTenantInCache
} = require('../utils/tenantCache');

/**
 * tenantMiddleware
 *
 * Resolves the current tenant from the request and attaches req.tenant.
 *
 * Resolution order:
 *  1. Subdomain from Host header  →  esna.intmax.com  ⇒  subdomain = "esna"
 *  2. X-Tenant-Subdomain header   →  for dev / API clients that cannot set subdomain
 *  3. ?__tenant= query param      →  last-resort dev override
 *
 * Caching:
 *  Resolved tenants are stored in an in-process LRU cache (5 min TTL, 500 max)
 *  to avoid a DB round-trip on every request. Call invalidateTenantCache(subdomain)
 *  from the tenant admin controller whenever isActive or plan changes.
 *
 * Returns 404 if the subdomain cannot be resolved to an active Tenant.
 */
async function tenantMiddleware(req, res, next) {
  try {
    let subdomain = null;

    // 1. Extract from Host header
    const host = req.headers.host || '';
    const hostWithoutPort = host.split(':')[0];
    const parts = hostWithoutPort.split('.');

    const isBareLocalhost =
      hostWithoutPort === 'localhost' ||
      /^\d+\.\d+\.\d+\.\d+$/.test(hostWithoutPort);

    if (!isBareLocalhost) {
      if (parts.length >= 3) {
        subdomain = parts[0].toLowerCase();
      } else if (parts.length === 2 && hostWithoutPort.endsWith('.localhost')) {
        subdomain = parts[0].toLowerCase();
      }
      if (subdomain === 'www') subdomain = null;
    }

    // 2. Fallback: custom header (mobile apps, Postman, dev proxies)
    if (!subdomain && req.headers['x-tenant-subdomain']) {
      subdomain = String(req.headers['x-tenant-subdomain']).toLowerCase().trim();
    }

    // 3. Fallback: query param (dev / testing only)
    if (!subdomain && req.query.__tenant) {
      subdomain = String(req.query.__tenant).toLowerCase().trim();
    }

    if (!subdomain) {
      // Root domain — superadmin or health check
      req.tenant = null;
      return next();
    }

    // ── Cache lookup (avoids DB hit on every request) ─────────────────────
    const cached = getTenantFromCache(subdomain);
    if (cached) {
      req.tenant = cached;
      return next();
    }

    // ── Cache miss — query DB and populate cache ──────────────────────────
    const tenant = await Tenant.findOne({ where: { subdomain, isActive: true } });

    if (!tenant) {
      return res.status(404).json({
        message: `Tenant "${subdomain}" not found or is inactive.`
      });
    }

    setTenantInCache(subdomain, tenant);
    req.tenant = tenant;
    next();
  } catch (err) {
    console.error('tenantMiddleware error:', err);
    res.status(500).json({ message: 'Tenant resolution failed' });
  }
}

/**
 * requireTenant
 *
 * Guard for routes that must have a tenant context.
 * Always place after tenantMiddleware.
 */
function requireTenant(req, res, next) {
  if (!req.tenant) {
    return res.status(400).json({ message: 'No tenant context for this request.' });
  }
  next();
}

module.exports = { tenantMiddleware, requireTenant };
