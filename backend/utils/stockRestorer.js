const CropListing = require('../models/marketplace/CropListing');

/**
 * Safely restores stock to a CropListing in an idempotent manner.
 * Checks `item.isStockRestored` to guarantee stock is never incremented twice.
 * 
 * @param {Object} item - Order item sub-document
 * @returns {Promise<Boolean>} True if stock was restored in this call
 */
const restoreItemStock = async (item) => {
  if (!item || item.isStockRestored) {
    return false; // Stock was already restored; prevent duplicate increment!
  }

  const targetListingId = item.cropListingId?._id || item.cropListingId;
  if (!targetListingId) return false;

  try {
    const crop = await CropListing.findById(targetListingId);
    if (crop) {
      const qtyToAdd = Number(item.quantity) || 1;
      crop.availableQuantity = (Number(crop.availableQuantity) || 0) + qtyToAdd;
      if (crop.status === 'sold_out' && crop.availableQuantity > 0) {
        crop.status = 'active';
      }
      await crop.save();
      item.isStockRestored = true;
      return true;
    }
  } catch (err) {
    console.error('⚠️ Stock restoration error:', err.message);
  }
  return false;
};

module.exports = { restoreItemStock };
