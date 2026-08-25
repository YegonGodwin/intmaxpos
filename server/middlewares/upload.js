const multer = require('multer');

// Configure memory storage to process uploads directly in memory
const storage = multer.memoryStorage();

// Allowed MIME types for images.
// These are INPUT formats only — Cloudinary re-encodes every upload to WebP
// server-side (see services/cloudinaryService.js).
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
  'image/bmp',
  'image/tiff'
];

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    const error = new Error('Invalid file format. Only JPEG, PNG, WebP, GIF, AVIF, SVG, BMP, and TIFF images are allowed.');
    error.status = 400;
    cb(error, false);
  }
};

// 10MB maximum file size limit
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  },
  fileFilter
});

module.exports = upload;
