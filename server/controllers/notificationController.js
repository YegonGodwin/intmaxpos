const { Notification } = require('../models');
const { Op } = require('sequelize');

exports.getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const { branchId } = req.query;
    
    const conditions = [{ userId }];
    if (branchId) conditions.push({ branchId });
    conditions.push({ userId: null, branchId: null }); // Global alerts

    const notifications = await Notification.findAll({
      where: {
        [Op.or]: conditions
      },
      order: [['createdAt', 'DESC']],
      limit: 50
    });
    
    res.json(notifications);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ message: 'Failed to fetch notifications' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    await Notification.update({ isRead: true }, { where: { id } });
    res.json({ message: 'Marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.markAllAsRead = async (req, res) => {
  try {
    const userId = req.user.id;
    const { branchId } = req.query;

    const conditions = [{ userId }];
    if (branchId) conditions.push({ branchId });
    conditions.push({ userId: null, branchId: null });

    await Notification.update({ isRead: true }, {
      where: {
        isRead: false,
        [Op.or]: conditions
      }
    });
    res.json({ message: 'All marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
