const Hub = require('../models/roles/Hub');

/**
 * Resolves the Hub document associated with a user.
 * - If user has associatedHubId, fetch that Hub.
 * - If user manages/owns a Hub, fetch that Hub.
 * - Fallback: Return any active Hub in the DB.
 * 
 * @param {Object} user - User model instance from req.user
 * @returns {Promise<Object|null>} Hub Mongoose document
 */
const resolveHubForUser = async (user) => {
  if (!user) return null;

  try {
    // 1. Direct associatedHubId reference on User
    if (user.associatedHubId) {
      const hub = await Hub.findById(user.associatedHubId);
      if (hub) return hub;
    }

    // 2. Hub where user is manager/owner
    const managedHub = await Hub.findOne({
      $or: [
        { managerId: user._id },
        { userId: user._id },
        { ownerId: user._id },
        { createdBy: user._id }
      ]
    });
    if (managedHub) return managedHub;

    // 3. Fallback: Return any active Hub
    const defaultHub = await Hub.findOne({ status: 'active' });
    return defaultHub || null;
  } catch (err) {
    console.warn('⚠️ resolveHubForUser notice:', err.message);
    return null;
  }
};

module.exports = { resolveHubForUser };
