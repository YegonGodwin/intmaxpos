const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const bcrypt = require('bcryptjs');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  username: {
    type: DataTypes.STRING,
    allowNull: false
    // unique: true removed — uniqueness enforced per-tenant via index below
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    // unique: true removed — uniqueness enforced per-tenant via index below
    validate: {
      isEmail: true
    }
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('superadmin', 'admin', 'manager', 'cashier'),
    defaultValue: 'cashier'
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  pin: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  indexes: [
    { unique: true, fields: ['username', 'tenantId'] },
    { unique: true, fields: ['email',    'tenantId'] }
  ],
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
      if (user.pin) {
        const salt = await bcrypt.genSalt(10);
        user.pin = await bcrypt.hash(String(user.pin), salt);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
      if (user.changed('pin') && user.pin) {
        const salt = await bcrypt.genSalt(10);
        user.pin = await bcrypt.hash(String(user.pin), salt);
      }
    }
  }
});

User.prototype.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

User.prototype.comparePin = async function(candidatePin) {
  if (!this.pin) return false;
  return await bcrypt.compare(String(candidatePin), this.pin);
};

module.exports = User;
