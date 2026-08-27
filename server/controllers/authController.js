const jwt     = require('jsonwebtoken');
const { User, Branch, Tenant } = require('../models');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });

// ─── Login ────────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Scope lookup to this tenant (req.tenant set by tenantMiddleware)
    const whereClause = { email };
    if (req.tenant) whereClause.tenantId = req.tenant.id;

    const user = await User.findOne({
      where: whereClause,
      include: [{ model: Branch, required: false }]
    });

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(401).json({ message: 'Account is deactivated' });
    }

    res.json({
      id:       user.id,
      username: user.username,
      email:    user.email,
      role:     user.role,
      branchId: user.branchId,
      tenantId: user.tenantId,
      Branch:   user.Branch,
      hasPin:   Boolean(user.pin),
      token:    generateToken(user.id)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ─── Register (tenant-scoped) ─────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const username = req.body.username.trim();
    const email    = req.body.email.trim().toLowerCase();
    const { password, role, branchId, pin } = req.body;

    // Scope uniqueness check to this tenant
    const tenantId = req.tenant?.id || null;

    const emailExists = await User.findOne({ where: { email, tenantId } });
    if (emailExists) {
      return res.status(400).json({ message: 'A user with this email already exists' });
    }

    const usernameExists = await User.findOne({ where: { username, tenantId } });
    if (usernameExists) {
      return res.status(400).json({ message: 'A user with this username already exists' });
    }

    const user = await User.create({
      username,
      email,
      password,
      role,
      branchId: branchId || null,
      tenantId,
      pin: pin ? String(pin).trim() : null
    });

    const userWithBranch = await User.findByPk(user.id, {
      include: [{ model: Branch, required: false }]
    });

    res.status(201).json({
      id:       user.id,
      username: user.username,
      email:    user.email,
      role:     user.role,
      branchId: user.branchId,
      tenantId: user.tenantId,
      Branch:   userWithBranch.Branch,
      hasPin:   Boolean(user.pin),
      token:    generateToken(user.id)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ─── Get current user ─────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  const plain = req.user.toJSON ? req.user.toJSON() : { ...req.user };
  plain.hasPin = Boolean(req.user.pin);
  delete plain.pin;
  res.json(plain);
};

// ─── Update Current User's Manager Override PIN ──────────────────────────────
exports.updateMyPin = async (req, res) => {
  try {
    const { currentPassword, newPin } = req.body;

    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (currentPassword) {
      const valid = await user.comparePassword(currentPassword);
      if (!valid) {
        return res.status(400).json({ message: 'Incorrect current password' });
      }
    }

    if (newPin && (String(newPin).length < 4 || String(newPin).length > 8)) {
      return res.status(400).json({ message: 'PIN must be between 4 and 8 numeric digits' });
    }

    await user.update({ pin: newPin ? String(newPin).trim() : null });

    res.json({
      success: true,
      message: newPin ? 'Override PIN updated successfully' : 'Override PIN removed successfully',
      hasPin: Boolean(newPin)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ─── Tenant config (public — no auth required) ───────────────────────────────
// Used by the frontend on boot to load branding, currency, VAT, etc.
exports.getTenantConfig = async (req, res) => {
  if (!req.tenant) {
    return res.status(404).json({ message: 'No tenant context found for this domain.' });
  }

  // Return only safe, public-facing config — never internal IDs to unauthenticated callers
  res.json({
    subdomain:     req.tenant.subdomain,
    name:          req.tenant.name,
    businessName:  req.tenant.businessName,
    logoUrl:       req.tenant.logoUrl,
    primaryColor:  req.tenant.primaryColor,
    currency:      req.tenant.currency,
    currencySymbol:req.tenant.currencySymbol,
    vatRate:       parseFloat(req.tenant.vatRate),
    vatEnabled:    req.tenant.vatEnabled,
    receiptHeader: req.tenant.receiptHeader,
    receiptFooter: req.tenant.receiptFooter,
    phone:         req.tenant.phone,
    email:         req.tenant.email,
    address:       req.tenant.address,
    taxPin:        req.tenant.taxPin,
    plan:          req.tenant.plan,
  });
};

// ─── Update tenant config (admin only, tenant-scoped) ────────────────────────
exports.updateTenantConfig = async (req, res) => {
  if (!req.tenant) {
    return res.status(400).json({ message: 'No tenant context.' });
  }

  const allowed = [
    'name', 'businessName', 'logoUrl', 'primaryColor',
    'currency', 'currencySymbol', 'vatRate', 'vatEnabled',
    'receiptHeader', 'receiptFooter',
    'phone', 'email', 'address', 'taxPin'
  ];

  const updates = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(req.body, key)) {
      updates[key] = req.body[key];
    }
  }

  await req.tenant.update(updates);

  res.json({
    message: 'Tenant configuration updated',
    config: {
      subdomain:     req.tenant.subdomain,
      name:          req.tenant.name,
      businessName:  req.tenant.businessName,
      logoUrl:       req.tenant.logoUrl,
      primaryColor:  req.tenant.primaryColor,
      currency:      req.tenant.currency,
      currencySymbol:req.tenant.currencySymbol,
      vatRate:       parseFloat(req.tenant.vatRate),
      vatEnabled:    req.tenant.vatEnabled,
      receiptHeader: req.tenant.receiptHeader,
      receiptFooter: req.tenant.receiptFooter,
      phone:         req.tenant.phone,
      email:         req.tenant.email,
      address:       req.tenant.address,
      taxPin:        req.tenant.taxPin,
    }
  });
};
