const {
  uploadBufferToCloudinary,
  uploadBase64ToCloudinary,
  deleteImageFromCloudinary,
  extractPublicIdFromUrl,
  isCloudinaryConfigured
} = require('../services/cloudinaryService');

/**
 * @desc    Upload & process an image to Cloudinary (WebP output, optimized compression)
 * @route   POST /api/upload/image
 * @access  Private (Authenticated users)
 */
exports.uploadImage = async (req, res) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(500).json({
        message: 'Cloudinary storage is not configured. Please ensure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL) are set in environment variables.'
      });
    }

    const tenantId = req.tenant?.id || null;
    let result;

    if (req.file) {
      // Direct file upload via multipart/form-data.
      // Cloudinary converts ANY source format (jpeg/png/gif/avif/...) to .webp.
      result = await uploadBufferToCloudinary(req.file.buffer, {
        tenantId,
        folder: req.body.folder || undefined
      });
    } else if (typeof req.body.image === 'string' && req.body.image.trim()) {
      // Base64 data-URI or remote image URL
      const source = req.body.image.trim();

      // Boundary validation: reject non-image data URIs (e.g. data:text/html)
      // with a 400 before the request ever reaches Cloudinary.
      if (/^data:/i.test(source) && !/^data:image\//i.test(source)) {
        return res.status(400).json({ message: 'Only image data URIs (data:image/*) are accepted.' });
      }

      result = await uploadBase64ToCloudinary(source, {
        tenantId,
        folder: req.body.folder || undefined
      });
    } else {
      return res.status(400).json({ message: 'No image file or image data provided.' });
    }

    res.status(200).json({
      success: true,
      url: result.secure_url,
      secure_url: result.secure_url,
      public_id: result.public_id,
      format: result.format, // always 'webp'
      width: result.width,
      height: result.height,
      bytes: result.bytes
    });
  } catch (error) {
    console.error('Image upload controller error:', error);
    res.status(500).json({
      message: error.message || 'Failed to process and upload image to Cloudinary.'
    });
  }
};

/**
 * @desc    Delete an image from Cloudinary
 * @route   DELETE /api/upload/image
 * @access  Private (Admin / Manager)
 */
exports.deleteImage = async (req, res) => {
  try {
    const { publicId, url } = req.body;
    const targetPublicId = publicId || (url ? extractPublicIdFromUrl(url) : null);

    if (!targetPublicId) {
      return res.status(400).json({ message: 'publicId or valid Cloudinary url is required.' });
    }

    const result = await deleteImageFromCloudinary(targetPublicId);
    res.status(200).json({
      success: true,
      message: 'Image deleted successfully',
      result
    });
  } catch (error) {
    console.error('Image delete controller error:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete image from Cloudinary.'
    });
  }
};
