const jwt = require('jsonwebtoken');
const { User, Branch } = require('../models');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findByPk(decoded.id, {
        attributes: { exclude: ['password'] },
        include: [{ model: Branch, required: false }]
      });

      if (!req.user) {
        return res.status(401).json({ message: 'User not found' });
      }

      if (!req.user.isActive) {
        return res.status(401).json({ message: 'Account is deactivated' });
      }

      // Tenant isolation guard:
      // If the route has a tenant context, the authenticated user MUST belong to that tenant.
      // Superadmins (role === 'superadmin') bypass this check.
      if (req.tenant && req.user.role !== 'superadmin') {
        if (String(req.user.tenantId) !== String(req.tenant.id)) {
          return res.status(403).json({
            message: 'Access denied: your account does not belong to this tenant.'
          });
        }
      }

      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role ${req.user.role} is not authorized to access this route`
      });
    }
    next();
  };
};

module.exports = { protect, authorize };
