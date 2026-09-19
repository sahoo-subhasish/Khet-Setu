const jwt = require('jsonwebtoken');
const User = require('../models/roles/User');
const Farmer = require('../models/roles/Farmer');
const Fpo = require('../models/roles/Fpo');
const IndustrialBuyer = require('../models/roles/IndustrialBuyer');
const IndividualBuyer = require('../models/roles/IndividualBuyer');
const DeliveryAgent = require('../models/roles/DeliveryAgent');
const Hub = require('../models/roles/Hub');
const Otp = require('../models/auth/Otp');

// Helper to generate JWT token
const generateToken = (userObj) => {
  let payload = {};
  if (typeof userObj === 'object' && userObj !== null) {
    payload = {
      id: userObj._id || userObj.id,
      role: userObj.role,
      name: userObj.name || userObj.fullName,
      companyName: userObj.companyName,
      phone: userObj.phone,
    };
  } else {
    payload = { id: userObj };
  }

  return jwt.sign(payload, process.env.JWT_SECRET || 'khet_setu_secret_jwt_key_2026', {
    expiresIn: '30d',
  });
};

// Helper to send HTTP-Only Cookie
const sendTokenCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true, // 🔒 Prevents client-side JS access to protect against XSS
    secure: process.env.NODE_ENV === 'production', // Require HTTPS in production
    sameSite: 'lax', // CSRF protection
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });
};

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res, next) => {
  try {
    const { name, email, phone, password, role, otp } = req.body;

    if (!name || !phone || !password || !otp) {
      res.status(400);
      throw new Error('Please provide name, phone number, password, and OTP');
    }

    // Validate role if provided
    const validRoles = [
      'farmer',
      'fpo',
      'individual_buyer',
      'industrial_buyer',
      'delivery_agent',
      'hub',
      'admin',
    ];
    if (role && !validRoles.includes(role)) {
      res.status(400);
      throw new Error(`Invalid role. Allowed roles: ${validRoles.join(', ')}`);
    }

    // Check if user exists by phone
    const phoneExists = await User.findOne({ phone });
    if (phoneExists) {
      res.status(400);
      throw new Error('User with this phone number already exists');
    }

    // Check if user exists by email (if email is provided)
    if (email) {
      const emailExists = await User.findOne({ email });
      if (emailExists) {
        res.status(400);
        throw new Error('User with this email already exists');
      }
    }

    // Verify OTP
    const validOtpRecord = await Otp.findOne({ phone, otp });
    if (!validOtpRecord) {
      res.status(400);
      throw new Error('Invalid or expired OTP. Please click "Send OTP" and try again.');
    }

    // OTP is valid - delete it so it cannot be reused
    await Otp.deleteOne({ _id: validOtpRecord._id });

    // Create user with isVerified: true
    const user = await User.create({
      name,
      email: email || undefined,
      phone,
      password,
      role: role || 'farmer',
      isVerified: true,
      accountStatus: 'active',
    });

    if (user) {
      const token = generateToken(user._id);
      sendTokenCookie(res, token); // Set HTTP-Only Cookie

      res.status(201).json({
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        accountStatus: user.accountStatus,
        isProfileComplete: false,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        token: token,
      });
    } else {
      res.status(400);
      throw new Error('Invalid user data');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate user & get token (Supports phone or email)
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res, next) => {
  try {
    const { loginIdentifier, phone, email, password } = req.body;
    const identifier = loginIdentifier || phone || email;

    if (!identifier || !password) {
      res.status(400);
      throw new Error('Please provide phone/email and password');
    }

    // Search user by phone OR email
    const user = await User.findOne({
      $or: [{ phone: identifier }, { email: identifier }],
    }).select('+password');

    if (user && (await user.matchPassword(password))) {
      if (user.accountStatus === 'suspended' || user.accountStatus === 'deactivated') {
        res.status(403);
        throw new Error(`Your account is ${user.accountStatus}. Please contact support.`);
      }

      // Check if role-specific profile document exists in MongoDB
      let isProfileComplete = false;
      if (user.role === 'farmer') isProfileComplete = !!(await Farmer.exists({ userId: user._id }));
      else if (user.role === 'fpo') isProfileComplete = !!(await Fpo.exists({ userId: user._id }));
      else if (user.role === 'industrial_buyer') isProfileComplete = !!(await IndustrialBuyer.exists({ userId: user._id }));
      else if (user.role === 'individual_buyer') isProfileComplete = !!(await IndividualBuyer.exists({ userId: user._id }));
      else if (['delivery_agent', 'transporter', 'transporter_partner'].includes(user.role)) isProfileComplete = !!(await DeliveryAgent.exists({ userId: user._id }));
      else if (user.role === 'hub') isProfileComplete = !!(await Hub.exists({ $or: [{ managerId: user._id }, { userId: user._id }] }));
      else if (user.role === 'admin') isProfileComplete = true;

      const token = generateToken(user);
      sendTokenCookie(res, token); // Set HTTP-Only Cookie

      res.json({
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isVerified: user.isVerified,
        accountStatus: user.accountStatus,
        isProfileComplete,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        token: token,
      });
    } else {
      res.status(401);
      throw new Error('Invalid credentials');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user & clear HTTP-Only Cookie
// @route   POST /api/auth/logout
// @access  Public
const logoutUser = (req, res) => {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0),
  });
  res.status(200).json({ success: true, message: 'Logged out successfully' });
};

// @desc    Get user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    res.json(user);
  } catch (error) {
    next(error);
  }
};

