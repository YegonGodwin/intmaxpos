const express = require('express');
const router = express.Router();
const { uploadImage, deleteImage } = require('../controllers/uploadController');
const { protect, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');

// Image upload route: supports multipart/form-data ('image' or 'file' field) and JSON (base64 or URL)
router.post(
  '/image',
  protect,
  (req, res, next) => {
    // Check if Content-Type is multipart/form-data
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      return upload.single('image')(req, res, (err) => {
        if (err) {
          return res.status(err.status || 400).json({ message: err.message });
        }
        next();
      });
    }
    // Otherwise proceed to body parser JSON
    next();
  },
  uploadImage
);

// Image deletion route
router.delete('/image', protect, authorize('admin', 'manager'), deleteImage);

module.exports = router;
