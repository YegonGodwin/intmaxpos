/**
 * Normalises Kenyan mobile numbers to the MSISDN format Daraja requires:
 *   254 + 9 digits  (e.g. 254712345678)
 *
 * Accepts common local formats:
 *   0712345678 | 0112345678 | +254712345678 | 254712345678 | 712345678
 *
 * @param {string} raw
 * @returns {string|null} normalised MSISDN, or null when invalid
 */
function normalizeKenyanPhone(raw) {
  if (!raw || typeof raw !== 'string') return null;

  // Strip spaces, dashes, parentheses and leading '+'
  const digits = raw.replace(/[^\d]/g, '');

  let match;

  // 07XXXXXXXX / 01XXXXXXXX
  match = digits.match(/^0([17]\d{8})$/);
  if (match) return `254${match[1]}`;

  // 2547XXXXXXXX / 2541XXXXXXXX
  if (/^254[17]\d{8}$/.test(digits)) return digits;

  // 7XXXXXXXX / 1XXXXXXXX (already international prefix-less)
  match = digits.match(/^([17]\d{8})$/);
  if (match) return `254${match[1]}`;

  return null;
}

module.exports = { normalizeKenyanPhone };
