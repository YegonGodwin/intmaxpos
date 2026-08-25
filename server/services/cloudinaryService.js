const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');
const streamifier = require('streamifier');

// ─────────────────────────────────────────────────────────────────────────────
// Shared WebP pipeline (single source of truth)
// Every asset ingested into Cloudinary — multipart file buffers, base64 data
// URIs (product forms, emoji presets) or remote URLs — is normalized through
// this configuration so the FINAL stored/delivered format is always .webp.
//
// Note: animated GIFs are intentionally flattened to their first frame, which
// is the desired behavior for catalog/product photos. Add the `animated` flag
// explicitly if animation support is ever required.
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_PRODUCT_TRANSFORMATION = [
  {
    width: 800,
    height: 800,
    crop: 'limit',        // Downscale if larger than 800x800, preserving aspect ratio (never upscale)
    quality: 'auto:good', // Intelligent perceptual quality compression
    fetch_format: 'webp'  // Deliver as .webp
  }
];

// Whitelist of SOURCE formats clients may feed in; the OUTPUT is always WebP.
const ALLOWED_SOURCE_FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'svg', 'bmp', 'tiff'];

/**
 * Resolve the destination folder, honoring tenant scoping.
 * @param {Object} options
 * @returns {string}
 */
const resolveFolder = (options = {}) => (
  options.tenantId
    ? `intmax_pos/tenants/${options.tenantId}/products`
    : options.folder || 'intmax_pos/products'
);

/**
 * Build the canonical Cloudinary upload options that guarantee WebP output.
 * Keeping this in ONE factory ensures the buffer and base64/URL paths can
 * never drift apart — both enforce the exact same WebP pipeline.
 *
 * @param {Object} options - { tenantId?, folder?, cloudinaryOptions? }
 * @returns {Object}
 */
const buildWebpUploadOptions = (options = {}) => ({
  folder: resolveFolder(options),
  resource_type: 'image',
  format: 'webp',                          // Force WebP as the stored format
  transformation: DEFAULT_PRODUCT_TRANSFORMATION,
  allowed_formats: ALLOWED_SOURCE_FORMATS, // Restrict acceptable source formats
  flags: 'strip_profile',                  // Strip EXIF/metadata for privacy and performance
  ...(options.cloudinaryOptions || {})
});

/**
 * Defensive boundary check: never forward a non-image data URI (or empty
 * source) to Cloudinary. Returns the trimmed source string.
 * @param {string} source - Base64 Data URI ("data:image/png;base64,...") or URL
 * @returns {string}
 */
const sanitizeImageSource = (source) => {
  if (typeof source !== 'string' || source.trim() === '') {
    throw new Error('An image source (base64 data URI or URL) is required.');
  }
  const trimmed = source.trim();
  if (/^data:/i.test(trimmed) && !/^data:image\//i.test(trimmed)) {
    throw new Error('Only image data URIs (data:image/*) can be uploaded to Cloudinary.');
  }
  return trimmed;
};

/**
 * Map a raw Cloudinary upload result to the lean shape returned by our API.
 * @param {Object} result
 * @returns {{ url: string, secure_url: string, public_id: string, format: string, width: number, height: number, bytes: number }}
 */
const mapUploadResult = (result) => ({
  url: result.url,
  secure_url: result.secure_url,
  public_id: result.public_id,
  format: result.format, // will be 'webp'
  width: result.width,
  height: result.height,
  bytes: result.bytes
});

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

    const uploadStream = cloudinary.uploader.upload_stream(
      buildWebpUploadOptions(options),
      (error, result) => {
        if (error) {
          console.error('Cloudinary buffer upload error:', error);
          return reject(error);
        }
        resolve(mapUploadResult(result));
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

  // Boundary defense: reject empty sources and non-image data URIs up front.
  const sanitizedSource = sanitizeImageSource(source);

  try {
    const result = await cloudinary.uploader.upload(sanitizedSource, buildWebpUploadOptions(options));
    return mapUploadResult(result);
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
