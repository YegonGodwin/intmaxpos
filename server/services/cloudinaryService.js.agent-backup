const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const streamifier = require('streamifier');

// Standard optimized transformation settings for inventory product images
const DEFAULT_PRODUCT_TRANSFORMATION = [
  {
    width: 800,
    height: 800,
    crop: 'limit',      // Downscale if larger than 800x800, preserving aspect ratio (never upscale)
    quality: 'auto:good', // Intelligent perceptual quality compression
    fetch_format: 'webp'  // Deliver as .webp
  }
];

/**
 * Extract Cloudinary public_id from a Cloudinary secure_url or standard URL.
 * Example: https://res.cloudinary.com/demo/image/upload/v1612345678/intmax_pos/products/abc123.webp
 * Returns: intmax_pos/products/abc123
 * @param {string} url 
 * @returns {string|null}
 */
const extractPublicIdFromUrl = (url) => {
  if (!url || typeof url !== 'string' || !url.includes('cloudinary.com')) {
    return null;
  }

  try {
    const uploadIndex = url.indexOf('/upload/');
    if (uploadIndex === -1) return null;

    let pathAfterUpload = url.substring(uploadIndex + 8); // Skip '/upload/'
    
    // Remove version segment if present (e.g. 'v1612345678/')
    pathAfterUpload = pathAfterUpload.replace(/^v\d+\//, '');

    // Remove any transformation prefixes (e.g. 'c_limit,w_800,h_800/...')
    const segments = pathAfterUpload.split('/');
    const cleanSegments = segments.filter(seg => !seg.includes(',') && !/^[whcfae]_\w+/.test(seg));
    const fullPathWithExt = cleanSegments.join('/');

    // Remove extension
    const dotIndex = fullPathWithExt.lastIndexOf('.');
    if (dotIndex !== -1) {
      return fullPathWithExt.substring(0, dotIndex);
    }
    return fullPathWithExt;
  } catch (err) {
    console.error('Failed to extract public_id from URL:', err);
    return null;
  }
};

/**
 * Upload an image buffer (from Multer memory storage) to Cloudinary.
 * Converts automatically to .webp with optimal quality compression and dimension bounds.
 * 
 * @param {Buffer} buffer - File buffer
 * @param {Object} options - Custom options (e.g. folder, tenantId, customPublicId)
 * @returns {Promise<{ url: string, secure_url: string, public_id: string, format: string, width: number, height: number, bytes: number }>}
 */
const uploadBufferToCloudinary = (buffer, options = {}) => {
  return new Promise((resolve, reject) => {
    if (!isCloudinaryConfigured()) {
      return reject(new Error('Cloudinary is not configured on the server. Please check your environment variables.'));
    }

    const folder = options.tenantId
      ? `intmax_pos/tenants/${options.tenantId}/products`
      : options.folder || 'intmax_pos/products';

    const uploadOptions = {
      folder,
      resource_type: 'image',
      format: 'webp', // Force WebP output
      transformation: DEFAULT_PRODUCT_TRANSFORMATION,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg', 'bmp', 'tiff'],
      flags: 'strip_profile', // Strip EXIF/metadata for privacy and performance
      ...options.cloudinaryOptions
    };

    const uploadStream = cloudinary.uploader.upload_stream(
      uploadOptions,
      (error, result) => {
        if (error) {
          console.error('Cloudinary buffer upload error:', error);
          return reject(error);
        }
        resolve({
          url: result.url,
          secure_url: result.secure_url,
          public_id: result.public_id,
          format: result.format, // will be 'webp'
          width: result.width,
          height: result.height,
          bytes: result.bytes
        });
      }
    );

    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
};

/**
 * Upload a Base64 data-URI, local file path, or remote URL to Cloudinary.
 * Converts automatically to .webp with optimal quality compression and dimension bounds.
 * 
 * @param {string} source - Base64 Data URI (e.g. "data:image/png;base64,...") or URL
 * @param {Object} options - Custom options (e.g. folder, tenantId)
 * @returns {Promise<{ url: string, secure_url: string, public_id: string, format: string, width: number, height: number, bytes: number }>}
 */
const uploadBase64ToCloudinary = async (source, options = {}) => {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured on the server. Please check your environment variables.');
  }

  const folder = options.tenantId
    ? `intmax_pos/tenants/${options.tenantId}/products`
    : options.folder || 'intmax_pos/products';

  const uploadOptions = {
    folder,
    resource_type: 'image',
    format: 'webp', // Force WebP output
    transformation: DEFAULT_PRODUCT_TRANSFORMATION,
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg', 'bmp', 'tiff'],
    flags: 'strip_profile',
    ...options.cloudinaryOptions
  };

  try {
    const result = await cloudinary.uploader.upload(source, uploadOptions);
    return {
      url: result.url,
      secure_url: result.secure_url,
      public_id: result.public_id,
      format: result.format, // 'webp'
      width: result.width,
      height: result.height,
      bytes: result.bytes
    };
  } catch (error) {
    console.error('Cloudinary base64/URL upload error:', error);
    throw error;
  }
};

/**
 * Delete an image asset from Cloudinary by its public ID.
 * @param {string} publicId
 * @returns {Promise<Object>}
 */
const deleteImageFromCloudinary = async (publicId) => {
  if (!publicId || !isCloudinaryConfigured()) return null;
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    return result;
  } catch (error) {
    console.warn(`Could not delete image ${publicId} from Cloudinary:`, error.message);
    return null;
  }
};

module.exports = {
  uploadBufferToCloudinary,
  uploadBase64ToCloudinary,
  deleteImageFromCloudinary,
  extractPublicIdFromUrl,
  isCloudinaryConfigured
};
