const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/roles/User');

const protect = async (req, res, next) => {
  let token = null;
  let decoded = null;
  const secret = process.env.JWT_SECRET || 'khet_setu_secret_jwt_key_2026';

  // 1. Try token from Authorization Bearer header sent explicitly by client
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
    try {
      decoded = jwt.verify(token, secret);
    } catch (e) {
      decoded = null;
    }
  }

  // 2. Secondary fallback: Read token from HTTP-Only Cookie if header token was not provided or failed
  if (!decoded && req.cookies && req.cookies.token) {
    token = req.cookies.token;
    try {
      decoded = jwt.verify(token, secret);
    } catch (e) {
      decoded = null;
    }
  }

  if (!decoded) {
    return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
  }

  // If MongoDB is active (readyState === 1), query User from DB with 5s timeout protection
  if (mongoose.connection.readyState === 1) {
    try {
      const userPromise = User.findById(decoded.id).select('-password').lean();
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('User DB lookup timeout')), 5000));
      req.user = await Promise.race([userPromise, timeoutPromise]);
    } catch (dbErr) {
      console.warn('⚠️ User DB lookup notice:', dbErr.message);
    }
  }

  // Fallback: If DB is latency-delayed, disconnected, or user document query timed out, construct user context from decoded JWT payload
  if (!req.user) {
    let validId = decoded.id;
    if (decoded.id && mongoose.Types.ObjectId.isValid(decoded.id)) {
      validId = new mongoose.Types.ObjectId(decoded.id);
    } else if (!validId) {
      validId = new mongoose.Types.ObjectId();
    }

    req.user = {
      _id: validId,
      role: decoded.role || 'farmer',
      name: decoded.name || 'Registered User',
      companyName: decoded.companyName || 'KhetSetu Member',
      phone: decoded.phone,
    };
  }

  next();
};

/**
 * Universal Profile Completeness Guard Middleware
 * Enforces mandatory profile completion (Name, Phone, Role-Specific Credentials) before allowing core platform usage.
 */
const requireCompleteProfile = async (req, res, next) => {
  // Passthrough middleware: mandatory profile completion checks disabled per user request
  next();
};

module.exports = { protect, requireCompleteProfile };
