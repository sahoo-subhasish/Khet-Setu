/**
 * Converts any agricultural crop quantity & unit to Kilograms (kg).
 * Standardizes weight fields across Hub Inventory & Logistics systems.
 * 
 * Rules:
 * - 1 Quintal / Qtl = 100 kg
 * - 1 Ton / Tonne / T = 1000 kg
 * - 1 Kg / Kilogram = 1 kg
 * 
 * @param {Number|String} quantity - Raw numeric quantity
 * @param {String} unit - Unit string ('kg', 'quintal', 'ton')
 * @returns {Number} Quantity converted to Kilograms (kg)
 */
const convertToKg = (quantity, unit = 'kg') => {
  const qty = Number(quantity) || 0;
  const normalizedUnit = (unit || 'kg').toString().toLowerCase().trim();

  switch (normalizedUnit) {
    case 'quintal':
    case 'qtl':
      return Math.round(qty * 100);
    case 'ton':
    case 'tonne':
    case 't':
      return Math.round(qty * 1000);
    case 'kg':
    case 'kilogram':
    default:
      return Math.round(qty);
  }
};

module.exports = { convertToKg };
