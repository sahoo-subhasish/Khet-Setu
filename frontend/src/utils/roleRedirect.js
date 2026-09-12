/**
 * Centralized Role-Based Redirection Utility for KhetSetu
 * Resolves both frontend UI role strings ('farmer', 'dealer', 'transporter', 'hubManager', etc.)
 * and backend MongoDB role enums ('delivery_agent', 'industrial_buyer', 'individual_buyer', 'hub', etc.)
 * to their respective dashboard and portal routes.
 */

export const ROLE_ROUTES = {
  // Farmer & FPO -> Farmer Portal
  farmer: '/farmer/profile',
  fpo: '/farmer/profile',

  // Dealer / Buyers -> Dealer Marketplace
  dealer: '/dealer/products',
  buyer: '/dealer/products',
  individual_buyer: '/dealer/products',
  industrial_buyer: '/dealer/products',

  // Transporter / Logistics -> Transporter Dashboard
  transporter: '/transporter',
  delivery_agent: '/transporter',
  delivery: '/transporter',

  // Hub Manager / Warehouse -> Hub Inventory & Orders
  hubManager: '/hub/inventory',
  hub: '/hub/inventory',
  hub_manager: '/hub/inventory',
};

/**
 * Returns the desired portal route for a given user role.
 * @param {string} role - The role string from UI or backend
 * @param {string} [dealerType] - Optional dealer sub-type ('individual' | 'industrial')
 * @returns {string} Target dashboard URL path
 */
export const getRoleRedirectPath = (role, dealerType = null) => {
  if (!role) return '/farmer/profile';

  const normalized = String(role).trim();

  // 1. Direct match
  if (ROLE_ROUTES[normalized]) {
    return ROLE_ROUTES[normalized];
  }

  // 2. Case-insensitive exact match
  const lower = normalized.toLowerCase();
  for (const [key, path] of Object.entries(ROLE_ROUTES)) {
    if (key.toLowerCase() === lower) {
      return path;
    }
  }

  // 3. Keyword-based heuristic fallback
  if (lower.includes('farmer') || lower.includes('fpo')) return '/farmer/profile';
  if (lower.includes('dealer') || lower.includes('buyer')) return '/dealer/products';
  if (lower.includes('transport') || lower.includes('deliver')) return '/transporter';
  if (lower.includes('hub')) return '/hub/inventory';

  // Default fallback
  return '/farmer/profile';
};

/**
 * Human-readable portal title for a given role in English and Hindi
 */
export const getRolePortalName = (role, lang = 'en') => {
  const path = getRoleRedirectPath(role);
  const isHi = lang === 'hi';

  switch (path) {
    case '/farmer/profile':
      return isHi ? 'किसान पोर्टल (Farmer Dashboard)' : 'Farmer Portal';
    case '/dealer/products':
      return isHi ? 'डीलर व खरीदार मार्केटप्लेस (Buyer Marketplace)' : 'Dealer & Buyer Marketplace';
    case '/transporter':
      return isHi ? 'ट्रांसपोर्टर डैशबोर्ड (Transporter Dashboard)' : 'Transporter Dashboard';
    case '/hub/inventory':
      return isHi ? 'हब प्रबंधन पोर्टल (Hub Inventory)' : 'Hub Manager Portal';
    default:
      return isHi ? 'डैशबोर्ड (Dashboard)' : 'Dashboard';
  }
};
