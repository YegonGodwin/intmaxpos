const jwt = require('jsonwebtoken');
const { User, Branch } = require('../models');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d'
  });
};

exports.register = async (req, res) => {
  try {
    const username = req.body.username.trim();
    const email = req.body.email.trim().toLowerCase();
    const { password, role, branchId } = req.body;

    const emailExists = await User.findOne({ where: { email } });
    if (emailExists) {
      return res.status(400).json({ message: 'A user with this email already exists' });
    }

    const usernameExists = await User.findOne({ where: { username } });
    if (usernameExists) {
      return res.status(400).json({ message: 'A user with this username already exists' });
    }

    const user = await User.create({
      username,
      email,
      password,
      role,
      branchId: branchId || null
    });

    const userWithBranch = await User.findByPk(user.id, {
      include: [{ model: Branch, required: false }]
    });

    res.status(201).json({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
      Branch: userWithBranch.Branch,
      token: generateToken(user.id)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({
      where: { email },
      include: [{ model: Branch, required: false }]
    });

    if (user && (await user.comparePassword(password))) {
      res.json({
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
        Branch: user.Branch,
        token: generateToken(user.id)
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getMe = async (req, res) => {
  res.json(req.user);
};
