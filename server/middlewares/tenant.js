const { Tenant } = require('../models');

/**
 * tenantMiddleware
 *
 * Resolves the current tenant from the request Host header.
 * Strategy (in order):
 *  1. Subdomain of the Host header  →  esna.intmax.com  ⇒  subdomain = "esna"
 *  2. X-Tenant-Subdomain header     →  for dev / API clients that cannot set a subdomain
 *  3. ?__tenant=  query param       →  last-resort dev override
 *
 * Sets req.tenant on success.
 * Returns 404 if the subdomain cannot be resolved to an active Tenant.
 * Routes that genuinely need no tenant (superadmin bootstrap) can call next() explicitly.
 */
async function tenantMiddleware(req, res, next) {
  try {
    let subdomain = null;

    // 1. Extract from Host header
    const host = req.headers.host || '';
    // Strip port, then split on first dot: "esna.intmax.com" → "esna"
    const hostWithoutPort = host.split(':')[0];
    const parts = hostWithoutPort.split('.');

    // Must have at least 3 parts (sub.domain.tld) or be a subdomain on localhost (e.g. esna.localhost)
    const isBareLocalhost = hostWithoutPort === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(hostWithoutPort);
    if (!isBareLocalhost) {
      if (parts.length >= 3) {
        subdomain = parts[0].toLowerCase();
      } else if (parts.length === 2 && hostWithoutPort.endsWith('.localhost')) {
        subdomain = parts[0].toLowerCase();
      }
      if (subdomain === 'www') subdomain = null;
    }

    // 2. Fallback: custom header (useful for mobile apps, Postman, dev proxies)
    if (!subdomain && req.headers['x-tenant-subdomain']) {
      subdomain = String(req.headers['x-tenant-subdomain']).toLowerCase().trim();
    }

    // 3. Fallback: query param (dev / testing only)
    if (!subdomain && req.query.__tenant) {
      subdomain = String(req.query.__tenant).toLowerCase().trim();
    }

    if (!subdomain) {
      // No tenant context — this request targets the root domain (super-admin or health check)
      req.tenant = null;
      return next();
    }

    const tenant = await Tenant.findOne({ where: { subdomain, isActive: true } });

    if (!tenant) {
      return res.status(404).json({
        message: `Tenant "${subdomain}" not found or is inactive.`
      });
    }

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
 * Use after tenantMiddleware on routes that MUST have a tenant.
 * Prevents accidentally hitting tenant-scoped routes without context.
 */
function requireTenant(req, res, next) {
  if (!req.tenant) {
    return res.status(400).json({ message: 'No tenant context for this request.' });
  }
  next();
}

module.exports = { tenantMiddleware, requireTenant };