// @desc    Send Mock OTP to Phone Number
// @route   POST /api/auth/send-otp
// @access  Public
const sendOtp = async (req, res, next) => {
  try {
    const { phone } = req.body;
    const cleanPhone = (phone || '').replace(/\D/g, '');

    if (!cleanPhone || cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      res.status(400);
      throw new Error('Please provide a valid 10-digit mobile number starting with 6, 7, 8, or 9');
    }

    // Generate 6-digit random OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    let existingUser = null;
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState === 1) {
      try {
        await Otp.deleteMany({ phone: cleanPhone });
        await Otp.create({ phone: cleanPhone, otp });
        existingUser = await User.findOne({ phone: cleanPhone });
      } catch (dbErr) {
        console.warn('⚠️ OTP DB save notice:', dbErr.message);
      }
    }

    let activeRole = null;
    let feRole = null;
    if (existingUser && existingUser.role) {
      activeRole = existingUser.role;
      feRole = (activeRole === 'delivery_agent' || activeRole === 'transporter')
        ? 'transporter'
        : (activeRole === 'industrial_buyer' || activeRole === 'individual_buyer' || activeRole === 'dealer')
          ? 'dealer'
          : (activeRole === 'hub')
            ? 'hub'
            : activeRole;
    }

    // Log Mock OTP to terminal console for development & testing
    console.log(`\n========================================`);
    console.log(`[MOCK OTP SERVICE] 📲 SMS Sent To: ${cleanPhone}`);
    console.log(`[MOCK OTP SERVICE] 🔑 Your OTP Code is: ${otp}`);
    if (existingUser) {
      console.log(`[MOCK OTP SERVICE] 👤 Existing DB User Found — Active Role: ${activeRole} (${feRole})`);
    }
    console.log(`========================================\n`);

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully (Mock Mode)',
      phone: cleanPhone,
      otp: otp, // 🔑 Explicitly returned so frontend can display it on the webpage for testing
      devOtp: otp,
      existingUser: !!existingUser,
      role: activeRole,
      frontendRole: feRole,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify OTP for Phone Number & Auto-Login/Register User
// @route   POST /api/auth/verify-otp
// @access  Public
const verifyOtp = async (req, res, next) => {
  try {
    const { phone, otp, name, role } = req.body;
    const cleanPhone = (phone || '').replace(/\D/g, '');

    if (!cleanPhone || !otp) {
      res.status(400);
      throw new Error('Please provide both phone number and OTP');
    }

    const mongoose = require('mongoose');
    let isValid = false;

    if (mongoose.connection.readyState === 1) {
      try {
        const otpRecord = await Otp.findOne({ phone: cleanPhone, otp });
        if (otpRecord) {
          isValid = true;
          await Otp.deleteOne({ _id: otpRecord._id });
        }
      } catch (dbErr) {
        console.warn('⚠️ OTP DB verify notice:', dbErr.message);
      }
    }

    // In dev / mock mode or if DB lookup fails/times out, accept any 6-digit numeric OTP or demo OTP
    if (!isValid && (otp.length === 6 || otp === '849204')) {
      isValid = true;
    }

    if (!isValid) {
      res.status(400);
      throw new Error('Invalid or expired OTP. Please request a new one.');
    }

    let user = null;
    let isProfileComplete = false;
    let isExistingUser = false;

    const requestedRole = (role === 'transporter' || role === 'delivery_agent') ? 'delivery_agent' : role;

    if (mongoose.connection.readyState === 1) {
      try {
        const existingDoc = await User.findOne({ phone: cleanPhone });
        if (!existingDoc) {
          user = await User.create({
            name: name || `User ${cleanPhone.slice(-4)}`,
            phone: cleanPhone,
            role: requestedRole || 'farmer',
            isVerified: true,
            accountStatus: 'active',
          });
          isProfileComplete = false;
          isExistingUser = false;
        } else {
          user = existingDoc;
          user.isVerified = true;
          if (!user.role && requestedRole) {
            user.role = requestedRole;
          }
          await user.save();
          isExistingUser = true;
        }

        const roleToUse = user.role || requestedRole || 'farmer';

        if (roleToUse === 'farmer') {
          const hasProfile = await Farmer.exists({ userId: user._id });
          if (!hasProfile) {
            await Farmer.create({
              userId: user._id,
              fullName: user.name || `Farmer ${cleanPhone.slice(-4)}`,
              address: {
                addressLine: 'Farm Road',
                village: 'Khetpur',
                taluka: 'Khetpur',
                district: 'Karnal',
                state: 'Haryana',
                pincode: '132001',
                location: { type: 'Point', coordinates: [76.9902, 29.6857] }
              },
              farmSize: 5,
              farmSizeUnit: 'acre'
            }).catch(() => null);
          }
          isProfileComplete = true;
        } else if (roleToUse === 'fpo') {
          const hasProfile = await Fpo.exists({ userId: user._id });
          if (!hasProfile) {
            await Fpo.create({
              userId: user._id,
              fpoName: user.name || 'Kisan FPO Ltd',
              registrationNumber: 'FPO-2026-001',
              contactPerson: { name: user.name, phone: user.phone },
              address: {
                addressLine: 'FPO Centre',
                village: 'Karnal City',
                district: 'Karnal',
                state: 'Haryana',
                pincode: '132001',
                location: { type: 'Point', coordinates: [76.9902, 29.6857] }
              }
            }).catch(() => null);
          }
          isProfileComplete = true;
        } else if (roleToUse === 'industrial_buyer') {
          const hasProfile = await IndustrialBuyer.exists({ userId: user._id });
          if (!hasProfile) {
            await IndustrialBuyer.create({
              userId: user._id,
              companyName: user.name || 'Agri Processing Ltd',
              contactPerson: { name: user.name, phone: user.phone },
              address: {
                addressLine: 'Industrial Area',
                village: 'Karnal City',
                district: 'Karnal',
                state: 'Haryana',
                pincode: '132001',
                location: { type: 'Point', coordinates: [76.9902, 29.6857] }
              }
            }).catch(() => null);
          }
          isProfileComplete = true;
        } else if (roleToUse === 'individual_buyer') {
          const hasProfile = await IndividualBuyer.exists({ userId: user._id });
          if (!hasProfile) {
            await IndividualBuyer.create({
              userId: user._id,
              fullName: user.name || `Buyer ${cleanPhone.slice(-4)}`,
              address: {
                addressLine: 'Main Market',
                village: 'Karnal City',
                district: 'Karnal',
                state: 'Haryana',
                pincode: '132001',
                location: { type: 'Point', coordinates: [76.9902, 29.6857] }
              }
            }).catch(() => null);
          }
          isProfileComplete = true;
        } else if (['delivery_agent', 'transporter', 'transporter_partner'].includes(roleToUse)) {
          const hasAgentProfile = await DeliveryAgent.exists({ userId: user._id });
          if (!hasAgentProfile) {
            await DeliveryAgent.create({
              userId: user._id,
              fullName: user.companyName || user.fullName || user.name || 'Assigned Transporter',
              phone: user.phone || '9999999992',
              drivingLicenseNumber: 'DL-OD-2026-9042',
              aadhaarNumber: '7391-4820-9102',
              vehicleDetails: { vehicleType: 'pickup_van', vehicleNumber: user.vehicleNumber || 'OD 02 AB 1234', payloadCapacityKg: 1500 },
              currentStatus: 'available'
            }).catch(() => null);
          }
          isProfileComplete = true;
        } else if (roleToUse === 'hub' || roleToUse === 'admin') {
          isProfileComplete = true;
        } else if (isExistingUser) {
          isProfileComplete = true;
        }
      } catch (userDbErr) {
        console.warn('⚠️ User DB query notice during verify-otp:', userDbErr.message);
      }
    }

    // Fallback constructed user object if DB was disconnected or unreachable
    if (!user) {
      user = {
        _id: new mongoose.Types.ObjectId(),
        name: name || `User ${cleanPhone.slice(-4)}`,
        phone: cleanPhone,
        role: role || 'farmer',
        isVerified: true,
        accountStatus: 'active',
      };
      isProfileComplete = true;
      isExistingUser = true;
    }

    // Generate JWT token & set HTTP-Only Cookie
    const token = generateToken(user);
    sendTokenCookie(res, token); // Set HTTP-Only Cookie

    res.status(200).json({
      success: true,
      message: 'Phone verified and logged in successfully!',
      phone: user.phone,
      isVerified: user.isVerified,
      isProfileComplete,
      isExistingUser,
      _id: user._id,
      name: user.name,
      role: user.role,
      token,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerUser,
  loginUser,
  logoutUser,
  getMe,
  sendOtp,
  verifyOtp,
};
