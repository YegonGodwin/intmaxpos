/**
 * planGuard.js
 *
 * Plan-based feature gating for the multi-tenant POS.
 *
 * PLAN TIERS
 * ──────────
 *  trial        14-day free trial — limited to 1 branch, 3 users, 100 products.
 *               Trial expiry is also enforced here.
 *  starter      Small shop: 2 branches, 10 users, 500 products.
 *  professional Growing business: 10 branches, 50 users, 5,000 products.
 *  enterprise   No hard limits — effectively unlimited.
 *
 * EXPORTS
 * ───────
 *  requirePlan(...plans)   — Reject request if tenant's plan is not in the list.
 *  checkTrialExpiry        — Reject if the tenant is on trial and trialEndsAt < now.
 *  checkBranchLimit        — Reject branch creation if tenant is at plan limit.
 *  checkUserLimit          — Reject user creation if tenant is at plan limit.
 *  checkProductLimit       — Reject product creation if tenant is at plan limit.
 *
 * All middleware functions:
 *  - Skip gracefully (call next()) when req.tenant is null (superadmin routes).
 *  - Return 403 with a structured JSON body including the upgrade URL.
 */

const { Branch, User, Product } = require('../models');

// ── Plan definition table ─────────────────────────────────────────────────────
const PLAN_LIMITS = {
  trial:        { branches: 1,        users: 3,         products: 100       },
  starter:      { branches: 2,        users: 10,        products: 500       },
  professional: { branches: 10,       users: 50,        products: 5_000     },
  enterprise:   { branches: Infinity, users: Infinity,  products: Infinity  }
};

// Features that require at least a certain plan level.
// Add new feature flags here as the product grows.
const FEATURE_PLANS = {
  reports_advanced: ['professional', 'enterprise'],
  multi_branch:     ['starter', 'professional', 'enterprise'],
  api_access:       ['professional', 'enterprise'],
  audit_logs:       ['starter', 'professional', 'enterprise']
};

const UPGRADE_URL = process.env.UPGRADE_URL || '/billing/upgrade';

/**
 * Returns the plan limits for a tenant. Falls back to trial limits if the
 * plan field is somehow unrecognised (defensive).
 */
function getLimits(plan) {
  return PLAN_LIMITS[plan] || PLAN_LIMITS.trial;
}

/**
 * requirePlan(...allowedPlans)
 *
 * Usage:
 *   router.post('/branches', protect, requirePlan('starter', 'professional', 'enterprise'), createBranch);
 *
 * Rejects requests from tenants whose plan is not in the allowed list.
 */
function requirePlan(...allowedPlans) {
  return (req, res, next) => {
    if (!req.tenant) return next(); // superadmin bypass

    if (!allowedPlans.includes(req.tenant.plan)) {
      return res.status(403).json({
        message:     `This feature requires a ${allowedPlans.join(' or ')} plan.`,
        currentPlan: req.tenant.plan,
        upgradeUrl:  UPGRADE_URL
      });
    }
    next();
  };
}

/**
 * checkTrialExpiry
 *
 * Blocks requests from tenants on the trial plan once their trial period ends.
 * Other plans are not affected — billing enforcement is handled externally.
 *
 * Usage:
 *   app.use('/api/', checkTrialExpiry);
 */
function checkTrialExpiry(req, res, next) {
  if (!req.tenant) return next();
  if (req.tenant.plan !== 'trial') return next();

  const { trialEndsAt } = req.tenant;
  if (trialEndsAt && new Date(trialEndsAt) < new Date()) {
    return res.status(403).json({
      message:    'Your free trial has expired. Please upgrade to continue.',
      expiredAt:  trialEndsAt,
      upgradeUrl: UPGRADE_URL
    });
  }
  next();
}

/**
 * checkBranchLimit
 *
 * Counts existing branches before allowing creation of a new one.
 *
 * Usage:
 *   router.post('/', protect, authorize('admin'), checkBranchLimit, createBranch);
 */
async function checkBranchLimit(req, res, next) {
  if (!req.tenant) return next();

  try {
    const limit = getLimits(req.tenant.plan).branches;
    if (!isFinite(limit)) return next(); // enterprise — no limit

    const count = await Branch.count({ where: { tenantId: req.tenant.id } });
    if (count >= limit) {
      return res.status(403).json({
        message:     `Your ${req.tenant.plan} plan allows a maximum of ${limit} branch${limit === 1 ? '' : 'es'}. Upgrade to add more.`,
        currentPlan: req.tenant.plan,
        limit,
        current:     count,
        upgradeUrl:  UPGRADE_URL
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * checkUserLimit
 *
 * Counts existing users (excluding superadmin) before allowing user creation.
 *
 * Usage:
 *   router.post('/', protect, authorize('admin'), checkUserLimit, createUser);
 */
async function checkUserLimit(req, res, next) {
  if (!req.tenant) return next();

  try {
    const limit = getLimits(req.tenant.plan).users;
    if (!isFinite(limit)) return next();

    const count = await User.count({
      where: { tenantId: req.tenant.id, role: { $ne: 'superadmin' } }
    });
    if (count >= limit) {
      return res.status(403).json({
        message:     `Your ${req.tenant.plan} plan allows a maximum of ${limit} user${limit === 1 ? '' : 's'}. Upgrade to add more.`,
        currentPlan: req.tenant.plan,
        limit,
        current:     count,
        upgradeUrl:  UPGRADE_URL
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * checkProductLimit
 *
 * Counts active products before allowing creation of a new one.
 *
 * Usage:
 *   router.post('/', protect, authorize('admin', 'manager'), checkProductLimit, createProduct);
 */
async function checkProductLimit(req, res, next) {
  if (!req.tenant) return next();

  try {
    const limit = getLimits(req.tenant.plan).products;
    if (!isFinite(limit)) return next();

    const count = await Product.count({
      where: { tenantId: req.tenant.id, isActive: true }
    });
    if (count >= limit) {
      return res.status(403).json({
        message:     `Your ${req.tenant.plan} plan allows a maximum of ${limit} active product${limit === 1 ? '' : 's'}. Upgrade or archive existing products.`,
        currentPlan: req.tenant.plan,
        limit,
        current:     count,
        upgradeUrl:  UPGRADE_URL
      });
    }
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * requireFeature(featureKey)
 *
 * Gate a route behind a named feature flag defined in FEATURE_PLANS above.
 *
 * Usage:
 *   router.get('/advanced', protect, requireFeature('reports_advanced'), getAdvancedReport);
 */
function requireFeature(featureKey) {
  return (req, res, next) => {
    if (!req.tenant) return next();

    const allowed = FEATURE_PLANS[featureKey];
    if (!allowed) {
      // Unknown feature key — fail safe: allow access rather than silently blocking
      console.warn(`planGuard.requireFeature: unknown feature key "${featureKey}"`);
      return next();
    }

    if (!allowed.includes(req.tenant.plan)) {
      return res.status(403).json({
        message:     `This feature (${featureKey}) is not available on your current plan.`,
        currentPlan: req.tenant.plan,
        requiredPlans: allowed,
        upgradeUrl:  UPGRADE_URL
      });
    }
    next();
  };
}

module.exports = {
  PLAN_LIMITS,
  FEATURE_PLANS,
  requirePlan,
  checkTrialExpiry,
  checkBranchLimit,
  checkUserLimit,
  checkProductLimit,
  requireFeature
};
