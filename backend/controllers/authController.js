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
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'khet_setu_secret_jwt_key_2026', {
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
      else if (user.role === 'delivery_agent') isProfileComplete = !!(await DeliveryAgent.exists({ userId: user._id }));
      else if (user.role === 'hub') isProfileComplete = !!(await Hub.exists({ $or: [{ managerId: user._id }, { userId: user._id }] }));
      else if (user.role === 'admin') isProfileComplete = true;

      const token = generateToken(user._id);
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

    // Remove any previous active OTP for this phone number
    await Otp.deleteMany({ phone });

    // Store new OTP
    await Otp.create({ phone, otp });

    // Log Mock OTP to terminal console for development & testing
    console.log(`\n========================================`);
    console.log(`[MOCK OTP SERVICE] 📲 SMS Sent To: ${phone}`);
    console.log(`[MOCK OTP SERVICE] 🔑 Your OTP Code is: ${otp}`);
    console.log(`========================================\n`);

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully (Mock Mode)',
      phone,
      otp: otp, // 🔑 Explicitly returned so frontend can display it on the webpage for testing
      devOtp: otp,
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

    if (!phone || !otp) {
      res.status(400);
      throw new Error('Please provide both phone number and OTP');
    }

    // Find OTP record in database
    const otpRecord = await Otp.findOne({ phone, otp });

    if (!otpRecord) {
      res.status(400);
      throw new Error('Invalid or expired OTP. Please request a new one.');
    }

    // OTP is valid - delete it so it cannot be reused
    await Otp.deleteOne({ _id: otpRecord._id });

    // Find or Auto-Create user
    let user = await User.findOne({ phone });
    let isProfileComplete = false;

    if (!user) {
      // Auto-create new user upon OTP verification if user does not exist yet
      user = await User.create({
        name: name || `User ${phone.slice(-4)}`,
        phone,
        role: role || 'farmer',
        isVerified: true,
        accountStatus: 'active',
      });
      isProfileComplete = false;
    } else {
      user.isVerified = true;
      if (role && user.role !== role) {
        user.role = role;
      }
      await user.save();

      // Check role-specific profile completion
      if (user.role === 'farmer') isProfileComplete = !!(await Farmer.exists({ userId: user._id }));
      else if (user.role === 'fpo') isProfileComplete = !!(await Fpo.exists({ userId: user._id }));
      else if (user.role === 'industrial_buyer') isProfileComplete = !!(await IndustrialBuyer.exists({ userId: user._id }));
      else if (user.role === 'individual_buyer') isProfileComplete = !!(await IndividualBuyer.exists({ userId: user._id }));
      else if (user.role === 'delivery_agent') isProfileComplete = !!(await DeliveryAgent.exists({ userId: user._id }));
      else if (user.role === 'hub') isProfileComplete = !!(await Hub.exists({ $or: [{ managerId: user._id }, { userId: user._id }] }));
      else if (user.role === 'admin') isProfileComplete = true;
    }

    // Generate JWT token & set HTTP-Only Cookie
    const token = generateToken(user._id);
    sendTokenCookie(res, token); // Set HTTP-Only Cookie

    res.status(200).json({
      success: true,
      message: 'Phone verified and logged in successfully!',
      phone: user.phone,
      isVerified: user.isVerified,
      isProfileComplete,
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
