/**
 * Utility helper to generate dynamic, random OTPs for Supply Chain Order Legs.
 */

/**
 * Generates a random N-digit numeric OTP string.
 * @param {number} digits - Number of digits (default: 4 for farm pickup, 6 for hub/buyer)
 * @returns {string}
 */
const generateRandomDigitOtp = (digits = 4) => {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits) - 1;
  return Math.floor(min + Math.random() * (max - min + 1)).toString();
};

/**
 * Generates a dynamic pseudo-random OTP derived from order ID when a document lacks a saved OTP.
 * Prevents hardcoded fixed fallback strings while ensuring consistency per order.
 * Standardizes orderId by stripping prefix codes so driver cards and role views match 100%.
 * 
 * @param {string|ObjectId} orderId - Document or custom order ID
 * @param {string} legType - 'farm' | 'pickup' | 'hub_drop' | 'last_mile_pickup' | 'delivery'
 * @returns {string}
 */
const generateRandomOtpForOrder = (orderId, legType = 'pickup') => {
  if (!orderId) {
    return legType === 'farm' || legType === 'pickup' ? generateRandomDigitOtp(4) : generateRandomDigitOtp(6);
  }
  const cleanId = String(orderId).replace(/^(TRIP-HIST-FM-|TRIP-HIST-LM-|TRIP-LM-|TRIP-HIST-|TRIP-|MNF-LM-|MNF-)/, '').split('_')[0].trim();
  const str = cleanId + String(legType);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) & 0xFFFFFFFF;
  }
  const positiveHash = Math.abs(hash);
  if (legType === 'farm' || legType === 'pickup') {
    return (1000 + (positiveHash % 9000)).toString();
  } else {
    return (100000 + (positiveHash % 900000)).toString();
  }
};

module.exports = {
  generateRandomDigitOtp,
  generateRandomOtpForOrder,
};
